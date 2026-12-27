// Pages only invokes this module for the prefixes in _routes.json. Neither
// service names nor account-specific origins are part of the browser bundle.
const site = 'https://fengliangze.pages.dev';
const signer = 'https://fengliangze-ai-voice-runtime.wellsfung.chatgpt.site';
const issue = /^\/digest\/(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2})\/(?:podcast\.mp3|(?:manifest|overview)\.json|(?:digest|script|coverage|summary)\.md|deck\.(?:pdf|pptx)|sources\.csv)$/;
const sample = /^\/assets\/podcast\/(?:calm|casual)\.mp3$/;
const voiceRead = /^\/api\/(?:health|voice\/(?:catalog(?:\/voices)?|session\/[a-zA-Z0-9_-]{1,96}\/trace))$/;
const voiceWrite = /^\/api\/voice\/(?:session|answer|end|preview|session\/[a-zA-Z0-9_-]{1,96}\/event)$/;

function route(path) {
  if (path === '/api/overview' || issue.test(path) || sample.test(path))
    return { service: 'PODCAST', path, method: 'GET', public: true };
  if (path === '/api/podcast/quota') return { service: 'PODCAST', path, method: 'GET' };
  if (path === '/api/podcast') return { service: 'PODCAST', path, method: 'POST' };
  if (path === '/bank/intent') return { service: 'BANK', path: '/intent', method: 'POST' };
  const match = /^\/(voice|voice-backup)(\/api\/.*)$/.exec(path);
  if (!match) return;
  const target = { service: match[1] === 'voice' ? 'SIGNER' : 'VOICE', path: match[2] };
  if (voiceRead.test(target.path)) return { ...target, method: 'GET' };
  if (voiceWrite.test(target.path)) return { ...target, method: 'POST' };
  if (target.path === '/api/voice/events') return { ...target, method: 'GET', socket: true };
}

function reject(status) {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } });
}

// Keep the browser's same-origin boundary at the public edge, including for
// WebSocket handshakes which do not receive browser CORS preflights.
function allowed(req, url, target) {
  if (target.public) return true;
  const source = req.headers.get('origin');
  if (source && source !== url.origin) return false;
  if (['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site'))) return false;
  return !!source || (req.method === 'GET' && !target.socket);
}

const kept = new Set(['accept', 'accept-language', 'content-type', 'content-length', 'content-encoding',
  'range', 'if-range', 'if-none-match', 'if-modified-since', 'cf-connecting-ip', 'user-agent',
  'sec-fetch-site', 'upgrade', 'connection', 'sec-websocket-version', 'sec-websocket-key',
  'sec-websocket-protocol', 'sec-websocket-extensions']);
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const target = route(url.pathname);
    if (!target) return reject(404);
    if (!allowed(request, url, target)) return reject(403);
    if (target.method !== request.method && !(target.public && request.method === 'HEAD')) return reject(405);
    const upgrade = request.headers.get('upgrade');
    if (target.socket ? upgrade?.toLowerCase() !== 'websocket' : upgrade) return reject(400);
    if (request.method === 'POST' && !/^application\/json\b/i.test(request.headers.get('content-type') || '')) return reject(415);

    const direct = target.service === 'SIGNER';
    const address = (direct ? signer : site) + target.path + url.search;
    const upstream = new Request(address, request);
    for (const key of [...upstream.headers.keys()]) {
      if (!kept.has(key) || (!target.socket && /^(?:connection|sec-websocket)/.test(key))) upstream.headers.delete(key);
    }
    // Production and its previews use one registered service origin. Do not
    // grant arbitrary preview domains CORS access on any backend.
    if (request.headers.has('origin')) upstream.headers.set('origin', site);
    try {
      const response = direct ? await fetch(upstream) : await env[target.service].fetch(upstream);
      if (response.status === 101) return response;
      if (response.headers.has('location')) return reject(502);
      const headers = new Headers(response.headers);
      for (const key of [...headers.keys()]) {
        if (/^(?:access-control-|set-cookie|content-location|link$|server-timing)/i.test(key)) headers.delete(key);
      }
      if (!target.public) headers.set('cache-control', 'no-store');
      headers.set('x-content-type-options', 'nosniff');
      return new Response(request.method === 'HEAD' ? null : response.body, {
        status: response.status, statusText: response.statusText, headers
      });
    } catch {
      return reject(502);
    }
  }
};
