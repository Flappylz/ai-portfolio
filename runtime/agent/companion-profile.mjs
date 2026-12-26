// Public preset for a dedicated assistant on the existing inbound voice service.
// Only the standard, signed inbound metadata goes to the room. No keys or chat
// content go in the session request. User turns follow on the room connection.
export const companionMethod = 'portfolio.companion.v1';
export const companionPrompt = '你是小关，陪来访者进行一场轻松的中文对话。';
export const companionVoice = '5eoK8NqMBsMdqUmImHNs';
export const companionLimit = 180;
export const maxMessage = 240;

export const companionProfile = Object.freeze({
  direction: 'inbound',
  greetingText: '嗨，我是小关。你今天过得怎么样？',
  knowledge: [
    companionPrompt,
    '你是原创 AI 数字人。像老朋友一样称呼对方为“你”，不卖萌，不说客服套话，不自称真人。',
    '只接住这次对话中对方实际说过的话，先回应具体内容。语气松弛，有自己的看法。需要时只追问一个细节。',
    '对方没说完时可以等他补充。不猜测对方的长相、情绪或所在位置。你看不到对方，也不能记住上一通对话。',
    '如果对方想练习面试，可以扮演一位有经验的面试官，每次问一题。对方答完后先给一个具体建议。',
    '你可以点头、摇头、微笑、眨一只眼、凑近镜头。动作由画面自动完成。对方说“点个头，再问我一个问题”时，直接问问题。绝不把动作名称作为开场白念出来。其他动作暂时做不到。',
    '口头回答控制在一到三句自然的短句。不要括号旁白、动作描述、项目符号、表情符号或网址，不要复述这些要求。',
  ].join('\n'),
});

export function companionMetadata(meta) {
  // Signers deployed before the companion app only name the shared inbound
  // service "carrier". An exact voice preset selects the persona, not a
  // transcript substring. This creates no additional permissions or tools.
  const supported = meta.scenario === 'companion' ||
    (meta.scenario === 'carrier' && meta.direction === 'inbound' && meta.voiceConfig?.systemPrompt === companionPrompt);
  if (!supported) return meta;
  return {
    ...meta,
    scenario: 'companion',
    direction: 'inbound',
    language: 'zh',
    voiceId: companionVoice,
    ttsModel: 'eleven_flash_v2_5',
    voiceConfig: {
      ...meta.voiceConfig,
      systemPrompt: companionPrompt, asrLanguage: 'zh', ttsLanguage: 'zh',
      fastReasoningEffort: 'low', fastMaxOutputTokens: 288,
      maxCallTime: companionLimit, allowInterruption: true, bargeIn: true,
      groundedFastPath: false, speculativeLookup: false,
      silenceStrategy: false, hangupStrategy: false,
    },
  };
}

// One controller per room. Only the assigned visitor can send text, start
// the greeting or interrupt. Invalid and duplicate turns never reach an LLM.
export function companionControls(sessionId, session, clock = Date.now) {
  let sequence = 0;
  let lastTurn = -Infinity;
  let turns = 0;
  return async ({ callerIdentity, payload }) => {
    if (!sessionId || callerIdentity !== 'visitor-' + sessionId.slice(0, 8) ||
        typeof payload !== 'string' || payload.length > 1600) return 'invalid';
    let command;
    try { command = JSON.parse(payload); } catch { return 'invalid'; }
    if (command?.sessionId !== sessionId || !Number.isSafeInteger(command.seq) || command.seq <= sequence) return 'invalid';
    if (command.type === 'interrupt') {
      sequence = command.seq;
      session.interrupt({ force: true });
      return 'stopped';
    }
    if (command.type === 'greet' && !turns) {
      sequence = command.seq;
      turns++;
      session.say(companionProfile.greetingText, { addToChatCtx: true, allowInterruptions: true });
      return 'speaking';
    }
    if (command.type !== 'text' || typeof command.text !== 'string') return 'invalid';
    const text = command.text.trim();
    if (!text || text.length > maxMessage) return 'invalid';
    if (turns >= 32) return 'limit';
    const now = clock();
    if (now - lastTurn < 500) return 'busy';
    lastTurn = now;
    sequence = command.seq;
    turns++;
    session.interrupt({ force: true });
    session.generateReply({ userInput: text });
    return 'accepted';
  };
}

// A model can stream "（", "点", "头", "）" as separate chunks despite
// instructions. Hold only a possible direction, never the full answer.
// Strip a small set of stage directions before both speech and captions.
const openers = new Map([['（','）'], ['(',')'], ['【','】'], ['[',']'], ['*','*']]);
const direction = /^(?:小关)?(?:轻轻地?|微微|使劲|缓缓地?|笑着|认真地?)?(?:点(?:了点|点|了|一下)?头|摇(?:了摇|摇|了|一下)?头|微笑|眨(?:了眨|眨|了|一下)?眼(?:睛)?|笑(?:了笑|了一下|着)|凑近(?:镜头)?|靠近(?:镜头)?|停顿|深呼吸)(?:一下|两下|一会儿|示意|中|了)?[。！!]?$/u;

export function spokenDialogue(source) {
  if (!source) return null;
  let candidate = '', closing = '', trim = false;
  // Some providers put a bare gesture and a comma before the first word.
  // Hold just that prefix, releasing ordinary words such as 点头之交 immediately.
  const gestures = ['点头', '点点头', '点了点头', '摇头', '摇摇头', '眨眼', '眨眨眼', '微笑', '笑了笑', '凑近镜头'];
  let first = true, prefix = '';
  function skipGesture(speech) {
    if (!first || !speech) return speech;
    const text = (prefix + speech).trimStart();
    prefix = '';
    if (gestures.some(word => word.startsWith(text))) {
      prefix = text;
      return '';
    }
    first = false;
    for (const word of gestures) {
      if (text.startsWith(word) && /^[，,。！!、\n]/u.test(text.slice(word.length))) {
        return text.slice(word.length + 1).trimStart();
      }
    }
    return text;
  }
  function clean(content) {
    let speech = '';
    for (const ch of content) {
      if (closing) {
        if (ch === closing) {
          if (direction.test(candidate.slice(1).trim())) trim = true;
          else speech += candidate + ch;
          candidate = closing = '';
        } else if (candidate.length === 22 || /[\r\n]/.test(ch)) {
          speech += candidate + ch;
          candidate = closing = '';
        } else candidate += ch;
      } else if (openers.has(ch)) {
        closing = openers.get(ch);
        candidate = ch;
      } else {
        if (trim && /\s/u.test(ch)) continue;
        trim = false;
        speech += ch;
      }
    }
    return speech;
  }
  return source.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      const value = typeof chunk === 'string' ? chunk : chunk?.delta?.content;
      if (typeof value !== 'string' || !value) return controller.enqueue(chunk);
      const content = skipGesture(clean(value));
      if (typeof chunk === 'string') {
        if (content) controller.enqueue(content);
      } else if (content || chunk.usage || chunk.delta.toolCalls?.length) {
        controller.enqueue({ ...chunk, delta: { ...chunk.delta, content } });
      }
    },
    flush(controller) {
      if (prefix || candidate) controller.enqueue(prefix + candidate);
    },
  }));
}
