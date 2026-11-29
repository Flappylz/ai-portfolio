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

  const chat = async (payload = {}, handlers = {}) => {
    const input = typeof payload === 'string' ? { text: payload } : payload;
    const onText = handlers.onText || (() => {});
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
      socket?.close();
      socket = null;
      emit(result);
      return result;
    } catch (rawError) {
      const error = asError(rawError, 'Companion session end failed');
      activeSession = null;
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
    chat,
    queueAction,
    connectEvents,
    endSession,
    getSession: () => activeSession,
  });
}

export default createCompanionClient;
