export const voices = { casual: '轻松闲聊', calm: '沉静对谈' };

const errors = {
  invalid_topic: '请输入 2 至 120 个字的主题，不要包含网址。',
  unsafe_topic: '暂时无法用这个主题制作播客，请换个话题。',
  rate_limit: '同一网络每天最多提交 5 次，今天已用完。北京时间每天 0 点重置。',
  daily_limit: '全站每天最多提交 20 次，今天已用完。北京时间每天 0 点重置。',
  busy: '这次没能开始制作，请稍后重试。',
  network_busy: '同一网络还有一期播客在制作。你的主题尚未提交，请稍后重试。',
  capacity_busy: '当前同时制作的播客已达上限。你的主题尚未提交，请稍后重试。',
  voice_busy: '配音服务仍在忙，这次没能完成配音。请稍后重试。',
  voice_unavailable: '配音服务暂时不可用。你的主题还在，稍后可以重试。',
  unavailable: '暂时无法连接播客服务，请稍后重试。',
  script_failed: '这次没能写好播客稿。请重试，或把问题写得更具体一些。',
  audio_failed: '这次的音频不完整，请重试。',
  timeout: '制作时间过长，已停止等待。请稍后重试。',
};

// Never expose free-form errors from a provider or proxy.
export class PodcastError extends Error {
  constructor(code) {
    const key = typeof code === 'string' && Object.hasOwn(errors, code) ? code : 'unavailable';
    super(errors[key]);
    this.code = key;
  }
}

export function cleanTopic(value) {
  return value.normalize('NFKC').trim().replace(/[\n\r\t]+/g, ' ');
}

export function topicProblem(value) {
  const topic = cleanTopic(value);
  const length = Array.from(topic).length;
  if (length < 2) return '请用至少 2 个字描述想听的主题。';
  if (length > 120) return '主题有点长，请精简到 120 个字以内。';
  if (/(?:[a-z][a-z\d+.-]*:\/\/|\bwww\.|\b(?:[a-z\d-]+\.)+(?:com|org|net|cn|io|dev|ai|app|edu|gov)(?:\b|\/))/iu.test(topic)) {
    return '请直接描述主题，不要输入网址。';
  }
  if (/\S+@\S+\.\S+|\d{11,}/u.test(topic)) return '请删去邮箱、手机号等个人信息。';
  if (!/[\p{L}\p{N}]/u.test(topic) || /\p{Cc}/u.test(topic)) return '请用文字描述想听的主题。';
  return '';
}

function decodeEpisode({ title, duration, lines, audio_base64: encoded }) {
  const valid = typeof title === 'string' && title.trim() && title.length <= 240 &&
    Number.isFinite(duration) && duration > 0 &&
    Array.isArray(lines) && lines.length > 0 && lines.length <= 240 &&
    lines.every((line, i) => line && ['林岚', '周行'].includes(line.speaker) &&
      typeof line.text === 'string' && line.text.trim() &&
      Number.isFinite(line.start_seconds) && line.start_seconds >= (lines[i - 1]?.end_seconds ?? 0) &&
      line.start_seconds < duration && Number.isFinite(line.end_seconds) && line.end_seconds > line.start_seconds) &&
    typeof encoded === 'string';
  if (!valid) throw new PodcastError('audio_failed');
  let raw;
  try { raw = atob(encoded); } catch { throw new PodcastError('audio_failed'); }
  if (raw.length < 128 || (!raw.startsWith('ID3') && !(raw.charCodeAt(0) === 0xff && (raw.charCodeAt(1) & 0xe0) === 0xe0))) {
    throw new PodcastError('audio_failed');
  }
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { title: title.trim(), duration, lines, audio: new Blob([bytes], { type: 'audio/mpeg' }) };
}

// UTF-8 characters and individual events may span chunks. Keep the MP3 line
// in fragments until the newline so a slow connection doesn't rescan megabytes.
async function readEpisode(body, signal, onStage) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  const fragments = [];
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      size += value?.byteLength ?? 0;
      if (size > 8 * 1024 * 1024) throw new PodcastError('audio_failed');
      const rows = decoder.decode(value, { stream: !done }).split('\n');
      const rest = done ? '' : rows.pop();
      for (const row of rows) {
        fragments.push(row);
        const text = fragments.join('').trim();
        fragments.length = 0;
        if (!text) continue;
        const event = JSON.parse(text);
        if (event.type === 'error') throw new PodcastError(event.code);
        if (event.type === 'ready') return decodeEpisode(event);
        if (event.type === 'stage' && ['writing', 'rewriting', 'reviewing', 'voicing', 'voice_wait'].includes(event.stage)) {
          onStage(event.stage);
          signal.throwIfAborted();
        }
      }
      if (done) throw new PodcastError('audio_failed');
      if (rest) fragments.push(rest);
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

// Only explicit rejections *before* admission can be sent again. A dropped
// connection, a timeout or any event in the accepted stream is final.
const queueCodes = new Set(['network_busy', 'capacity_busy']);
const maxQueueMs = 185_000;

function waitForSlot(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export async function requestPodcast(origin, topic, voice, signal, onStage = () => {}) {
  if (topicProblem(topic) || typeof voice !== 'string' || !Object.hasOwn(voices, voice)) throw new PodcastError('invalid_topic');
  const body = JSON.stringify({ topic: cleanTopic(topic), voice });
  const queueEnd = Date.now() + maxQueueMs;
  for (let checks = 0; ; checks++) {
    const pending = AbortSignal.any([signal, AbortSignal.timeout(180_000)]);
    try {
      pending.throwIfAborted();
      const response = await fetch(origin + '/api/podcast', {
        method: 'POST', signal: pending, credentials: 'omit',
        headers: { 'Content-Type': 'application/json' }, body,
      });
      pending.throwIfAborted();
      if (!response.ok) {
        const reason = await response.json();
        const { code, retry_after: seconds } = reason || {};
        const remaining = queueEnd - Date.now();
        if (response.status !== 429 || !queueCodes.has(code) || checks >= 22 ||
            !Number.isInteger(seconds) || seconds < 1 || seconds > 15 || seconds * 1000 > remaining) {
          throw new PodcastError(code);
        }
        onStage(code);
        const delay = Math.min(remaining, Math.max(seconds, Math.min(10, 4 + checks * 2)) * 1000);
        await waitForSlot(delay, signal);
        signal.throwIfAborted();
        continue;
      }
      if (!response.headers.get('content-type')?.includes('application/x-ndjson')) throw new PodcastError();
      return await readEpisode(response.body, pending, onStage);
    } catch (error) {
      signal.throwIfAborted();
      if (pending.aborted) throw new PodcastError('timeout');
      throw error instanceof PodcastError ? error : new PodcastError();
    }
  }
}
