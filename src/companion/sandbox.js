/**
 * Browser-only companion runtime used for the portfolio Sandbox.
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
  { id: 'sunglasses', label: '戴上墨镜', response: '戴上墨镜啦，怎么样？' },
  { id: 'heart', label: '比心', response: '来，给你比一个心！' },
  { id: 'closer', label: '靠近镜头', response: '我靠近一点，这样看得清吗？' },
  { id: 'hair', label: '撩头发', response: '我来整理一下头发。' },
  { id: 'wave', label: '挥手', response: '嗨，见到你真好！' },
  { id: 'nod', label: '点头', response: '嗯，给你点个头！' },
]);

const DEFAULT_REPLY = '这个问题我还不会回答。你可以问我「你会什么动作」，或者叫我挥挥手。';

const actionPhrases = {
  wave: /^挥(?:一?挥|个|一下)?手$/,
  nod: /^点(?:一?点|个|一下)?头$/,
  heart: /^比(?:一?个|颗|一下)?心心?$/,
  closer: /^(?:靠近|凑近|走近)(?:镜头)?(?:一点儿?|点儿?)?$/,
  hair: /^(?:撩|整理|理)(?:一?撩|一下)?头发$/,
  sunglasses: /^戴(?:上|个|一?副|一下)?(?:墨镜|太阳镜)$/,
};

function localReply(input) {
  // Match a complete request so “不要挥手” and “挥手是什么意思” never trigger an action.
  const command = input.normalize('NFKC').replace(/[\s,!。?]/g, '')
    .replace(/^(?:小满)?(?:麻烦|请|你|能不能|可不可以|可以|能|给我|帮我|再|来个)*/, '')
    .replace(/(?:一下|吧|好吗|好不好|可以吗|吗|谢谢)+$/, '');
  const action = COMPANION_ACTIONS.find(item => item.label === command || actionPhrases[item.id]?.test(command));
  if (action) return { text: action.response, action };
  if (/能做什么|会什么|动作|怎么玩|帮助/.test(input)) {
    return { text: '我会做六个动作，分别是' + COMPANION_ACTIONS.map(item => item.label).join('、') + '。' };
  }
  if (/你好|您好|你是谁|嗨|hello/i.test(input)) return { text: '你好，我是小满。给我发「比心」，我就比给你看。' };
  if (/再见|拜拜/.test(input)) return { text: '再见，下次再聊！' };
  if (/谢谢/.test(input)) return { text: '不客气！还想看什么动作？' };
  return { text: DEFAULT_REPLY };
}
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
    currentAction: value.currentAction && { ...value.currentAction },
    actionQueue: value.actionQueue.map(action => ({ ...action })),
  };
}

const actionFor = (action) => {
  if (typeof action === 'object' && action !== null) {
    return COMPANION_ACTIONS.find((item) => item.id === action.id) || {
      id: String(action.id || 'custom'),
      label: String(action.label || action.id || '自定义动作'),
      response: String(action.response || '好，接下来就做这个动作。'),
    };
  }
  return COMPANION_ACTIONS.find((item) => item.id === action)
    || COMPANION_ACTIONS.find((item) => item.label === action)
    || { id: String(action || 'custom'), label: String(action || '自定义动作'), response: '好，接下来就做这个动作。' };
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

  const timers = new Map();
  let actionRunning = false;
  let destroyed = false;
  let replySequence = 0;
  let replies = Promise.resolve();

  const state = {
    mode: 'sandbox',
    runtimeMode: 'sandbox',
    transport: 'browser-simulation',
    provider: 'sandboxProvider',
    status: COMPANION_STATUS.IDLE,
    connected: false,
    sessionId: id('cmp'),
    traceId: id('trace'),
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
      sessionId: state.sessionId,
      traceId: state.traceId,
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
  };

  const schedule = (callback, delay, onCancel) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, Math.max(0, Number(delay) || 0));
    timers.set(timer, onCancel);
    return timer;
  };

  const clearTimers = () => {
    for (const [timer, onCancel] of timers) {
      clearTimeout(timer);
      onCancel?.();
    }
    timers.clear();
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
      emit('action_completed', { actionId: next.id, label: next.label, fromChat: next.fromChat });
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
      emit('sandbox_ready', { reason: '小满准备好了，可以发消息了' });
      setStatus(COMPANION_STATUS.LISTENING, 'session ready');
      emit('listening', { source: 'sandbox' });
    }
    return clone(state);
  };

  const respond = async (input) => {
    const started = now();
    const sequence = ++replySequence;
    setStatus(COMPANION_STATUS.LISTENING, 'user message received');
    emit('speech_started', { channel: 'text', text: input });
    appendMessage('user', input, { phase: 'final' });
    emit('partial_transcript', { role: 'user', text: input, phase: 'final' });
    emit('speech_stopped', { channel: 'text' });
    setStatus(COMPANION_STATUS.THINKING, 'sandbox reply generation');
    emit('thinking_started', { model: 'sandbox-reply' });

    await new Promise((resolve) => schedule(resolve, responseDelayMs, resolve));
    if (destroyed || sequence !== replySequence) return clone(state);
    let reply;
    try {
      reply = replyGenerator ? { text: await replyGenerator(input, clone(state)) } : localReply(input);
    } catch (error) {
      if (destroyed || sequence !== replySequence) return clone(state);
      setStatus(COMPANION_STATUS.LISTENING, 'reply failed');
      throw error;
    }
    const generated = String(reply.text || DEFAULT_REPLY);
    if (destroyed || sequence !== replySequence) return clone(state);

    state.firstTokenLatencyMs = now() - started;
    if (reply.action) queueAction(reply.action, true, input);
    emit('tts_started', { model: 'browser-speechSynthesis', voice: 'caller-selected', text: generated, actionId: reply.action?.id });
    setStatus(COMPANION_STATUS.SPEAKING, 'reply audio ready');
    appendMessage('assistant', generated, { phase: 'final' });
    emit('assistant_transcript', { role: 'assistant', text: generated, phase: 'final' });
    emit('speaking', { text: generated, latencyMs: state.firstTokenLatencyMs });
    // The caller owns actual speech playback; this timer only models the
    // speaking window so the avatar can return to listening in a predictable way.
    schedule(() => {
      if (destroyed || sequence !== replySequence || state.status === COMPANION_STATUS.ENDED) return;
      setStatus(COMPANION_STATUS.LISTENING, 'reply complete');
      emit('listening', { source: 'sandbox' });
    }, Math.min(1400, Math.max(280, generated.length * 28)));
    return clone(state);
  };

  const active = sessionId => !destroyed && sessionId === state.sessionId && state.status !== COMPANION_STATUS.ENDED;

  const chat = async (text) => {
    if (destroyed) throw new Error('Companion Sandbox has been destroyed');
    const input = String(text ?? '').trim();
    if (!input || state.status === COMPANION_STATUS.ENDED) return clone(state);
    const { sessionId } = state;
    await startSession();
    if (!active(sessionId)) return clone(state);
    // Keep fast consecutive text or voice commands in order. An ended session
    // releases the queue so a slow generator cannot block a fresh session.
    const turn = replies.then(() => active(sessionId) ? respond(input) : clone(state));
    replies = turn.catch(() => {});
    return turn;
  };

  const queueAction = (action, fromChat = false, prompt = '') => {
    if (destroyed || state.status === COMPANION_STATUS.ENDED) return clone(state);
    const next = { ...actionFor(action), fromChat, prompt };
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
    const { sessionId } = state;
    await startSession();
    if (active(sessionId)) {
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
    clearTimers();
    replySequence += 1;
    replies = Promise.resolve();
    state.connected = false;
    state.currentAction = null;
    state.actionQueue = [];
    actionRunning = false;
    state.endedAt = new Date().toISOString();
    setStatus(COMPANION_STATUS.ENDED, 'user ended Sandbox session');
    emit('ended', { reason: 'user_hangup' });
    return clone(state);
  };

  const reset = () => {
    endSession();
    state.sessionId = id('cmp');
    state.traceId = id('trace');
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
    clearTimers();
    replySequence += 1;
    replies = Promise.resolve();
    actionRunning = false;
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
