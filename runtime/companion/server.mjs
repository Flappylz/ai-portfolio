import '../env.mjs';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { URL } from 'node:url';
import { WebSocketServer } from 'ws';

const port = Number(process.env.COMPANION_PORT || 8792);
const sessions = new Map();
const subscribers = new Map();
const allowedActions = new Map([
  ['sunglasses', '戴上墨镜'],
  ['heart', '比心'],
  ['closer', '靠近镜头'],
  ['hair', '撩头发'],
  ['wave', '挥手'],
  ['nod', '点头'],
]);

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': process.env.CORS_ORIGIN || '*',
  'access-control-allow-headers': 'content-type, authorization',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

const now = () => new Date().toISOString();
const has = (name) => Boolean(String(process.env[name] || '').trim());
const newTraceId = () => `trace_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
const newSessionId = () => `cmp_${randomUUID().replaceAll('-', '').slice(0, 16)}`;

function sendJson(res, status, body) {
  res.writeHead(status, jsonHeaders);
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function liveConfigStatus() {
  return {
    configured: has('VIDU_API_KEY') && has('VIDU_AVATAR_ID'),
    apiKeyConfigured: has('VIDU_API_KEY'),
    avatarConfigured: has('VIDU_AVATAR_ID'),
    model: process.env.VIDU_MODEL || 'vidu-s2',
    baseUrl: process.env.VIDU_API_BASE_URL || 'https://api.vidu.com',
    path: process.env.VIDU_LIVE_PATH || '/live/v1/lives',
  };
}

function appendEvent(session, type, data = {}) {
  const event = {
    type,
    timestamp: now(),
    sessionId: session.sessionId,
    traceId: session.traceId,
    mode: session.mode,
    simulated: session.mode === 'sandbox',
    data,
  };
  session.events.push(event);
  const clients = subscribers.get(session.sessionId) || new Set();
  for (const socket of clients) {
    if (socket.readyState === 1) socket.send(JSON.stringify(event));
  }
  return event;
}

function sandboxProvider() {
  return {
    mode: 'sandbox',
    simulated: true,
    transport: 'browser-simulation',
    rtc: null,
    avatar: {
      id: 'companion-xiaoman',
      image: '/assets/avatars/companion-xiaoman.svg',
      renderer: 'static-css-breathing',
    },
    liveConfigured: liveConfigStatus().configured,
    fallbackReason: liveConfigStatus().configured ? null : 'VIDU credentials are not configured',
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

function errorCodeFromResponse(status, body) {
  const upstream = body?.error?.code || body?.code || body?.message;
  return `VIDU_${status}_${String(upstream || 'UPSTREAM_ERROR').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}`;
}

function pickRtc(payload) {
  return payload?.rtc || payload?.live?.rtc || payload?.data?.rtc || payload?.data?.live?.rtc || null;
}

function pickLive(payload) {
  return payload?.live || payload?.data?.live || payload?.data || payload || {};
}

async function viduProvider(request = {}) {
  const config = liveConfigStatus();
  if (!config.configured) {
    const error = new Error('VIDU_CREDENTIALS_MISSING');
    error.code = 'VIDU_CREDENTIALS_MISSING';
    error.missing = ['VIDU_API_KEY', 'VIDU_AVATAR_ID'].filter((name) => !has(name));
    throw error;
  }
  const baseUrl = config.baseUrl.replace(/\/$/, '');
  const path = config.path.startsWith('/') ? config.path : `/${config.path}`;
  const model = String(request.model || config.model || 'vidu-s2');
  const avatarId = String(request.avatarId || process.env.VIDU_AVATAR_ID);
  const body = {
    model,
    avatar_id: avatarId,
    managed_rtc: {},
  };
  if (request.language) body.language = String(request.language);
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Token ${process.env.VIDU_API_KEY}`,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text.slice(0, 500) };
  }
  if (!response.ok) {
    const error = new Error(errorCodeFromResponse(response.status, payload));
    error.code = 'VIDU_PROVIDER_ERROR';
    error.status = response.status;
    error.upstreamCode = errorCodeFromResponse(response.status, payload);
    throw error;
  }
  const live = pickLive(payload);
  const rtc = pickRtc(payload);
  if (!rtc) {
    const error = new Error('VIDU_RTC_INFO_MISSING');
    error.code = 'VIDU_RTC_INFO_MISSING';
    throw error;
  }
  const expiresAt = rtc.expires_at || rtc.expire_at || payload.expires_at || payload.client_secret_expires_at || new Date(Date.now() + 10 * 60 * 1000).toISOString();
  return {
    mode: 'live',
    simulated: false,
    transport: 'vidu-s2-live',
    rtc: {
      ...rtc,
      clientSecret: payload.client_secret || rtc.client_secret || undefined,
      liveId: live.id || payload.live_id || null,
      websocketUrl: payload.websocket_url || rtc.websocket_url || null,
    },
    avatar: { id: avatarId, model, renderer: 'vidu-s2-live' },
    liveConfigured: true,
    fallbackReason: null,
    expiresAt,
  };
}

function sessionResponse(session) {
  return {
    sessionId: session.sessionId,
    traceId: session.traceId,
    mode: session.mode,
    simulated: session.mode === 'sandbox',
    transport: session.transport,
    rtc: session.rtc,
    avatar: session.avatar,
    expiresAt: session.expiresAt,
    liveConfigured: session.liveConfigured,
    fallbackReason: session.fallbackReason,
    status: session.status,
    createdAt: session.createdAt,
  };
}

function createSession(payload = {}) {
  const requestedMode = payload.mode === 'live' ? 'live' : 'sandbox';
  const session = {
    sessionId: newSessionId(),
    traceId: newTraceId(),
    mode: 'sandbox',
    transport: 'browser-simulation',
    rtc: null,
    avatar: null,
    expiresAt: null,
    liveConfigured: liveConfigStatus().configured,
    fallbackReason: null,
    status: 'created',
    createdAt: now(),
    events: [],
    messages: [],
  };
  const sandbox = sandboxProvider();
  Object.assign(session, sandbox);
  session.status = 'ready';
  sessions.set(session.sessionId, session);
  subscribers.set(session.sessionId, new Set());
  appendEvent(session, 'session_created', { requestedMode, provider: 'sandboxProvider' });
  appendEvent(session, 'sandbox_ready', { reason: session.fallbackReason || 'explicit sandbox mode' });
  return { session, requestedMode };
}

async function createLiveSession(payload = {}) {
  const session = createSession(payload).session;
  try {
    const live = await viduProvider(payload);
    session.events = [];
    Object.assign(session, live, { status: 'ready' });
    appendEvent(session, 'session_created', { requestedMode: 'live', provider: 'viduProvider' });
    appendEvent(session, 'live_session_created', { provider: 'viduProvider', model: live.avatar.model });
    return { session, requestedMode: 'live' };
  } catch (error) {
    const fallbackReason = error.code === 'VIDU_CREDENTIALS_MISSING'
      ? `${error.code}: ${(error.missing || []).join(', ')}`
      : error.message || 'VIDU_PROVIDER_ERROR';
    session.fallbackReason = fallbackReason;
    session.liveConfigured = liveConfigStatus().configured;
    appendEvent(session, 'provider_fallback', { provider: 'viduProvider', reason: fallbackReason });
    if (payload.strictLive === true) {
      session.status = 'error';
      return { session, error: error.code || 'VIDU_PROVIDER_ERROR', status: error.status || 503 };
    }
    return { session, requestedMode: 'live' };
  }
}

async function streamChat(res, session, text) {
  res.writeHead(200, {
    ...jsonHeaders,
    'content-type': 'application/x-ndjson; charset=utf-8',
    'transfer-encoding': 'chunked',
  });
  const value = String(text || '').trim();
  const answer = session.mode === 'sandbox'
    ? '我听到了。这里是 Sandbox 演示，会把对话、动作和运行事件完整记录下来。'
    : '';
  appendEvent(session, 'transcript', { role: 'user', phase: 'final', text: value });
  session.messages.push({ role: 'user', text: value, at: now() });
  if (session.mode === 'live') {
    const event = { type: 'error', code: 'LIVE_CHAT_RELAY_PENDING', message: 'Vidu Live 会话已创建，文本需通过其实时 WebSocket 通道发送。' };
    res.write(`${JSON.stringify(event)}\n`);
    res.end();
    appendEvent(session, 'error', { code: event.code });
    return;
  }
  const words = answer.match(/.{1,12}/gu) || [answer];
  for (const chunk of words) {
    const event = { type: 'text_delta', text: chunk, mode: 'sandbox', simulated: true };
    res.write(`${JSON.stringify(event)}\n`);
    await new Promise((resolve) => setTimeout(resolve, 35));
  }
  session.messages.push({ role: 'assistant', text: answer, at: now() });
  appendEvent(session, 'transcript', { role: 'assistant', phase: 'final', text: answer });
  appendEvent(session, 'tts', { provider: 'browser-speechSynthesis', simulated: true, text: answer });
  res.write(`${JSON.stringify({ type: 'done', mode: 'sandbox', simulated: true })}\n`);
  res.end();
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'GET' && url.pathname === '/api/companion/health') {
      return sendJson(res, 200, { ok: true, service: 'companion-runtime', now: now(), vidu: liveConfigStatus() });
    }
    if (req.method === 'POST' && url.pathname === '/api/companion/session') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'INVALID_JSON' });
      const result = body.mode === 'live' ? await createLiveSession(body) : createSession(body);
      if (result.error) return sendJson(res, result.status || 503, { error: result.error, session: sessionResponse(result.session), missing: result.session.fallbackReason });
      return sendJson(res, 201, sessionResponse(result.session));
    }
    if (req.method === 'POST' && url.pathname === '/api/companion/chat') {
      const body = await readBody(req);
      const session = sessions.get(body?.sessionId);
      if (!session) return sendJson(res, 404, { error: 'SESSION_NOT_FOUND' });
      return streamChat(res, session, body?.text);
    }
    if (req.method === 'POST' && url.pathname === '/api/companion/action') {
      const body = await readBody(req);
      const session = sessions.get(body?.sessionId);
      if (!session) return sendJson(res, 404, { error: 'SESSION_NOT_FOUND' });
      const actionId = String(body?.action || '');
      if (!allowedActions.has(actionId)) return sendJson(res, 400, { error: 'ACTION_NOT_ALLOWED', allowed: [...allowedActions.keys()] });
      const event = appendEvent(session, 'action', { actionId, label: allowedActions.get(actionId), queue: 'accepted' });
      return sendJson(res, 202, { ok: true, mode: session.mode, event });
    }
    if (req.method === 'POST' && url.pathname === '/api/companion/end') {
      const body = await readBody(req);
      const session = sessions.get(body?.sessionId);
      if (!session) return sendJson(res, 404, { error: 'SESSION_NOT_FOUND' });
      session.status = 'ended';
      appendEvent(session, 'ended', { reason: body?.reason || 'user' });
      return sendJson(res, 200, sessionResponse(session));
    }
    sendJson(res, 404, { error: 'NOT_FOUND' });
  } catch (error) {
    sendJson(res, 500, { error: 'COMPANION_RUNTIME_ERROR', message: error instanceof Error ? error.message : 'unknown error' });
  }
});

const eventsWss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname !== '/api/companion/events') return socket.destroy();
  const sessionId = url.searchParams.get('sessionId');
  const session = sessions.get(sessionId);
  if (!session) return socket.destroy();
  eventsWss.handleUpgrade(req, socket, head, (ws) => {
    const clients = subscribers.get(sessionId) || new Set();
    clients.add(ws);
    subscribers.set(sessionId, clients);
    for (const event of session.events) ws.send(JSON.stringify(event));
    ws.on('close', () => clients.delete(ws));
  });
});

export function startCompanionServer() {
  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`companion-runtime listening on http://127.0.0.1:${port}`);
      resolve(server);
    });
  });
}

export { sandboxProvider, viduProvider, server };

const entry = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (entry) startCompanionServer();
