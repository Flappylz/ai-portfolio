import { DEFAULT_API_CONNECT_OPTIONS, llm } from '@livekit/agents';
import { astra, flash, dialogueModel, dialogueModels } from './voice-profile.mjs';

// LiveKit can wrap the provider's code in APIStatusError.body. Never transmit that payload.
export function quotaFailure(error) {
  for (let cause = error, depth = 0; cause && depth < 4; cause = cause.cause, depth++) {
    const status = Number(cause.statusCode ?? cause.status ?? cause.response?.status);
    if (status === 429 || status === 402) return true;
    const body = cause.body?.error ?? cause.body ?? cause.error;
    const details = [cause.code, cause.type, cause.message, body?.code, body?.type, body?.message,
      typeof body === 'string' ? body : ''].join(' ').replace(/[-_]/g, ' ');
    if (/\b(insufficient (quota|credits?|balance|funds)|credit balance exhausted|billing hard limit|quota (exceeded|exhausted)|rate limit exceeded|resource exhausted)\b/i.test(details)) return true;
  }
  return false;
}

// One decision for the entire call, shared by spoken replies and speculative verification.
// The caller may choose only the two shipped models and only before the first request.
export class CallModels {
  constructor({ sessionId, fastModel, slowModel, onFallback }) {
    this.sessionId = sessionId;
    this.fastModel = dialogueModel(fastModel);
    this.slowModel = dialogueModel(slowModel);
    this.onFallback = onFallback;
    this.locked = false;
    this.switched = false;
  }

  current() {
    return { fastModel: this.fastModel, slowModel: this.slowModel };
  }

  configure({ callerIdentity, payload }) {
    if (this.locked || !this.sessionId || callerIdentity !== 'visitor-' + this.sessionId.slice(0, 8)
        || typeof payload !== 'string' || payload.length > 400) return null;
    let request;
    try { request = JSON.parse(payload); } catch { return null; }
    if (request?.sessionId !== this.sessionId || !dialogueModels.includes(request.fastModel)
        || !dialogueModels.includes(request.slowModel)) return null;
    this.fastModel = request.fastModel;
    this.slowModel = request.slowModel;
    this.locked = true;
    return this.current();
  }

  useFlash(partial) {
    if (this.switched) return;
    this.switched = true;
    this.fastModel = flash;
    this.slowModel = flash;
    this.onFallback?.(this.current(), partial);
  }
}

// Each in-flight stream needs its own emitter. Otherwise a speculative verification
// can pick up an unrelated error emitted by a concurrent request on the same lane.
export class DialogueLLM extends llm.LLM {
  constructor(plan, lane, createBackend, providerFor) {
    super();
    this.plan = plan;
    this.lane = lane;
    this.createBackend = createBackend;
    this.providerFor = providerFor;
  }

  label() { return 'portfolio.DialogueLLM'; }
  get model() { return this.plan[this.lane + 'Model']; }
  get provider() { return this.providerFor(this.model); }

  chat(options) {
    this.plan.locked = true;
    const connOptions = { ...DEFAULT_API_CONNECT_OPTIONS, ...options.connOptions, maxRetry: 0 };
    return new DialogueStream(this, { ...options, connOptions });
  }

  _prewarmImpl() {
    this.warmed = this.createBackend(this.model);
    this.warmed.model = this.model;
    this.warmed.client.prewarm();
  }

  acquire(model) {
    if (this.warmed?.model !== model) return this.createBackend(model);
    const backend = this.warmed;
    this.warmed = null;
    return backend;
  }

  async aclose() {
    await super.aclose();
    await this.warmed?.client.aclose();
  }
}

class DialogueStream extends llm.LLMStream {
  constructor(router, options) {
    super(router, options);
    this.router = router;
    this.options = options;
    this.selected = router.model;
  }

  get responseModel() { return this.selected; }
  get responseProvider() { return this.router.providerFor(this.selected); }
  get genAIOperationName() { return undefined; } // The inner request owns the provider span.

  async run() {
    const { signal } = this.abortController;
    let committed = false;
    let retried = false;
    while (!signal.aborted) {
      this.selected = this.router.model;
      const { client, settings } = this.router.acquire(this.selected);
      let failure;
      let stream;
      const cancel = () => stream?.close();
      // SDK 1.9 emits some failures on the parent, then ends the iterator normally.
      const capture = event => { failure = event.error; };
      client.on('error', capture);
      signal.addEventListener('abort', cancel, { once: true });
      try {
        stream = client.chat({ ...this.options, ...settings });
        const pending = [];
        for await (const chunk of stream) {
          if (signal.aborted) return;
          if (!committed) {
            if (!llm.hasResponse(chunk)) { pending.push(chunk); continue; }
            committed = true;
            for (const meta of pending) this.queue.put(meta);
          }
          this.queue.put(chunk);
        }
        if (failure) throw failure;
        if (!committed && !signal.aborted) throw new Error('EMPTY_REPLY');
        return;
      } catch (error) {
        if (signal.aborted) return;
        const limited = quotaFailure(failure || error);
        if (this.selected === astra && limited) {
          this.router.plan.useFlash(committed && this.router.lane === 'fast');
          if (!committed) continue;
          // A late limit must not terminate the call. Keep the emitted reply
          // and switch subsequent turns, but never trust incomplete verification.
          if (this.router.lane === 'fast') return;
        }
        // Never replay speech or a tool invocation. A transient failure gets one
        // retry on the same provider, never a cascade across both providers.
        if (!limited && !committed && !retried && (failure || error)?.retryable === true) {
          retried = true;
          continue;
        }
        this.failed = true;
        throw new Error('REPLY_UNAVAILABLE');
      } finally {
        signal.removeEventListener('abort', cancel);
        cancel();
        client.off('error', capture);
        await client.aclose();
      }
    }
  }
}
