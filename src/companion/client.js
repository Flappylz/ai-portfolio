/**
 * Browser adapter for the companion runtime.
 *
 * The public portfolio can run without a companion server. In that case the
 * caller keeps using the local sandbox controller. When a runtime URL is
 * supplied this adapter talks to the server-side sandbox/Vidu provider and
 * keeps credentials out of the browser bundle.
 */

export const COMPANION_RUNTIME_PATH = '/api/companion';

const trimSlash = (value) => String(value || '').replace(/\/$/, '');

function runtimeUrlFromEnvironment() {
  if (typeof window !== 'undefined' && window.__COMPANION_RUNTIME_URL) {
    return trimSlash(window.__COMPANION_RUNTIME_URL);
  }
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_COMPANION_RUNTIME_URL) {
    return trimSlash(import.meta.env.VITE_COMPANION_RUNTIME_URL);
  }
  return COMPANION_RUNTIME_PATH;
}

function asError(error, fallbackMessage) {
  if (error instanceof Error) return error;
  return new Error(error?.message || fallbackMessage);
}

function parseJsonLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return { type: 'text_delta', text: line };
  }
}

function rtcDescriptor(session) {
  const rtc = session?.rtc || (session?.websocketUrl || session?.liveId || session?.live_id ? {
    websocketUrl: session.websocketUrl || session.websocket_url,
    liveId: session.liveId || session.live_id,
    connId: session.connId || session.conn_id,
    clientSecret: session.clientSecret || session.client_secret,
  } : null);
  if (!rtc || typeof rtc !== 'object') return null;
  const offer = rtc.offer || rtc.remoteOffer || rtc.serverOffer || (rtc.sdp && rtc.type ? { type: rtc.type, sdp: rtc.sdp } : null);
  const answerUrl = rtc.answerUrl || rtc.answer_url || rtc.signalUrl || rtc.signal_url || null;
  const iceServers = rtc.iceServers || rtc.ice_servers || undefined;
  const websocketUrl = rtc.websocketUrl || rtc.websocket_url || rtc.wsUrl || rtc.ws_url || null;
  const liveId = rtc.liveId || rtc.live_id || session?.liveId || session?.live_id || null;
  const connId = rtc.connId || rtc.conn_id || `web-${Math.random().toString(36).slice(2, 10)}`;
  const authGrant = rtc.clientSecret || rtc.client_secret || session?.clientSecret || null;
  return { rtc, offer, answerUrl, iceServers, websocketUrl, liveId, connId, authGrant };
}

function appendQuery(url, params) {
  if (!url) return url;
  const parsed = new URL(url, typeof window !== 'undefined' ? window.location.href : 'http://localhost');
  Object.entries(params).forEach(([key, value]) => { if (value && !parsed.searchParams.has(key)) parsed.searchParams.set(key, value); });
  return parsed.toString();
}

let aliRtcSdkPromise;
function loadAliRtcSdk() {
  if (globalThis.AliRtcEngine || globalThis.AliRTC?.AliRtcEngine) return Promise.resolve(true);
  const src = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ALIRTC_SDK_URL)
    || 'https://g.alicdn.com/apsara-media-box/imp-web-rtc/7.3.4/aliyun-rtc-sdk.js';
  if (!src || typeof document === 'undefined') return Promise.resolve(false);
  aliRtcSdkPromise ||= new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(Boolean(globalThis.AliRtcEngine || globalThis.AliRTC?.AliRtcEngine));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return aliRtcSdkPromise;
}

function downsamplePcm(float32, fromRate, toRate) {
  if (fromRate === toRate) return float32;
  const ratio = fromRate / toRate;
  const length = Math.round(float32.length / ratio);
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), float32.length);
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += float32[j];
    output[i] = sum / Math.max(1, end - start);
  }
  return output;
}

function pcm16Bytes(float32) {
  const bytes = new ArrayBuffer(float32.length * 2);
  const view = new DataView(bytes);
  float32.forEach((sample, index) => {
    const value = Math.max(-1, Math.min(1, sample));
    view.setInt16(index * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  });
  return bytes;
}

/**
 * Create a small transport adapter for the companion runtime.
 *
 * `onEvent` receives server events and transport errors. The adapter does not
 * create a microphone stream or own a Sandbox state machine, so callers can
 * choose the same local Sandbox fallback used by the public static site.
 */
export function createCompanionClient(options = {}) {
  const {
    baseUrl = runtimeUrlFromEnvironment(),
    fetchImpl = globalThis.fetch?.bind(globalThis),
    WebSocketImpl = globalThis.WebSocket,
    onEvent = () => {},
    fallbackProvider = null,
  } = options;

  const root = trimSlash(baseUrl);
  const runtimeConfigured = Boolean(root && root !== COMPANION_RUNTIME_PATH);
  let activeSession = null;
  let socket = null;
  let peer = null;
  let mediaStream = null;
  let audioContext = null;
  let audioProcessor = null;
  let realtimeSocket = null;
  let sendRealtimeSignal = null;
  let realtimeSeq = 0;
  let playbackTime = 0;
  let rtcStatus = 'idle';

  const emit = (event) => {
    try {
      onEvent(event);
    } catch {
      // Event observers must not break the transport.
    }
  };

  const endpoint = (path) => `${root}${path}`;

  const request = async (path, init = {}) => {
    if (typeof fetchImpl !== 'function') {
      throw new Error('Companion runtime requires fetch');
    }
    const response = await fetchImpl(endpoint(path), {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    if (!response.ok) {
      const message = body?.error?.message || body?.message || `Companion runtime returned ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      error.body = body;
      throw error;
    }
    return body;
  };

  const fallback = async (method, payload, error) => {
    emit({ type: 'runtime_fallback', source: 'companion-client', error: error.message });
    if (fallbackProvider && typeof fallbackProvider[method] === 'function') {
      const result = await fallbackProvider[method](payload);
      return { ...result, mode: 'sandbox', simulated: true, fallbackReason: error.message };
    }
    return {
      mode: 'sandbox',
      simulated: true,
      fallbackReason: error.message,
      runtimeConfigured,
    };
  };

  const createSession = async (payload = {}) => {
    try {
      const session = await request('/session', { method: 'POST', body: JSON.stringify(payload) });
      activeSession = session;
      emit({ type: 'session_created', data: session });
      return session;
    } catch (rawError) {
      const error = asError(rawError, 'Unable to create companion session');
      return fallback('startSession', payload, error);
    }
  };

  /**
   * Establish a browser WebRTC leg only when the server has returned a
   * complete, explicit offer + answer endpoint. Vidu's API shape can vary by
   * provider/region, so missing signalling data is reported as an explicit
   * unsupported state rather than being labelled LIVE.
   */
  const connectRtc = async (session = activeSession, options = {}) => {
    const descriptor = rtcDescriptor(session);
    if (!descriptor) {
      rtcStatus = 'missing_rtc';
      const event = { type: 'live_rtc_unavailable', reason: 'session.rtc is missing' };
      emit(event);
      return { connected: false, status: rtcStatus, reason: event.reason };
    }
    if (descriptor.rtc.media === 'alirtc') {
      return connectViduRealtime(session, descriptor, options);
    }
    if (descriptor.websocketUrl && descriptor.liveId) {
      try {
        const result = await connectViduSocket(session, descriptor, options);
        if (result.connected) return result;
      } catch (error) {
        emit({ type: 'live_rtc_error', error: asError(error, 'Vidu realtime socket failed').message });
      }
    }
    if (!descriptor.offer || !descriptor.answerUrl || typeof globalThis.RTCPeerConnection !== 'function') {
      rtcStatus = 'unsupported_signaling';
      const reason = !descriptor.offer
        ? 'Vidu session did not return a WebRTC offer'
        : !descriptor.answerUrl
          ? 'Vidu session did not return a WebRTC answer endpoint'
          : 'Browser WebRTC is unavailable';
      emit({ type: 'live_rtc_unavailable', reason });
      return { connected: false, status: rtcStatus, reason, websocketUrl: descriptor.websocketUrl };
    }
    try {
      rtcStatus = 'connecting';
      const config = descriptor.iceServers ? { iceServers: descriptor.iceServers } : undefined;
      peer = new globalThis.RTCPeerConnection(config);
      peer.addEventListener('connectionstatechange', () => {
        rtcStatus = peer.connectionState;
        emit({ type: 'live_rtc_state', state: peer.connectionState });
        options.onState?.(peer.connectionState);
      });
      peer.addEventListener('track', (event) => options.onTrack?.(event));
      peer.addEventListener('datachannel', (event) => options.onDataChannel?.(event.channel));
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        mediaStream.getTracks().forEach((track) => peer.addTrack(track, mediaStream));
      }
      await peer.setRemoteDescription(descriptor.offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      const response = await fetchImpl(descriptor.answerUrl, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session?.sessionId,
          answer: { type: answer.type, sdp: answer.sdp },
        }),
      });
      if (!response.ok) throw new Error(`Vidu WebRTC signalling returned ${response.status}`);
      rtcStatus = 'connected';
      emit({ type: 'live_rtc_connected', transport: 'webrtc' });
      return { connected: true, status: rtcStatus, peer, mediaStream };
    } catch (rawError) {
      const error = asError(rawError, 'Vidu WebRTC connection failed');
      rtcStatus = 'error';
      emit({ type: 'live_rtc_error', error: error.message });
      peer?.close();
      peer = null;
      mediaStream?.getTracks?.().forEach((track) => track.stop());
      mediaStream = null;
      return { connected: false, status: rtcStatus, reason: error.message };
    }
  };

  const connectViduControl = async (session, descriptor, options = {}) => {
    if (typeof WebSocketImpl !== 'function') return { connected: false, reason: 'WebSocket is unavailable' };
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = descriptor.websocketUrl.startsWith('http') ? descriptor.websocketUrl : `${origin}${descriptor.websocketUrl}`;
    const url = appendQuery(base, { sessionId: session?.sessionId, live_id: descriptor.liveId, conn_id: descriptor.connId });
    realtimeSocket = new WebSocketImpl(url.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:'));
    await new Promise((resolve, reject) => {
      realtimeSocket.addEventListener?.('open', resolve, { once: true });
      realtimeSocket.addEventListener?.('error', () => reject(new Error('Vidu control WebSocket failed')), { once: true });
    });
    realtimeSocket.addEventListener?.('message', (event) => {
      if (typeof event.data !== 'string') return;
      const message = parseJsonLine(event.data);
      const payload = message.payload || {};
      const text = payload.transcription?.text || payload.input_transcription?.text || payload.output_transcription?.text || payload.text_msg?.content || message.text;
      if (message.type === 9 && text) emit({ type: 'transcript', data: { role: 'user', phase: 'final', text } });
      if (message.type === 10 && text) emit({ type: 'transcript', data: { role: 'assistant', phase: 'final', text } });
      if (message.type === 6) emit({ type: 'live_rtc_closed', reason: payload.hangup?.hangup_reason });
      options.onSignal?.(message);
    });
    realtimeSocket.addEventListener?.('close', () => emit({ type: 'live_rtc_closed' }));
    sendRealtimeSignal = (type, payload = {}) => {
      if (realtimeSocket?.readyState !== 1) return false;
      realtimeSeq += 1;
      realtimeSocket.send(JSON.stringify({ type, live_id: descriptor.liveId, conn_id: descriptor.connId, seq_id: realtimeSeq, payload }));
      return true;
    };
    sendRealtimeSignal(1, { conn_init: { version: 1 } });
    emit({ type: 'live_control_connected' });
    return { connected: true };
  };

  const connectAliRtc = async (session, descriptor, options = {}) => {
    await loadAliRtcSdk();
    const AliRtcEngine = globalThis.AliRtcEngine || globalThis.AliRTC?.AliRtcEngine;
    if (typeof AliRtcEngine !== 'function') return { connected: false, reason: 'AliRTC Web SDK 未加载' };
    const rtc = descriptor.rtc;
    if (!rtc.appId || !rtc.channelId || !rtc.userId || !rtc.token) return { connected: false, reason: 'Vidu RTC 凭证字段不完整' };
    try {
      const engine = new AliRtcEngine();
      peer = engine;
      engine.on?.('onPublisher', (publisher) => {
        void engine.subscribe(publisher.userId).then(() => options.onRemotePublisher?.(publisher));
      });
      await engine.joinChannel({
        userid: rtc.userId,
        channel: rtc.channelId,
        appid: rtc.appId,
        token: rtc.token,
        gslb: rtc.gslb || ['https://rgslb.rtc.aliyuncs.com'],
        nonce: rtc.nonce || `AK-${Math.random().toString(36).slice(2, 18)}`,
        timestamp: rtc.timestamp || Math.floor(Number(rtc.tokenExpireAt || Date.now() / 1000)),
      }, '冯良泽AI · 小满');
      await engine.publish();
      emit({ type: 'live_rtc_connected', transport: 'AliRTC' });
      return { connected: true, status: 'connected', engine };
    } catch (error) {
      return { connected: false, reason: error?.message || 'AliRTC join failed' };
    }
  };

  const connectViduRealtime = async (session, descriptor, options = {}) => {
    const control = await connectViduControl(session, descriptor, options);
    if (!control.connected) return { connected: false, status: 'control_error', reason: control.reason };
    const media = await connectAliRtc(session, descriptor, options);
    if (!media.connected) {
      realtimeSocket?.close?.();
      realtimeSocket = null;
      return { connected: false, status: 'media_error', reason: media.reason };
    }
    rtcStatus = 'connected';
    return { connected: true, status: rtcStatus, engine: media.engine };
  };

  const connectViduSocket = async (session, descriptor, options = {}) => {
    if (typeof WebSocketImpl !== 'function') return { connected: false, status: 'websocket_unavailable', reason: 'WebSocket is unavailable' };
    const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || !AudioCtor) {
      return { connected: false, status: 'audio_unavailable', reason: '浏览器音频采集不可用' };
    }
    let url = appendQuery(descriptor.websocketUrl, {
      live_id: descriptor.liveId,
      conn_id: descriptor.connId,
      client_secret: descriptor.authGrant,
    });
    if (url?.startsWith('http://')) url = `ws://${url.slice(7)}`;
    if (url?.startsWith('https://')) url = `wss://${url.slice(8)}`;
    rtcStatus = 'connecting';
    realtimeSocket = new WebSocketImpl(url);
    realtimeSocket.binaryType = 'arraybuffer';
    await new Promise((resolve, reject) => {
      realtimeSocket.addEventListener?.('open', resolve, { once: true });
      realtimeSocket.addEventListener?.('error', () => reject(new Error('Vidu realtime WebSocket failed')), { once: true });
    });
    const sendSignal = (type, payload = {}) => {
      realtimeSeq += 1;
      realtimeSocket.send(JSON.stringify({ type, live_id: descriptor.liveId, conn_id: descriptor.connId, seq_id: realtimeSeq, payload }));
    };
    realtimeSocket.addEventListener?.('message', (event) => {
      if (typeof event.data !== 'string') {
        const bytes = event.data instanceof ArrayBuffer ? event.data : event.data?.buffer;
        if (bytes && AudioCtor) {
          try {
            const pcm = new Int16Array(bytes);
            audioContext ||= new AudioCtor({ sampleRate: 24000 });
            const buffer = audioContext.createBuffer(1, pcm.length, 24000);
            const channel = buffer.getChannelData(0);
            pcm.forEach((value, index) => { channel[index] = value / 0x8000; });
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(audioContext.destination);
            playbackTime = Math.max(playbackTime, audioContext.currentTime);
            source.start(playbackTime);
            playbackTime += buffer.duration;
            emit({ type: 'tts_audio_chunk', durationMs: Math.round(buffer.duration * 1000) });
          } catch { /* malformed audio frame; keep the socket alive */ }
        }
        return;
      }
      const message = parseJsonLine(event.data);
      const payload = message.payload || {};
      const text = payload.text_msg?.content || payload.transcription?.text || message.text;
      if (message.type === 9 && text) emit({ type: 'transcript', data: { role: 'user', phase: 'final', text } });
      if (message.type === 10 && text) emit({ type: 'transcript', data: { role: 'assistant', phase: 'final', text } });
      if (message.type === 2) emit({ type: 'live_rtc_ready', data: payload });
      if (message.type === 6) emit({ type: 'live_rtc_closed', reason: payload.hangup?.hangup_reason });
      options.onSignal?.(message);
    });
    realtimeSocket.addEventListener?.('close', () => { rtcStatus = 'closed'; emit({ type: 'live_rtc_closed' }); });
    sendSignal(1, { conn_init: { version: 1 } });
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    audioContext = new AudioCtor();
    const source = audioContext.createMediaStreamSource(mediaStream);
    audioProcessor = audioContext.createScriptProcessor(4096, 1, 1);
    audioProcessor.onaudioprocess = (event) => {
      if (realtimeSocket?.readyState !== 1) return;
      const samples = downsamplePcm(event.inputBuffer.getChannelData(0), audioContext.sampleRate, 24000);
      realtimeSocket.send(pcm16Bytes(samples));
    };
    source.connect(audioProcessor);
    audioProcessor.connect(audioContext.destination);
    rtcStatus = 'connected';
    emit({ type: 'live_rtc_connected', transport: 'vidu-websocket-pcm' });
    return { connected: true, status: rtcStatus, socket: realtimeSocket, mediaStream };
  };

  const closeRtc = () => {
    audioProcessor?.disconnect?.();
    audioProcessor = null;
    audioContext?.close?.();
    audioContext = null;
    if (realtimeSocket?.readyState === 1 && activeSession?.rtc) {
      const descriptor = rtcDescriptor(activeSession);
      realtimeSeq += 1;
      try {
        realtimeSocket.send(JSON.stringify({ type: 5, live_id: descriptor?.liveId, conn_id: descriptor?.connId, seq_id: realtimeSeq, payload: { hangup: { hangup_reason: 'client_hangup' } } }));
      } catch { /* socket may already be closing */ }
    }
    realtimeSocket?.close?.();
    realtimeSocket = null;
    sendRealtimeSignal = null;
    playbackTime = 0;
    if (typeof peer?.leaveChannel === 'function') void peer.leaveChannel().catch?.(() => {});
    else peer?.close?.();
    peer = null;
    mediaStream?.getTracks?.().forEach((track) => track.stop());
    mediaStream = null;
    rtcStatus = 'closed';
    emit({ type: 'live_rtc_closed' });
  };

  const chat = async (payload = {}, handlers = {}) => {
    const input = typeof payload === 'string' ? { text: payload } : payload;
    const onText = handlers.onText || (() => {});
    if (activeSession?.mode === 'live' && sendRealtimeSignal) {
      const sent = sendRealtimeSignal(99, { text_msg: { content: String(input.text || '').slice(0, 2000) } });
      if (sent) return { mode: 'live', sent: true, text: '' };
    }
    try {
      if (typeof fetchImpl !== 'function') throw new Error('Companion runtime requires fetch');
      const response = await fetchImpl(endpoint('/chat'), {
        method: 'POST',
        headers: { Accept: 'application/x-ndjson, application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, sessionId: input.sessionId || activeSession?.sessionId }),
      });
      if (!response.ok) {
        const body = await response.text();
        const error = new Error(body || `Companion chat returned ${response.status}`);
        error.status = response.status;
        throw error;
      }

      if (!response.body) {
        const body = await response.json();
        if (body?.text) onText(body.text, body);
        emit(body);
        return body;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const result = { text: '', events: [] };
      const consume = (line) => {
        if (!line.trim()) return;
        const event = parseJsonLine(line);
        result.events.push(event);
        if (event.type === 'text_delta' || event.type === 'text') {
          const text = String(event.text || '');
          result.text += text;
          onText(text, event);
        }
        emit(event);
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        lines.forEach(consume);
        if (done) break;
      }
      consume(buffer);
      return result;
    } catch (rawError) {
      const error = asError(rawError, 'Companion chat failed');
      if (fallbackProvider && typeof fallbackProvider.chat === 'function') {
        const result = await fallbackProvider.chat(input);
        return { ...result, mode: 'sandbox', simulated: true, fallbackReason: error.message };
      }
      throw error;
    }
  };

  const queueAction = async (action, payload = {}) => {
    const body = typeof action === 'string' ? { ...payload, action } : action;
    if (activeSession?.mode === 'live' && sendRealtimeSignal) {
      const sent = sendRealtimeSignal(101, { text_action: { content: String(body.action || '').slice(0, 128) } });
      if (sent) return { mode: 'live', sent: true };
    }
    try {
      const result = await request('/action', {
        method: 'POST',
        body: JSON.stringify({ ...body, sessionId: body.sessionId || activeSession?.sessionId }),
      });
      emit(result);
      return result;
    } catch (rawError) {
      const error = asError(rawError, 'Companion action failed');
      if (fallbackProvider && typeof fallbackProvider.queueAction === 'function') {
        const result = await fallbackProvider.queueAction(body.action || body);
        return { ...result, mode: 'sandbox', simulated: true, fallbackReason: error.message };
      }
      throw error;
    }
  };

  const connectEvents = (sessionId = activeSession?.sessionId) => {
    if (!WebSocketImpl) {
      emit({ type: 'runtime_fallback', source: 'companion-client', error: 'WebSocket is unavailable' });
      return { close: () => {} };
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const httpRoot = root.startsWith('http://') || root.startsWith('https://') ? root : origin + root;
    const wsRoot = httpRoot.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
    socket = new WebSocketImpl(`${wsRoot}/events${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`);
    socket.addEventListener?.('open', () => emit({ type: 'events_connected', sessionId }));
    socket.addEventListener?.('message', (message) => {
      const event = parseJsonLine(typeof message.data === 'string' ? message.data : '');
      emit(event);
    });
    socket.addEventListener?.('error', (event) => emit({ type: 'events_error', error: event }));
    socket.addEventListener?.('close', () => emit({ type: 'events_closed', sessionId }));
    return {
      socket,
      close: () => {
        if (socket && socket.readyState < 2) socket.close();
        socket = null;
      },
    };
  };

  const endSession = async (payload = {}) => {
    const body = { ...payload, sessionId: payload.sessionId || activeSession?.sessionId };
    try {
      const result = await request('/end', { method: 'POST', body: JSON.stringify(body) });
      activeSession = null;
      closeRtc();
      socket?.close();
      socket = null;
      emit(result);
      return result;
    } catch (rawError) {
      const error = asError(rawError, 'Companion session end failed');
      activeSession = null;
      closeRtc();
      socket?.close();
      socket = null;
      if (fallbackProvider?.endSession) return fallbackProvider.endSession(payload);
      return { mode: 'sandbox', simulated: true, ended: true, fallbackReason: error.message };
    }
  };

  return Object.freeze({
    baseUrl: root,
    runtimeConfigured,
    createSession,
    connectRtc,
    closeRtc,
    chat,
    queueAction,
    connectEvents,
    endSession,
    getSession: () => activeSession,
    getRtcStatus: () => rtcStatus,
  });
}

export default createCompanionClient;
