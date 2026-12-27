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
    if (seekableVideo.has(url.pathname)) return serveVideo(request, env.ASSETS);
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

// These two public videos have seek controls. Some Pages origins return
// 200 for every byte range, so the media element reports seekable = [0, 0].
// Keep the common bytes=0- request streaming. Slice only a true subrange.
const seekableVideo = new Set(['/evidence/companion/motion.mp4', '/evidence/companion/interview.mp4']);

async function serveVideo(request, assets) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reject(405);
  const headers = new Headers(request.headers);
  const range = headers.get('range');
  const condition = headers.get('if-range');
  headers.delete('range');
  headers.delete('if-range');
  headers.set('accept-encoding', 'identity');
  const file = await assets.fetch(new Request(request.url, { method: request.method, headers }));
  if (file.status !== 200 || !file.headers.get('content-type')?.startsWith('video/mp4')) return file;
  const out = new Headers(file.headers);
  out.set('accept-ranges', 'bytes');
  const full = () => new Response(file.body, { headers: out });
  const parts = range?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!parts || !(parts[1] || parts[2]) || request.method === 'HEAD') return full();
  if (condition && !(condition.startsWith('"') && condition === out.get('etag')) &&
      condition !== out.get('last-modified')) return full();
  // The Pages binding can omit Content-Length even when the client later
  // sees it on the wire. For those two bounded assets, use the exact decoded
  // length rather than discarding the range request. Normal GETs still stream.
  const length = Number(out.get('content-length'));
  const bytes = length > 0 && !out.has('content-encoding') ? null : await file.arrayBuffer();
  const size = bytes?.byteLength ?? length;
  if (bytes) out.delete('content-encoding');
  const first = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const last = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1;
  if (first > last) {
    if (!bytes) await file.body?.cancel();
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}`, 'accept-ranges': 'bytes' } });
  }
  out.set('content-range', `bytes ${first}-${last}/${size}`);
  out.set('content-length', String(last - first + 1));
  const body = first === 0 && last === size - 1 ? bytes ?? file.body :
    new Uint8Array(bytes ?? await file.arrayBuffer(), first, last - first + 1);
  return new Response(body, { status: 206, headers: out });
}
