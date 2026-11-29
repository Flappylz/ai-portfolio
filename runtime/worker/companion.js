// Companion Worker adapter. Long-lived Vidu credentials stay server-side; the
// browser receives only the short-lived RTC payload returned by Vidu.

const sessions = new Map();
const sockets = new Map();
const ACTIONS = new Map([
  ['sunglasses', '戴上墨镜'],
  ['heart', '比心'],
  ['closer', '靠近镜头'],
  ['hair', '撩头发'],
  ['wave', '挥手'],
  ['nod', '点头']
]);
const SESSION_TTL_MS = 30 * 60 * 1000;
const now = () => new Date().toISOString();
const id = (prefix) => `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
const has = (env, key) => Boolean(String(env[key] || '').trim());
const cors = (env, origin = '') => {
  const configured = String(env.CORS_ORIGIN || 'https://flappylz.github.io').split(',').map((item) => item.trim()).filter(Boolean);
  return {
    'access-control-allow-origin': configured.includes(origin) ? origin : configured[0],
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'cache-control': 'no-store',
    vary: 'Origin'
  };
};

const json = (body, status, env, origin = '') => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...cors(env, origin) }
});

const readBody = async (request) => request.json().catch(() => null);
const sessionKey = (sessionId) => `companion-trace:${sessionId}`;

export function companionConfig(env) {
  return {
    configured: has(env, 'VIDU_API_KEY') && has(env, 'VIDU_AVATAR_ID'),
    apiKeyConfigured: has(env, 'VIDU_API_KEY'),
    avatarConfigured: has(env, 'VIDU_AVATAR_ID'),
    model: String(env.VIDU_MODEL || 'vidu-s2'),
    baseUrl: String(env.VIDU_API_BASE_URL || 'https://api.vidu.com').replace(/\/$/, ''),
    path: String(env.VIDU_LIVE_PATH || '/live/s_avatar/realtime').startsWith('/')
      ? String(env.VIDU_LIVE_PATH || '/live/s_avatar/realtime')
      : `/${env.VIDU_LIVE_PATH}`
  };
}

function sandboxProvider(env, reason = null) {
  const config = companionConfig(env);
  return {
    mode: 'sandbox',
    simulated: true,
    transport: 'browser-simulation',
    rtc: null,
    avatar: { id: 'companion-xiaoman', image: '/assets/avatars/companion-xiaoman.svg', renderer: 'static-css-breathing' },
    liveConfigured: config.configured,
    fallbackReason: reason || (config.configured ? null : 'VIDU credentials are not configured'),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString()
  };
}

const pickLive = (payload) => payload?.live || payload?.data?.live || payload?.data || payload || {};
const pickRtc = (payload) => payload?.rtc || payload?.live?.rtc || payload?.data?.rtc || payload?.data?.live?.rtc || null;

async function createViduSession(payload, env) {
  const config = companionConfig(env);
  if (!config.configured) {
    const error = new Error('VIDU_CREDENTIALS_MISSING');
    error.missing = ['VIDU_API_KEY', 'VIDU_AVATAR_ID'].filter((key) => !has(env, key));
    throw error;
  }
  const persona = String(payload.persona || env.VIDU_AVATAR_PERSONA || '你是小满，一个温柔、自然、会认真倾听的桌面陪伴型数字人。回答简洁，先理解对方，再给出下一步。').slice(0, 50000);
  const response = await fetch(`${config.baseUrl}${config.path}`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Token ${env.VIDU_API_KEY}`
    },
    body: JSON.stringify({
      model: String(payload.model || config.model),
      call_mode: payload.callMode === 'audio' ? 'audio' : 'video',
      avatar: { id: String(payload.avatarId || env.VIDU_AVATAR_ID), persona },
      audio: { enable_transcription: true },
      vad: { type: 'server', threshold: 0.5, silence_duration_ms: 420, idle_timeout_ms: 500 },
      llm: { temperature: 0.7, top_p: 0.8, top_k: 20, frequency_penalty: 1, presence_penalty: 0.3, seed: -1, max_tokens: 256 },
      enable_recording: false,
      idle_timeout_seconds: 1800
    }),
    signal: AbortSignal.timeout(10000)
  });
  const raw = await response.text();
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { raw: raw.slice(0, 500) }; }
  if (!response.ok) {
    const upstream = body?.error?.code || body?.code || body?.message || `HTTP_${response.status}`;
    const error = new Error(`VIDU_${response.status}_${String(upstream).replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 80)}`);
    error.status = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw error;
  }
  const rtc = pickRtc(body);
  if (!rtc) throw new Error('VIDU_RTC_INFO_MISSING');
  const live = pickLive(body);
  const liveId = live.id || body.live_id || null;
  if (!liveId) throw new Error('VIDU_LIVE_ID_MISSING');
  return {
    mode: 'live',
    simulated: false,
    transport: 'vidu-s2-realtime',
    liveId,
    controlPath: '/api/companion/control',
    rtc: {
      ...rtc,
      provider: rtc.provider || 'artc',
      appId: rtc.app_id || rtc.appId || null,
      channelId: rtc.channel_id || rtc.channelId || null,
      userId: rtc.user_id || rtc.userId || null,
      token: rtc.token || null,
      tokenExpireAt: rtc.token_expire_at || rtc.tokenExpireAt || null,
      liveId,
      websocketUrl: '/api/companion/control',
      media: 'alirtc'
    },
    avatar: { id: String(payload.avatarId || env.VIDU_AVATAR_ID), model: String(payload.model || config.model), renderer: 'vidu-s2-live' },
    liveConfigured: true,
    fallbackReason: null,
    expiresAt: rtc.expires_at || rtc.expire_at || body.expires_at || body.client_secret_expires_at || new Date(Date.now() + 10 * 60 * 1000).toISOString()
  };
}

function snapshot(session) {
  const { events, messages, ...summary } = session;
  return { ...summary, events, messages, persistence: 'durable_kv' };
}

async function persist(session, env) {
  if (!env.COMPANION_KV && !env.TRACE_KV) return;
  const binding = env.COMPANION_KV || env.TRACE_KV;
  await binding.put(sessionKey(session.sessionId), JSON.stringify(snapshot(session)), { expirationTtl: 24 * 3600 }).catch(() => {});
}

async function load(sessionId, env) {
  const current = sessions.get(sessionId);
  if (current) return current;
  const binding = env.COMPANION_KV || env.TRACE_KV;
  if (!binding) return null;
  const stored = await binding.get(sessionKey(sessionId), 'json').catch(() => null);
  if (!stored) return null;
  const session = { ...stored, events: Array.isArray(stored.events) ? stored.events : [], messages: Array.isArray(stored.messages) ? stored.messages : [] };
  sessions.set(sessionId, session);
  return session;
}

function emit(session, type, data, env) {
  const event = { type, ts: now(), sessionId: session.sessionId, traceId: session.traceId, mode: session.mode, simulated: session.mode === 'sandbox', ...data };
  session.events.push(event);
  for (const socket of sockets.get(session.sessionId) || []) {
    try { if (socket.readyState === 1) socket.send(JSON.stringify(event)); } catch {}
  }
  void persist(session, env);
  return event;
}

function response(session) {
  const { events, messages, ...summary } = session;
  return { ...summary, simulated: session.mode === 'sandbox' };
}

function prune() {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [sessionId, session] of sessions) {
    if (Date.parse(session.createdAt) < cutoff) {
      sessions.delete(sessionId);
      sockets.delete(sessionId);
    }
  }
}

async function createSession(payload, env) {
  prune();
  const session = {
    sessionId: id('cmp'),
    traceId: id('trace'),
    status: 'ready',
    createdAt: now(),
    events: [],
    messages: [],
    connId: null,
    ...sandboxProvider(env)
  };
  sessions.set(session.sessionId, session);
  if (payload.mode === 'live') {
    try {
      Object.assign(session, await createViduSession(payload, env));
    } catch (error) {
      session.fallbackReason = error.message || 'VIDU_PROVIDER_ERROR';
      if (payload.strictLive === true) {
        session.status = 'error';
        emit(session, 'error', { code: session.fallbackReason }, env);
        await persist(session, env);
        return { session, error: session.fallbackReason, status: error.status || 503 };
      }
      emit(session, 'provider_fallback', { provider: 'viduProvider', reason: session.fallbackReason }, env);
    }
  }
  emit(session, 'session_created', { requestedMode: payload.mode === 'live' ? 'live' : 'sandbox', provider: session.mode === 'live' ? 'viduProvider' : 'sandboxProvider' }, env);
  if (session.mode === 'sandbox') emit(session, 'sandbox_ready', { reason: session.fallbackReason || 'explicit sandbox mode' }, env);
  await persist(session, env);
  return { session };
}

async function streamChat(session, text, env) {
  const value = String(text || '').trim().slice(0, 2000);
  const answer = '我听到了。这里是 Sandbox 演示，会把对话、动作和运行事件完整记录下来。';
  emit(session, 'transcript', { role: 'user', phase: 'final', text: value }, env);
  session.messages.push({ role: 'user', text: value, at: now() });
  if (session.mode === 'live') {
    const event = { type: 'error', code: 'LIVE_CHAT_RELAY_PENDING', message: 'Vidu Live 会话已创建，文本需通过其实时 WebSocket 通道发送。' };
    emit(session, 'error', { code: event.code }, env);
    return new Response(`${JSON.stringify(event)}\n`, { status: 200, headers: { 'content-type': 'application/x-ndjson; charset=utf-8', ...cors(env) } });
  }
  const encoder = new TextEncoder();
  const chunks = answer.match(/.{1,12}/gu) || [answer];
  const stream = new ReadableStream({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: 'text_delta', text: chunk, mode: 'sandbox', simulated: true })}\n`));
        await new Promise((resolve) => setTimeout(resolve, 35));
      }
      session.messages.push({ role: 'assistant', text: answer, at: now() });
      emit(session, 'transcript', { role: 'assistant', phase: 'final', text: answer }, env);
      emit(session, 'tts', { provider: 'browser-speechSynthesis', simulated: true, text: answer }, env);
      controller.enqueue(encoder.encode(`${JSON.stringify({ type: 'done', mode: 'sandbox', simulated: true })}\n`));
      controller.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson; charset=utf-8', ...cors(env) } });
}

async function eventsSocket(request, env, session) {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || typeof WebSocketPair === 'undefined') return json({ error: 'WEBSOCKET_REQUIRED' }, 426, env, request.headers.get('Origin') || '');
  const pair = new WebSocketPair();
  const client = pair[0];
  const socket = pair[1];
  socket.accept();
  const clients = sockets.get(session.sessionId) || new Set();
  clients.add(socket);
  sockets.set(session.sessionId, clients);
  for (const event of session.events) socket.send(JSON.stringify(event));
  socket.addEventListener('close', () => clients.delete(socket));
  socket.addEventListener('error', () => clients.delete(socket));
  return new Response(null, { status: 101, webSocket: client, headers: cors(env, request.headers.get('Origin') || '') });
}

async function controlSocket(request, env, session) {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || typeof WebSocketPair === 'undefined') return json({ error: 'WEBSOCKET_REQUIRED' }, 426, env, request.headers.get('Origin') || '');
  if (session.mode !== 'live' || !session.liveId || !env.VIDU_API_KEY) return json({ error: 'LIVE_CONTROL_UNAVAILABLE', mode: session.mode }, 409, env, request.headers.get('Origin') || '');
  const config = companionConfig(env);
  const url = new URL(request.url);
  const connId = url.searchParams.get('conn_id') || id('conn');
  session.connId = connId;
  const upstreamBase = config.baseUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
  const upstreamUrl = `${upstreamBase}/live/ws/live/connect?live_id=${encodeURIComponent(session.liveId)}&conn_id=${encodeURIComponent(connId)}`;
  let upstream;
  try {
    upstream = await fetch(upstreamUrl, { headers: { Upgrade: 'websocket', Authorization: `Token ${env.VIDU_API_KEY}` }, signal: AbortSignal.timeout(10000) });
  } catch {
    return json({ error: 'VIDU_CONTROL_UNREACHABLE' }, 502, env, request.headers.get('Origin') || '');
  }
  if (upstream.status !== 101 || !upstream.webSocket) return json({ error: 'VIDU_CONTROL_UPSTREAM', status: upstream.status }, 502, env, request.headers.get('Origin') || '');
  const pair = new WebSocketPair();
  const client = pair[0];
  const browser = pair[1];
  browser.accept();
  upstream.webSocket.accept();
  const bridge = (target, event) => { try { if (target.readyState === 1) target.send(event.data); } catch {} };
  browser.addEventListener('message', (event) => bridge(upstream.webSocket, event));
  upstream.webSocket.addEventListener('message', (event) => bridge(browser, event));
  const close = () => { try { browser.close(); } catch {} try { upstream.webSocket.close(); } catch {} };
  browser.addEventListener('close', close);
  browser.addEventListener('error', close);
  upstream.webSocket.addEventListener('close', close);
  upstream.webSocket.addEventListener('error', close);
  emit(session, 'control_connected', { connId }, env);
  return new Response(null, { status: 101, webSocket: client, headers: cors(env, request.headers.get('Origin') || '') });
}

export async function handleCompanionRequest(request, env, url) {
  if (!url.pathname.startsWith('/api/companion/')) return null;
  const origin = request.headers.get('Origin') || '';
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, origin) });
  if (request.method === 'GET' && url.pathname === '/api/companion/health') return json({ ok: true, service: 'companion-worker', provider: companionConfig(env), persistence: env.COMPANION_KV || env.TRACE_KV ? 'durable_kv' : 'worker_memory' }, 200, env, origin);
  if (request.method === 'POST' && url.pathname === '/api/companion/session') {
    const body = await readBody(request);
    if (!body || typeof body !== 'object') return json({ error: 'INVALID_JSON' }, 400, env, origin);
    const result = await createSession(body, env);
    if (result.error) return json({ error: result.error, session: response(result.session), missing: result.session.fallbackReason }, result.status, env, origin);
    return json(response(result.session), 201, env, origin);
  }
  const sessionId = url.searchParams.get('sessionId');
  if (request.method === 'GET' && url.pathname === '/api/companion/events') {
    const session = sessionId ? await load(sessionId, env) : null;
    return session ? eventsSocket(request, env, session) : json({ error: 'SESSION_NOT_FOUND' }, 404, env, origin);
  }
  if (request.method === 'GET' && url.pathname === '/api/companion/control') {
    const session = sessionId ? await load(sessionId, env) : null;
    return session ? controlSocket(request, env, session) : json({ error: 'SESSION_NOT_FOUND' }, 404, env, origin);
  }
  if (request.method === 'GET' && url.pathname.startsWith('/api/companion/session/') && url.pathname.endsWith('/trace')) {
    const traceSessionId = url.pathname.split('/').at(-2);
    const traceSession = await load(traceSessionId, env);
    if (!traceSession) return json({ error: 'SESSION_NOT_FOUND' }, 404, env, origin);
    return json({ ...snapshot(traceSession), persistence: env.COMPANION_KV || env.TRACE_KV ? 'durable_kv' : 'worker_memory' }, 200, env, origin);
  }
  const body = request.method === 'POST' ? await readBody(request) : null;
  const session = body?.sessionId ? await load(body.sessionId, env) : null;
  if (!session) return json({ error: 'SESSION_NOT_FOUND' }, 404, env, origin);
  if (request.method === 'POST' && url.pathname === '/api/companion/chat') return streamChat(session, body.text, env);
  if (request.method === 'POST' && url.pathname === '/api/companion/action') {
    const actionId = String(body.action || '');
    if (!ACTIONS.has(actionId)) return json({ error: 'ACTION_NOT_ALLOWED', allowed: [...ACTIONS.keys()] }, 400, env, origin);
    const event = emit(session, 'action', { actionId, label: ACTIONS.get(actionId), queue: 'accepted' }, env);
    return json({ ok: true, mode: session.mode, event }, 202, env, origin);
  }
  if (request.method === 'POST' && url.pathname === '/api/companion/end') {
    session.status = 'ended';
    const event = emit(session, 'ended', { reason: body.reason || 'user' }, env);
    await persist(session, env);
    return json({ ...response(session), event }, 200, env, origin);
  }
  return json({ error: 'NOT_FOUND' }, 404, env, origin);
}
