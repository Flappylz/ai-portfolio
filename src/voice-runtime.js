const backupRuntime = (globalThis.location?.origin || 'https://fengliangze.pages.dev') + '/voice-backup';

async function checkRuntime(base, signal) {
  const response = await fetch(base + '/api/health', { cache: 'no-store', signal });
  if (!response.ok) throw new Error('RUNTIME_NOT_READY');
  const health = await response.json();
  if (!health.ok || health.config?.livekit === false || health.config?.elevenlabs === false) {
    throw new Error('LIVE_PROVIDERS_UNAVAILABLE');
  }
  return base;
}

// Only race idempotent readiness checks. All calls, events and hangups for a
// given route stay on one endpoint, even if the other one recovers.
export async function findVoiceRuntime(primary, signal) {
  signal.throwIfAborted();
  const candidates = new Set([primary, backupRuntime].filter(Boolean).map(url => url.replace(/\/+$/, '')));
  const checks = new AbortController();
  const timeout = AbortSignal.any([signal, checks.signal, AbortSignal.timeout(3000)]);
  try {
    return await Promise.any([...candidates].map(base => checkRuntime(base, timeout)));
  } catch {
    signal.throwIfAborted();
    return '';
  } finally {
    checks.abort();
  }
}

export async function prepareVoice(primary, signal, loadClient) {
  const [runtime] = await Promise.all([findVoiceRuntime(primary, signal), loadClient()]);
  signal.throwIfAborted();
  return runtime;
}

// The browser can reuse DNS/TLS setup for signaling. This hint contains
// no token, joins no room and is created only on the real voice route.
export function warmSignaling(origin, signal) {
  if (!origin || signal.aborted) return;
  const hint = document.createElement('link');
  hint.rel = 'preconnect';
  hint.href = origin;
  hint.crossOrigin = 'anonymous';
  document.head.append(hint);
  signal.addEventListener('abort', () => hint.remove(), { once: true });
}

// A permission flag alone doesn't mean the input device actually opened.
export async function openCallInputs({ microphone, issue, current }) {
  const track = await microphone();
  if (!current()) { track?.stop(); return null; }
  if (!track) return null;
  return issue();
}

export async function joinRoom({ connect, confirm }) {
  // /answer acknowledges this visitor's click. Do not publish the microphone
  // until both the room and acknowledgement are ready.
  await Promise.all([connect(), confirm?.()]);
}

export function startClock(now = () => performance.now()) {
  const start = now();
  const times = {};
  return {
    times,
    mark(key) {
      times[key] ??= Math.max(0, Math.round(now() - start));
      return times[key];
    }
  };
}

export function callProgress(times, direction) {
  if (times.mic == null) return '正在打开麦克风';
  if (times.credential == null) return '正在创建通话';
  if (times.room == null) return '正在连接通话房间';
  if (direction === 'outbound' && times.answer == null) return '正在确认接听';
  if (times.agent == null) return direction === 'outbound' ? '等待教练 Leo 接听' : '等待小岚接听';
  return '正在接通麦克风';
}

export function callError(code) {
  switch (code) {
    case 'SPEECH_RECOGNITION_UNAVAILABLE': return '语音识别暂时不可用，助手听不到你的话。';
    case 'SPEECH_OUTPUT_UNAVAILABLE': return '助手暂时无法播放语音。';
    case 'REPLY_UNAVAILABLE': return '助手暂时无法生成回答。';
    default: return '语音服务暂时不可用。';
  }
}

// Background tabs can pause requestAnimationFrame. Observe the first audible
// frame on a short-lived copy of the incoming track, independently of the UI.
// Where AudioData isn't supported, the waveform analyser still works.
export function watchFirstSound(track, onSound) {
  if (!globalThis.MediaStreamTrackProcessor || !track?.clone) return;
  let copy;
  let reader;
  let timer;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    reader?.cancel().catch(() => {});
    copy?.stop();
  }
  async function listen() {
    try {
      copy = track.clone();
      reader = new MediaStreamTrackProcessor({ track: copy }).readable.getReader();
      timer = setTimeout(stop, 15000);
      let samples;
      while (!stopped) {
        const { value: frame, done } = await reader.read();
        if (done) break;
        try {
          if (stopped) break;
          if (samples?.length !== frame.numberOfFrames) samples = new Float32Array(frame.numberOfFrames);
          frame.copyTo(samples, { format: 'f32-planar', planeIndex: 0 });
          if (samples.some(sample => Math.abs(sample) > 0.005)) {
            onSound();
            break;
          }
        } finally {
          frame.close();
        }
      }
    } catch { /* The optional probe never blocks playback. */ }
    finally { stop(); }
  }
  void listen();
  return stop;
}
