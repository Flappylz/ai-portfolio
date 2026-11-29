/**
 * Browser-only companion runtime used when the Vidu adapter is not configured.
 *
 * The module deliberately does not own audio playback. A caller may use the
 * browser SpeechSynthesis API (or another player) when it receives `tts_*`
 * events. This keeps the Sandbox deterministic and prevents it from asking for
 * microphone permission before the user chooses to interact.
 */

export const COMPANION_STATUS = Object.freeze({
  IDLE: 'idle',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
  ENDED: 'ended',
});

export const COMPANION_ACTIONS = Object.freeze([
  { id: 'sunglasses', label: '戴上墨镜', response: '好，我先戴上墨镜。' },
  { id: 'heart', label: '比心', response: '收到，比一个心给你。' },
  { id: 'closer', label: '靠近镜头', response: '我靠近一点，这样看得更清楚。' },
  { id: 'hair', label: '撩头发', response: '好啦，整理一下头发。' },
  { id: 'wave', label: '挥手', response: '嗨，见到你很开心。' },
  { id: 'nod', label: '点头', response: '嗯，我记住了。' },
]);

const DEFAULT_REPLY = '我听到了。这里是 Sandbox 演示，会把对话、动作和运行事件完整记录下来。';
const MAX_MESSAGES = 80;
const MAX_EVENTS = 160;

const now = () => Date.now();

function id(prefix) {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${random}`;
}

function clone(value) {
  return {
    ...value,
    subtitle: value.subtitle ? { ...value.subtitle } : null,
    messages: value.messages.map((message) => ({ ...message })),
    events: value.events.map((event) => ({ ...event, data: event.data ? { ...event.data } : undefined })),
    actionQueue: [...value.actionQueue],
  };
}

const actionFor = (action) => {
  if (typeof action === 'object' && action !== null) {
    return COMPANION_ACTIONS.find((item) => item.id === action.id) || {
      id: String(action.id || 'custom'),
      label: String(action.label || action.id || '自定义动作'),
      response: String(action.response || '动作已加入队列。'),
    };
  }
  return COMPANION_ACTIONS.find((item) => item.id === action)
    || COMPANION_ACTIONS.find((item) => item.label === action)
    || { id: String(action || 'custom'), label: String(action || '自定义动作'), response: '动作已加入队列。' };
};

/**
 * Create a deterministic companion Sandbox controller.
 *
 * @param {Object} options
 * @param {(event: Object) => void} [options.onEvent]
 * @param {(state: Object) => void} [options.onState]
 * @param {(text: string, state: Object) => string|Promise<string>} [options.replyGenerator]
 * @param {number} [options.responseDelayMs=180] simulated thinking delay
 * @param {number} [options.actionDelayMs=260] simulated action duration
 */
export function createCompanionSandbox(options = {}) {
  const {
    onEvent = () => {},
    onState = () => {},
    replyGenerator,
    responseDelayMs = 180,
    actionDelayMs = 260,
  } = options;

  const sessionId = id('cmp');
  const traceId = id('trace');
  const timers = new Set();
  let actionRunning = false;
  let destroyed = false;
  let replySequence = 0;

  const state = {
    mode: 'sandbox',
    runtimeMode: 'sandbox',
    transport: 'browser-simulation',
    provider: 'sandboxProvider',
    status: COMPANION_STATUS.IDLE,
    connected: false,
    sessionId,
    traceId,
    simulated: true,
    statusLabel: 'SANDBOX / SIMULATED',
    subtitle: null,
    currentAction: null,
    actionQueue: [],
    messages: [],
    events: [],
    firstTokenLatencyMs: null,
    startedAt: null,
    endedAt: null,
  };

  const publish = () => {
    if (destroyed) return;
    onState(clone(state));
  };

  const emit = (type, data = {}) => {
    if (destroyed) return null;
    const event = {
      id: id('evt'),
      type,
      timestamp: new Date().toISOString(),
      at: now(),
      sessionId,
      traceId,
      source: 'sandbox',
      simulated: true,
      data: { ...data },
    };
    state.events = [...state.events, event].slice(-MAX_EVENTS);
    onEvent({ ...event, data: { ...event.data } });
    publish();
    return event;
  };

  const setStatus = (status, reason) => {
    state.status = status;
    emit('status_changed', { status, reason });
    publish();
  };

  const schedule = (callback, delay) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, Math.max(0, Number(delay) || 0));
    timers.add(timer);
    return timer;
  };

  const appendMessage = (role, text, extra = {}) => {
    const message = { id: id('msg'), role, text: String(text), at: now(), ...extra };
    state.messages = [...state.messages, message].slice(-MAX_MESSAGES);
    state.subtitle = { role, text: message.text, phase: extra.phase || 'final' };
    publish();
    return message;
  };

  const processActions = () => {
    if (destroyed || actionRunning || state.actionQueue.length === 0) return;
    actionRunning = true;
    const next = state.actionQueue.shift();
    state.currentAction = next;
    publish();
    emit('action_started', { actionId: next.id, label: next.label });
    schedule(() => {
      emit('action_completed', { actionId: next.id, label: next.label });
      state.currentAction = null;
      actionRunning = false;
      publish();
      processActions();
    }, actionDelayMs);
  };

  const startSession = async () => {
    if (destroyed) throw new Error('Companion Sandbox has been destroyed');
    if (state.status === COMPANION_STATUS.ENDED) return clone(state);
    if (!state.startedAt) {
      state.startedAt = new Date().toISOString();
      state.connected = true;
      emit('session_created', { mode: 'sandbox', transport: state.transport });
      emit('sandbox_ready', { reason: 'VIDU credentials are not required for Sandbox' });
      setStatus(COMPANION_STATUS.LISTENING, 'session ready');
      emit('listening', { source: 'sandbox' });
    }
    return clone(state);
  };

  const chat = async (text) => {
    if (destroyed) throw new Error('Companion Sandbox has been destroyed');
    await startSession();
    const input = String(text ?? '').trim();
    if (!input) return clone(state);
    const started = now();
    const sequence = ++replySequence;
    setStatus(COMPANION_STATUS.LISTENING, 'user message received');
    emit('speech_started', { channel: 'text', text: input });
    appendMessage('user', input, { phase: 'final' });
    emit('partial_transcript', { role: 'user', text: input, phase: 'final' });
    emit('speech_stopped', { channel: 'text' });
    setStatus(COMPANION_STATUS.THINKING, 'sandbox reply generation');
    emit('thinking_started', { model: 'sandbox-reply' });

    const generated = await new Promise((resolve) => {
      schedule(async () => {
        const reply = replyGenerator ? await replyGenerator(input, clone(state)) : DEFAULT_REPLY;
        resolve(String(reply || DEFAULT_REPLY));
      }, responseDelayMs);
    });
    if (destroyed || sequence !== replySequence) return clone(state);

    state.firstTokenLatencyMs = now() - started;
    emit('knowledge_hit', { source: 'sandbox-demo-kb', confidence: 1, simulated: true });
    emit('tts_started', { model: 'browser-speechSynthesis', voice: 'caller-selected', text: generated });
    emit('tts_first_byte', { latencyMs: state.firstTokenLatencyMs });
    setStatus(COMPANION_STATUS.SPEAKING, 'reply audio ready');
    appendMessage('assistant', generated, { phase: 'final' });
    emit('assistant_transcript', { role: 'assistant', text: generated, phase: 'final' });
    emit('speaking', { text: generated, latencyMs: state.firstTokenLatencyMs });
    // The caller owns actual speech playback; this timer only models the
    // speaking window so the avatar can return to listening in a predictable way.
    schedule(() => {
      if (destroyed || state.status === COMPANION_STATUS.ENDED) return;
      setStatus(COMPANION_STATUS.LISTENING, 'reply complete');
      emit('listening', { source: 'sandbox' });
    }, Math.min(1400, Math.max(280, generated.length * 28)));
    return clone(state);
  };

  const queueAction = (action) => {
    if (destroyed || state.status === COMPANION_STATUS.ENDED) return clone(state);
    const next = actionFor(action);
    state.actionQueue = [...state.actionQueue, next];
    emit('action_queued', { actionId: next.id, label: next.label });
    processActions();
    return clone(state);
  };

  // Voice capture remains the caller's responsibility (for example, Web
  // Speech API or LiveKit). These aliases let a voice adapter feed its final
  // transcript into the exact same Sandbox conversation path without making
  // this module request microphone permission.
  const receiveVoiceTranscript = (text) => chat(text);

  const startListening = async () => {
    await startSession();
    if (state.status !== COMPANION_STATUS.ENDED) {
      setStatus(COMPANION_STATUS.LISTENING, 'voice input enabled by caller');
      emit('listening', { source: 'caller-microphone' });
    }
    return clone(state);
  };

  const stopListening = () => {
    if (destroyed || state.status === COMPANION_STATUS.ENDED) return clone(state);
    emit('speech_stopped', { channel: 'voice', source: 'caller-microphone' });
    return clone(state);
  };

  const endSession = () => {
    if (destroyed || state.status === COMPANION_STATUS.ENDED) return clone(state);
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    replySequence += 1;
    state.connected = false;
    state.currentAction = null;
    state.actionQueue = [];
    state.endedAt = new Date().toISOString();
    setStatus(COMPANION_STATUS.ENDED, 'user ended Sandbox session');
    emit('ended', { reason: 'user_hangup' });
    return clone(state);
  };

  const reset = () => {
    endSession();
    state.status = COMPANION_STATUS.IDLE;
    state.connected = false;
    state.subtitle = null;
    state.currentAction = null;
    state.actionQueue = [];
    state.messages = [];
    state.events = [];
    state.firstTokenLatencyMs = null;
    state.startedAt = null;
    state.endedAt = null;
    destroyed = false;
    publish();
    return clone(state);
  };

  const destroy = () => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    destroyed = true;
  };

  // Publish the initial, explicitly simulated state so a view can render
  // without waiting for the first click.
  publish();

  return Object.freeze({
    startSession,
    chat,
    sendMessage: chat,
    receiveVoiceTranscript,
    simulateVoice: receiveVoiceTranscript,
    startListening,
    stopListening,
    queueAction,
    endSession,
    end: endSession,
    reset,
    destroy,
    getState: () => clone(state),
    getEvents: () => state.events.map((event) => ({ ...event, data: event.data ? { ...event.data } : undefined })),
    getActions: () => COMPANION_ACTIONS.map((action) => ({ ...action })),
    status: COMPANION_STATUS,
    actions: COMPANION_ACTIONS,
  });
}

export default createCompanionSandbox;
