// Mynah visitor protocol. The browser owns the peer and its media for one session.
export { companionConfig } from './config.js';

function waitFor(check, target, event, signal, ms, message) {
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timer);
      target.removeEventListener(event, changed);
      signal.removeEventListener('abort', aborted);
      if (error) reject(error);
      else resolve();
    };
    const changed = () => { if (check()) finish(); };
    const aborted = () => finish(signal.reason);
    const timer = setTimeout(() => finish(new Error(message)), ms);
    target.addEventListener(event, changed);
    signal.addEventListener('abort', aborted, { once: true });
    if (signal.aborted) aborted();
    else changed();
  });
}

export function createCompanionClient({ endpoint, channel, onEvent, onStream, onError }) {
  const root = new URL(endpoint);
  if (root.protocol !== 'https:' && !(root.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(root.hostname))) {
    throw new Error('Mynah 需要 HTTPS 或本机 HTTP 地址。');
  }
  if (root.username || root.password || root.search || root.hash) {
    throw new Error('Mynah 地址只接受服务路径。');
  }
  const base = root.href.replace(/\/+$/, '');
  const stop = new AbortController();
  const signal = stop.signal;
  const stream = new MediaStream();
  let peer;
  let events;
  let mic;
  let sessionId;
  let connected = false;
  let controls = Promise.resolve();

  async function request(path, payload) {
    let res;
    try {
      res = await fetch(base + path, {
        method: payload ? 'POST' : 'GET',
        headers: payload ? { 'Content-Type': 'application/json' } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      });
    } catch (error) {
      if (signal.aborted) throw error;
      const reason = error.name === 'TimeoutError' ? '请求超时' : '连接失败';
      throw new Error(`Mynah ${path} ${reason}`, { cause: error });
    }
    if (!res.ok) throw new Error(`Mynah ${path} · HTTP ${res.status}`);
    const body = await res.json();
    if (typeof body.code === 'number' && body.code !== 0) {
      throw new Error(body.msg || `Mynah ${path} 控制请求失败`);
    }
    return body;
  }

  function close() {
    if (signal.aborted) return;
    stop.abort();
    connected = false;
    events?.close();
    peer?.close();
    mic?.getTracks().forEach((track) => track.stop());
    stream.getTracks().forEach((track) => track.stop());
    onStream(null);
  }

  async function connect({ microphone = true } = {}) {
    try {
      if (microphone) {
        try {
          mic = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          if (!signal.aborted) onEvent({ type: 'mic_unavailable' });
        }
        if (signal.aborted) {
          mic?.getTracks().forEach((track) => track.stop());
          signal.throwIfAborted();
        }
      }
      peer = new RTCPeerConnection();
      events = peer.createDataChannel('chat', { ordered: true });
      events.addEventListener('message', ({ data }) => {
        if (signal.aborted) return;
        let message;
        try { message = JSON.parse(data); } catch { return; }
        if (message && typeof message === 'object') onEvent({ type: 'mynah_event', message });
      });
      peer.addTransceiver('video', { direction: 'recvonly' });
      const track = mic?.getAudioTracks()[0];
      if (track) {
        peer.addTrack(track, mic);
        track.addEventListener('ended', () => {
          if (!signal.aborted) onEvent({ type: 'mic_unavailable' });
        });
      } else peer.addTransceiver('audio', { direction: 'recvonly' });

      const started = performance.now();
      peer.addEventListener('track', ({ track: incoming }) => {
        if (signal.aborted) return;
        stream.addTrack(incoming);
        onStream(stream);
        onEvent({ type: 'track_received', kind: incoming.kind });
        incoming.addEventListener('ended', () => {
          if (connected && !signal.aborted) onError(new Error(`Mynah ${incoming.kind} 轨道已结束`));
        });
      });
      peer.addEventListener('connectionstatechange', () => {
        if (signal.aborted) return;
        const state = peer.connectionState;
        onEvent({ type: 'rtc_state', state });
        if (connected && ['disconnected', 'failed', 'closed'].includes(state)) {
          onError(new Error('Mynah WebRTC 已断开'));
        }
      });
      events.addEventListener('close', () => {
        if (connected && !signal.aborted) onError(new Error('Mynah 字幕事件通道已关闭'));
      });

      await peer.setLocalDescription(await peer.createOffer());
      await waitFor(() => peer.iceGatheringState === 'complete', peer, 'icegatheringstatechange', signal, 5000, 'WebRTC ICE 收集超时');
      const offer = { sdp: peer.localDescription.sdp, type: 'offer' };
      const actions = (channel
        ? request('/channel/' + encodeURIComponent(channel) + '/config').then((body) => body.actions)
        : request('/actions').then((body) => body.data)).catch(() => []);
      const answer = await request(channel ? '/channel/offer' : '/offer', channel ? { ...offer, slug: channel } : offer);
      if (answer.type !== 'answer' || !answer.sdp || !answer.sessionid) throw new Error('Mynah SDP 应答缺少会话信息');
      sessionId = answer.sessionid;
      await peer.setRemoteDescription({ type: answer.type, sdp: answer.sdp });
      const [available] = await Promise.all([
        actions,
        waitFor(() => peer.connectionState === 'connected', peer, 'connectionstatechange', signal, 10000, 'WebRTC 未建立'),
        waitFor(() => events.readyState === 'open', events, 'open', signal, 10000, 'Mynah 字幕事件通道未开启'),
      ]);
      if (!stream.getAudioTracks().length || !stream.getVideoTracks().length) throw new Error('Mynah 缺少音频或视频下行轨道');
      connected = true;
      return {
        sessionId,
        micAvailable: track?.readyState === 'live',
        rtcMs: Math.round(performance.now() - started),
        actions: Array.isArray(available) ? available.filter((id) => typeof id === 'string' && id.length <= 80) : [],
      };
    } catch (error) {
      close();
      throw error;
    }
  }

  function control(path, payload = {}) {
    const next = controls.then(() => {
      if (!connected) throw new Error('Mynah 会话尚未连接');
      return request(path, { sessionid: sessionId, ...payload });
    });
    controls = next.catch(() => {});
    return next;
  }

  return {
    connect,
    close,
    chat: (text) => control('/human', { text, type: 'chat', interrupt: true }),
    action: (action) => control('/action', { action }),
    interrupt: () => control('/interrupt_talk'),
    setMic(enabled) {
      const track = mic?.getAudioTracks()[0];
      if (!track || track.readyState !== 'live') return false;
      track.enabled = enabled;
      return true;
    },
  };
}
