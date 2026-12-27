import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import QRCode from 'qrcode';
import pages from '../runtime/pages/_worker.js';
import bank from '../runtime/bank/worker.js';

const site = 'https://fengliangze.pages.dev';
const preview = 'https://test.fengliangze.pages.dev';
const read = path => readFile(path, 'utf8');
const json = (origin = preview, body = '{}') => ({
  method: 'POST', headers: { 'content-type': 'application/json', origin, 'content-length': String(Buffer.byteLength(body)) }, body
});
const req = (path, options) => new Request(preview + path, options);

test('Cloudflare Pages routes both players and the PDF to one public address', async () => {
  for (const [file, path] of [['index.html','/'],['podcast/index.html','/podcast/']]) {
    const html = await read(file);
    assert.ok(html.includes('rel="canonical" href="' + site + path + '"'));
    assert.ok(html.includes('property="og:url" content="' + site + path + '"'));
    assert.ok(html.includes('property="og:image" content="' + site + '/assets/'));
    assert.ok((await read('public/sitemap.xml')).includes('<loc>' + site + path + '</loc>'));
  }
  const qr = await QRCode.toString(site + '/', {
    type: 'svg', margin: 4, errorCorrectionLevel: 'Q', color: { dark: '#0b1020', light: '#ffffff' }, width: 420
  });
  assert.equal(await read('public/assets/portfolio-qr.svg'), qr);
  assert.ok((await read('public/robots.txt')).includes('Sitemap: ' + site + '/sitemap.xml'));
  const hash = createHash('sha256').update(await readFile('public/resume/fengliangze-ai-product-manager.pdf')).digest('hex');
  assert.ok((await read('src/site-frame.js')).includes('.pdf?v=' + hash.slice(0, 8)));
  for (const path of ['README.md','src/main.js','src/voice-runtime.js','src/sources/transport.js',
    'src/bank-assistant.js','public/evidence/ai-sources/snapshot.json']) {
    assert.doesNotMatch(await read(path), /(?:\d{5,12}@qq\.com|\.workers\.dev|flappylz\.github\.io\/ai-portfolio)/i);
  }
});

test('Only the selected paths run Functions. Ordinary portfolio assets go to Pages', async () => {
  const routing = JSON.parse(await read('runtime/pages/_routes.json'));
  const handled = path => routing.include.some(prefix => path.startsWith(prefix.replace(/\*$/, '')));
  for (const path of ['/','/podcast/','/evidence/ai-sources/','/assets/bank/logo.svg','/assets/index-test.js','/resume/cv.pdf']) {
    assert.equal(handled(path), false, path);
  }
  for (const path of ['/api/overview','/bank/intent','/api/podcast','/digest/2026-12-15/overview.json',
    '/assets/podcast/calm.mp3','/voice/api/health','/voice-backup/api/voice/session']) assert.ok(handled(path), path);
  const config = JSON.parse(await read('runtime/pages/wrangler.jsonc'));
  assert.deepEqual(config.services.map(s => s.binding).sort(), ['BANK', 'PODCAST', 'VOICE']);
});

test('Range requests are streamed with the original bytes and metadata. No downstream address or cookie leaks', async () => {
  const path = '/digest/2026-12-15/podcast.mp3?v=chat1';
  const headers = { cookie: 'demo=local', authorization: 'private', range: 'bytes=1-2', 'x-forwarded-for': 'private' };
  const response = await pages.fetch(req(path, { headers }), { PODCAST: { fetch(request) {
    assert.equal(request.url, site + path);
    assert.equal(request.headers.get('range'), 'bytes=1-2');
    for (const name of ['cookie','authorization','x-forwarded-for']) assert.ok(!request.headers.has(name));
    return new Response('bc', { status: 206, headers: {
      'content-range': 'bytes 1-2/3', 'content-type': 'audio/mpeg', 'set-cookie': 'private',
      'access-control-allow-origin': 'https://old.example', 'content-location': 'https://old.example'
    } });
  } } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 1-2/3');
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  for (const key of ['set-cookie','access-control-allow-origin','content-location']) assert.ok(!response.headers.has(key));
  assert.equal(await response.text(), 'bc');
});

test('A same-origin bank request reaches the classifier and retains the visitor limit', async () => {
  const options = json(preview, JSON.stringify({text:'这个月还有多少钱'}));
  options.headers['cf-connecting-ip'] = '192.0.2.4';
  let classification = 0;
  const response = await pages.fetch(req('/bank/intent',options), { BANK: { fetch(request) {
    assert.equal(request.url, site + '/intent');
    assert.equal(request.headers.get('origin'), site);
    return bank.fetch(request, {
      PER_VISITOR: { limit: async ({key}) => ({success:key==='192.0.2.4'}) },
      PER_SITE: { limit: async () => ({success:true}) },
      AI: { run: async () => { classification++; return { response:'{"intent":"balance"}' }; } }
    });
  } } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {intent:'balance'});
  assert.equal(classification, 1);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Topic generation preserves the stream, media type, POST body and quota status', async () => {
  const body = JSON.stringify({ topic: '为什么天空是蓝色的', voice:'calm' });
  const response = await pages.fetch(req('/api/podcast',json(preview,body)), { PODCAST:{ async fetch(request) {
    assert.equal(request.url, site + '/api/podcast');
    assert.equal(request.method, 'POST');
    assert.equal(await request.text(), body);
    return new Response('audio', {headers:{'content-type':'audio/mpeg'}});
  } } });
  assert.equal(await response.text(), 'audio');
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  const quota = await pages.fetch(req('/api/podcast/quota'), { PODCAST:{ fetch: () =>
    Response.json({code:'daily_limit'}, {status:429, headers:{'retry-after':'30'}}) } });
  assert.equal(quota.status,429);
  assert.equal(quota.headers.get('retry-after'),'30');
});

test('Voice readiness, trace and event paths remain on the selected service, including WebSocket upgrades', async t => {
  const calls = [];
  const serve = request => {
    calls.push([request.url,request.method]);
    if (request.headers.get('upgrade')) return { status:101, webSocket:true };
    return Response.json({ok:true});
  };
  t.mock.method(globalThis,'fetch',serve);
  for (const [prefix, up] of [['/voice','https://fengliangze-ai-voice-runtime.wellsfung.chatgpt.site'],['/voice-backup', site]]) {
    for (const [path,options] of [
      ['/api/health'],['/api/voice/catalog/voices?page=1'],['/api/voice/session',json()],
      ['/api/voice/answer',json()],['/api/voice/session/abc-2/event',json()],
      ['/api/voice/session/abc-2/trace'],['/api/voice/end',json()],
      ['/api/voice/events?sessionId=abc-2',{headers:{origin:preview,upgrade:'websocket'}}]
    ]) {
      const result = await pages.fetch(req(prefix+path,options),{VOICE:{fetch:serve}});
      assert.deepEqual(calls.at(-1),[up+path,options?.method || 'GET']);
      if (options?.headers?.upgrade) assert.equal(result.webSocket,true);
      else assert.equal(result.status,200);
    }
  }
});

test('Foreign writes, malformed upgrades, unknown services, and private paths stop before the backend', async () => {
  for (const [path,options,code] of [
    ['/bank/intent',json(site),403], ['/api/podcast',json('null'),403],
    ['/api/podcast',json('https://other.example'),403], ['/api/podcast',{method:'POST'},403],
    ['/api/podcast',{method:'POST',headers:{origin:preview},body:'{}'},415],
    ['/api/podcast/quota',{headers:{'sec-fetch-site':'cross-site'}},403],
    ['/voice/api/voice/events',{headers:{origin:preview}},400],
    ['/voice/api/voice/events',{headers:{origin:'https://other.example',upgrade:'websocket'}},403],
    ['/voice/api/health',{headers:{upgrade:'websocket',origin:preview}},400],
    ['/voice/api/voice/session',{},405], ['/api/config',{},404],
    ['/voice/api/ai/respond',json(),404], ['/bank/other',{},404],
    ['/digest/2026-12-15/private.json',{},404], ['/digest/2026-12-15/podcast.mp3',json(),405],
    ['/assets/podcast/other.mp3',{},404],['/voice-backup/api/voice/session/abc%2Fhi/trace',{},404]
  ]) {
    const response = await pages.fetch(req(path,options),{});
    assert.equal(response.status,code,path);
  }
  const env = {PODCAST:{fetch:()=>Response.redirect('https://other.example/')}};
  assert.equal((await pages.fetch(req('/api/overview'),env)).status,502);
});

// The actual script generated during packaging gets evaluated with synthetic
// deep links so a stale QR code can never turn into an arbitrary redirect.
test('Legacy entry preserves hashes, query strings and static record routes on the fixed new host', async () => {
  const text = await read('scripts/package-pages.mjs');
  const code = text.match(/<script>([\s\S]*?)<\/script>/)[1].replaceAll('\\\\','\\');
  for (const [from,to] of [
    ['/ai-portfolio/','/'], ['/ai-portfolio/?from=qr#/apps/football','/?from=qr#/apps/football'],
    ['/ai-portfolio/index.html#/projects/bank?view=architecture','/#/projects/bank?view=architecture'],
    ['/ai-portfolio/evidence/companion/index.html#run','/evidence/companion/#run'],
    ['/ai-portfolio///other.example','/other.example']
  ]) {
    let result;
    const location = new URL('https://example.org'+from);
    location.replace = href => {result=href;};
    runInNewContext(code,{URL,location});
    assert.equal(new URL(result).origin,site);
    assert.equal(result,site+to);
  }
});

test('Entry CSS can be displayed without waiting for another request, keeping image and font URLs intact', async () => {
  const { entryStyles } = await import('./entry-style.mjs');
  const compiled = 'main{background:url(./scene.webp)}aside{background:url("../assets/fonts/face.woff2")}a{background:url(data:image/svg+xml,%3csvg%3e)}';
  const sheet = { 'assets/theme.css':{type:'asset',source:compiled} };
  const input = '<link rel="icon" href="../favicon.svg"><link rel="stylesheet" crossorigin href="../assets/theme.css">';
  const result = entryStyles(input,'podcast/index.html',sheet);
  assert.equal(result, '<link rel="icon" href="../favicon.svg"><style data-css="/assets/theme.css">main{background:url(/assets/scene.webp)}aside{background:url("/assets/fonts/face.woff2")}a{background:url(data:image/svg+xml,%3csvg%3e)}</style>');
  assert.throws(()=>entryStyles(input,'podcast/index.html',{}),/Missing first-paint/);
  assert.throws(()=>entryStyles(input,'podcast/index.html',{'assets/theme.css':{type:'asset',source:'</style>'}}),/terminator/);
});

test('A delayed entry module leaves the home usable and deep links free of unrelated covers', async () => {
  const script = await read('src/first-paint.js');
  for (const hash of ['', '#/', '#/contact', '#/apps/ai-sources', '#/apps/bank']) {
    let status, timer, cancel, restore, attached, refreshed = 0, warning;
    const main = { replaceChildren(el){ status=el; }, prepend(el){ warning=el; } };
    const content = { querySelector(key){ return key==='main' ? main : null; } };
    const element = { dataset:{}, replaceChildren(node){ attached=node; },querySelector:()=>main };
    const document = {
      getElementById: id => id==='app' ? element : { content },
      createElement: () => ({ setAttribute(){}, append(...kids){ this.items=kids; }, remove(){ warning=null; } }),
      addEventListener(event, callback){ assert.equal(event,'DOMContentLoaded'); restore=callback; }
    };
    const window = { setTimeout(cb,ms){ timer=cb; assert.ok(ms>5000); return 1; }, clearTimeout(id){cancel=id;} };
    runInNewContext(script,{location:{hash,reload(){refreshed++;}},document,window});
    assert.equal(attached,content);
    if (hash.length<=2) {
      assert.equal(element.dataset.initialHome,'true');
      assert.equal(status,undefined);
    } else {
      assert.ok(!element.dataset.initialHome);
      assert.equal(status.textContent,'正在打开页面…');
    }
    timer();
    assert.equal(refreshed,0);
    assert.equal(warning.className,'startup-notice');
    assert.equal(warning.items[1].textContent,'重新加载');
    restore();
    assert.equal(cancel,1);
    assert.equal(warning,null);
  }
});

test('两条面试视频可从指定发音开始，按字节定位时保留源文件和校验标识', async () => {
  const routes = JSON.parse(await read('runtime/pages/_routes.json'));
  for (const path of ['/evidence/companion/motion.mp4', '/evidence/companion/interview.mp4']) {
    assert.ok(routes.include.includes(path));
    const file = await readFile('public' + path);
    const n = file.length;
    assert.ok(n > 0 && n < 12 * 1024 * 1024, 'Limit the size of media that can be served from a headerless stream');
    const tag = '"take-1"';
    const env = { ASSETS: { fetch(request) {
      assert.equal(new URL(request.url).pathname, path);
      assert.equal(request.headers.has('Range'), false);
      assert.equal(request.headers.has('If-Range'), false);
      // Mirrors an origin that always returns a full, non-seekable video.
      return new Response(request.method === 'HEAD' ? null : file, {
        headers: { 'Content-Length': String(n), 'Content-Type': 'video/mp4', ETag: tag },
      });
    } } };
    const head = await pages.fetch(req(path, { method: 'HEAD' }), env);
    assert.equal(head.headers.get('accept-ranges'), 'bytes');
    assert.equal(head.headers.get('content-length'), String(n));
    assert.equal(head.body, null);
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1], ['bytes=2000-2027', 2000, 2027], ['bytes=-64', n - 64, n - 1],
      [`bytes=${n - 111}-`, n - 111, n - 1], [`bytes=${n - 2}-${n + 32}`, n - 2, n - 1],
      ['bytes=0-', 0, n - 1],
    ]) {
      const answer = await pages.fetch(req(path, { headers: { range, 'if-range': tag } }), env);
      assert.equal(answer.status, 206);
      assert.equal(answer.headers.get('content-range'), `bytes ${start}-${end}/${n}`);
      assert.equal(answer.headers.get('content-length'), String(end - start + 1));
      assert.equal(answer.headers.get('etag'), tag);
      assert.equal(answer.headers.get('content-type'), 'video/mp4');
      assert.ok(Buffer.from(await answer.arrayBuffer()).equals(file.subarray(start, end + 1)));
    }
    for (const range of ['bytes=-0', `bytes=${n}-`, 'bytes=99-37']) {
      const invalid = await pages.fetch(req(path, { headers: { range } }), env);
      assert.equal(invalid.status, 416);
      assert.equal(invalid.headers.get('content-range'), `bytes */${n}`);
    }
    for (const headers of [{}, {range:'bytes=1-2', 'if-range':'"other"'}, {range:'bytes=1-2,4-6'}]) {
      const full = await pages.fetch(req(path, { headers }), env);
      assert.equal(full.status, 200);
      assert.ok(Buffer.from(await full.arrayBuffer()).equals(file));
    }
    const streamed = { ASSETS: { fetch() {
      return new Response(new Blob([file]).stream(), { headers: { 'content-type': 'video/mp4' } });
    } } };
    const fragment = await pages.fetch(req(path, { headers: { range: 'bytes=601-925' } }), streamed);
    assert.equal(fragment.status, 206);
    assert.equal(fragment.headers.get('content-range'), 'bytes 601-925/' + n);
    assert.ok(Buffer.from(await fragment.arrayBuffer()).equals(file.subarray(601, 926)));
    assert.equal((await pages.fetch(req(path, { method: 'POST' }), {})).status, 405);
    assert.equal((await pages.fetch(req(path + '.x'), {})).status, 404);
  }
});
