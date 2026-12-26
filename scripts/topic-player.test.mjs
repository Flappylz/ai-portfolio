import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { PodcastError, requestPodcast, topicProblem } from '../src/sources/topic-api.js';
import { playerView } from '../src/sources/view.js';

const hooks = registerHooks({
  load(url, context, next) {
    if (url.endsWith('/sources/player.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  },
});
const { mountPlayer } = await import('../src/sources/player.js');
hooks.deregister();

const origin = 'https://example.org';
const ready = {
  type: 'ready', title: '夏天 <风> & 雨', duration: 20,
  lines: [
    { speaker: '林岚', text: '下雨了。', start_seconds: 0, end_seconds: 9.7 },
    { speaker: '周行', text: '<script>打开一把伞</script>', start_seconds: 10, end_seconds: 20 },
  ],
  audio_base64: btoa('ID3' + '\0'.repeat(1024)),
};
const stream = data => new Response(data, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
const episode = (patch = {}) => stream(JSON.stringify({ ...ready, ...patch }));

test('主题按 Unicode 码点计数，排除网址和敏感信息，普通话题不受限', async t => {
  const call = t.mock.method(globalThis, 'fetch', () => assert.fail('无效输入不能发给服务'));
  assert.equal(topicProblem('  𠮷野家  '), '');
  assert.equal(topicProblem('新' + '🌿'.repeat(119)), '');
  assert.equal(topicProblem('为什么 1.0 到 2.0 的升级这么难？'), '');
  for (const topic of ['　夏 ', '🌿'.repeat(120) + '天', '　', '@!', '邮寄到 a@b.test', 'https://例子.中国',
    'ＨＴＴＰＳ：／／例子', 'www.example.cn', '产品 example.ai', '个人电话 13800000000']) {
    assert.ok(topicProblem(topic));
    await assert.rejects(requestPodcast(origin, topic, 'casual', new AbortController().signal), { code: 'invalid_topic' });
  }
  await assert.rejects(requestPodcast(origin, '夏天', 'custom', new AbortController().signal), { code: 'invalid_topic' });
  assert.equal(call.mock.callCount(), 0);
});

test('跨 UTF-8 字节读 NDJSON，处理连续事件、空行、CRLF 及没有尾换行的 MP3', async t => {
  const text = '\r\n{"type":"stage","stage":"writing"}\r\n{"type":"stage","stage":"voicing"}\n' + JSON.stringify(ready);
  const bytes = new TextEncoder().encode(text);
  const call = t.mock.method(globalThis, 'fetch', async () => stream(new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 88));
      for (const byte of bytes.slice(88)) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  })));
  const stages = [];
  const data = await requestPodcast(origin, '  夏天的雨 ', 'calm', new AbortController().signal, stage => stages.push(stage));
  const [url, options] = call.mock.calls[0].arguments;
  assert.equal(url, origin + '/api/podcast');
  assert.equal(options.method, 'POST');
  assert.equal(options.credentials, 'omit');
  assert.deepEqual(JSON.parse(options.body), { topic: '夏天的雨', voice: 'calm' });
  assert.deepEqual(stages, ['writing', 'voicing']);
  assert.equal(data.title, ready.title);
  assert.deepEqual(data.lines, ready.lines);
  assert.equal(data.audio.type, 'audio/mpeg');
  assert.equal(Buffer.from(await data.audio.arrayBuffer()).toString('base64'), ready.audio_base64);
});

test('流中错误、HTTP 错误、代理页面和损坏音频一律使用本地提示', async t => {
  let response;
  t.mock.method(globalThis, 'fetch', () => response);
  const message = '不可信提示';
  const cases = [
    [Response.json({ code: 'rate_limit', message }, { status: 429 }), 'rate_limit'],
    [Response.json({ code: '__proto__', message }, { status: 400 }), 'unavailable'],
    [stream('{"type":"stage","stage":"writing"}\n{"type":"error","code":"script_failed","message":"不可信提示"}'), 'script_failed'],
    [new Response('<html>不可信提示</html>'), 'unavailable'],
    [stream('{"type":"stage","stage":"voicing"}\n'), 'audio_failed'],
    [stream('{"type":"ready"'), 'unavailable'],
    [episode({ lines: [] }), 'audio_failed'],
    [episode({ lines: ready.lines.toReversed() }), 'audio_failed'],
    [episode({ audio_base64: btoa('not audio') }), 'audio_failed'],
    [episode({ audio_base64: btoa('ID3') }), 'audio_failed'],
    [episode({ audio_base64: '++??' }), 'audio_failed'],
    [episode({ duration: 0 }), 'audio_failed'],
  ];
  for (const [item, code] of cases) {
    response = item;
    await assert.rejects(requestPodcast(origin, '夏天', 'calm', new AbortController().signal, () => {}), error =>
      error instanceof PodcastError && error.code === code && !error.message.includes(message));
  }
});

test('合成时断流超时会取消读取，用户主动取消保留原始取消语义', async t => {
  let cancelled = 0;
  let deadline;
  t.mock.method(AbortSignal, 'timeout', () => deadline.signal);
  t.mock.method(globalThis, 'fetch', async () => stream(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode('{"type":"stage","stage":"voicing"}\n')); },
    cancel() { cancelled++; },
  })));
  for (const timeout of [true, false]) {
    deadline = new AbortController();
    const request = new AbortController();
    const stage = Promise.withResolvers();
    const pending = requestPodcast(origin, '天气', 'casual', request.signal, stage.resolve);
    assert.equal(await stage.promise, 'voicing');
    (timeout ? deadline : request).abort();
    await assert.rejects(pending, timeout ? { code: 'timeout' } : { name: 'AbortError' });
  }
  assert.equal(cancelled, 2);
});

test('网络与全站限额分别说明可用次数和北京时间重置时间', () => {
  assert.match(new PodcastError('rate_limit').message, /网络.*5 次.*北京时间.*0 点/);
  assert.match(new PodcastError('daily_limit').message, /全站.*20 次.*北京时间.*0 点/);
});

function provide(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
}

// Exercise both routers and the actual transport with local controls, never a live API.
async function page(t, request, prefix = '#') {
  const calls = t.mock.method(globalThis, 'fetch', request);
  const samples = [], saved = [];
  const node = (data = {}) => Object.assign(new EventTarget(), {
    dataset: {}, classList: { toggle() {} }, style: { setProperty() {} },
    setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; }, getAttribute(k) { return this[k]; },
    focus() {}, select() {}, replaceChildren() {}, load() {}, pause() { this.paused = true; },
    async play() { this.paused = false; this.dispatchEvent(new Event('play')); },
  }, data);
  provide(t, 'Audio', class {
    constructor(src) { const audio = node({ src }); samples.push(audio); return audio; }
  });
  provide(t, 'location', { hash: prefix + 'topic' });
  provide(t, 'window', { scrollTo() {} });
  provide(t, 'localStorage', { getItem() {}, setItem() {} });
  provide(t, 'sessionStorage', { getItem() {}, setItem(key) { saved.push(key); } });
  const nodes = new Map();
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, node());
    return nodes.get(selector);
  };
  const form = get('[data-topic-form]');
  const result = get('[data-topic-result]');
  const input = get('[data-topic-input]');
  const previews = ['casual', 'calm'].map(preview => node({ dataset: { preview } }));
  const suggestion = node({ textContent: '周末野餐' });
  form.querySelectorAll = selector => ({
    '[data-preview]': previews, '[data-suggestion]': [suggestion],
    'textarea, input, button:not([data-topic-cancel])': [input, ...previews],
  })[selector] || [];
  const lines = ready.lines.map((_, line) => node({ dataset: { line } }));
  result.querySelectorAll = selector => selector === '[data-line]' ? lines : [];
  result.querySelector = key => ['[data-script-retry]', '[data-skip="-1"]', '[data-skip="1"]', '[data-index-toggle]'].includes(key) ? null : get(key);
  Object.defineProperty(result, 'innerHTML', {
    set(html) {
      this.html = html;
      const src = html.match(/<audio[^>]+src="([^"]+)"/)[1];
      const audio = node({ src, parentElement: { dataset: { duration: '20' } }, readyState: 4, paused: true });
      nodes.set('audio', audio);
      nodes.set('[data-ai-sources-audio]', audio);
    },
  });
  const body = get('[data-player-body]');
  body.querySelector = get;
  const host = { querySelector: get };
  const player = mountPlayer(host, { prefix, origin });
  t.after(() => player.destroy());
  await player.select('topic');
  assert.deepEqual([...host.innerHTML.matchAll(/data-mode="([^"]+)"/g)].map(m => m[1]), ['daily', 'topic']);
  assert.ok(host.innerHTML.includes('href="' + prefix + 'topic"'));
  assert.ok(host.innerHTML.includes('href="' + prefix + 'daily"'));
  assert.equal(get('[data-mode="topic"]')['aria-current'], 'page');
  assert.equal(calls.mock.callCount(), 0);
  return { player, calls, saved, get, result, input, previews, samples, suggestion, lines,
    submit: () => form.onsubmit({ preventDefault() {} }) };
}

test('双入口不依赖晨报目录。建议可编辑，声线试听互斥，切走即停止', async t => {
  const p = await page(t, () => assert.fail(), '#/apps/ai-sources/');
  const editor = p.get('[data-player-body]').innerHTML;
  assert.match(editor,/同一网络.*5 次.*全站.*20 次.*北京时间 0 点/);
  assert.match(editor,/试听和排队不占次数.*取消或失败也算 1 次.*自动重试不另计/);
  p.suggestion.onclick();
  assert.equal(p.input.value, '周末野餐');
  p.input.value = '周末野餐，带什么好？';
  p.input.oninput();
  await p.previews[0].onclick();
  assert.equal(p.samples[0].src, origin + '/assets/podcast/casual.mp3');
  assert.equal(p.previews[0]['aria-pressed'], 'true');
  await p.previews[1].onclick();
  assert.ok(p.samples[0].paused);
  assert.equal(p.samples[1].src, origin + '/assets/podcast/calm.mp3');
  assert.equal(p.previews[0]['aria-pressed'], 'false');
  assert.equal(p.previews[1]['aria-pressed'], 'true');
  p.samples[1].onerror();
  assert.equal(p.previews[1]['aria-pressed'], 'false');
  assert.ok(p.get('[data-preview-error]').textContent);
  await p.previews[0].onclick();
  await p.player.select('topic');
  assert.ok(p.samples[2].paused);
  assert.equal(p.input.value, '周末野餐，带什么好？');
  assert.equal(p.calls.mock.callCount(), 0);
});

test('重复提交只发一次，取消后允许重试，迟到的成功结果和退场后的失败都不会改写界面', async t => {
  const pending = [];
  const p = await page(t, (url, options) => new Promise(resolve => pending.push({ options, resolve })));
  p.input.value = '夜雨';
  const old = p.submit();
  await p.submit();
  assert.ok(p.input.disabled);
  assert.equal(p.calls.mock.callCount(), 1);
  p.get('[data-topic-cancel]').onclick();
  assert.equal(p.input.disabled, false);
  assert.ok(pending[0].options.signal.aborted);
  const next = p.submit();
  pending[0].resolve(episode());
  await old;
  assert.equal(p.result.html, undefined);
  assert.ok(p.input.disabled);
  p.player.destroy();
  assert.ok(pending[1].options.signal.aborted);
  pending[1].resolve(Response.json({ code: 'timeout' }, { status: 500 }));
  await next;
  assert.equal(p.get('[data-topic-error]').textContent, '');
});

test('生成后用同一音频播放和下载，跟随、倍速、重试、跨页签恢复和清理均可用', async t => {
  let response = episode();
  const p = await page(t, () => response);
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  p.input.value = '夏天';
  await p.previews[1].onclick();
  await p.submit();
  assert.ok(p.samples[0].paused);
  assert.equal(JSON.parse(p.calls.mock.calls[0].arguments[1].body).voice, 'calm');
  const url = p.get('audio').src;
  assert.match(url, /^blob:/);
  assert.ok(p.result.html.includes('data-topic-download href="' + url + '"'));
  assert.match(p.result.html, /沉静对谈/);
  assert.match(p.result.html, /刷新页面或退出应用后.*不会保留.*下载/);
  assert.doesNotMatch(p.result.html, /<script>|<风>/);
  p.get('[data-episode-toggle]').dispatchEvent(new Event('click'));
  assert.equal(p.get('audio').paused, false);
  const rate = p.get('[data-rate]');
  rate.value = '1.5';
  rate.dispatchEvent(new Event('change'));
  assert.equal(p.get('audio').playbackRate, 1.5);
  const captions = p.get('#caption-lines');
  captions.closest = () => p.lines[1];
  captions.dispatchEvent(new Event('click'));
  assert.equal(p.get('audio').currentTime, 10);
  assert.equal(p.lines[1]['aria-current'], 'true');
  p.get('[data-topic-edit]').onclick();
  assert.equal(p.get('audio').paused, true);
  response = Response.json({ code: 'busy' }, { status: 503 });
  await p.submit();
  assert.match(p.get('[data-topic-error]').textContent, /重试/);
  p.get('[data-topic-back]').onclick();
  assert.equal(p.get('audio').src, url);
  assert.equal(revoke.mock.callCount(), 0);
  p.get('[data-topic-edit]').onclick();
  response = episode({ title: '另一期' });
  await p.submit();
  assert.equal(revoke.mock.calls[0].arguments[0], url);
  const seek = p.get('[data-seek]');
  seek.value = '7';
  seek.dispatchEvent(new Event('input'));
  await p.player.select('topic');
  assert.match(p.result.html, /另一期/);
  assert.equal(p.get('audio').currentTime, 7);
  assert.equal(revoke.mock.callCount(), 2);
  p.player.destroy();
  assert.equal(revoke.mock.callCount(), 3);
  assert.deepEqual(p.saved, []);
  await p.player.select('topic');
  assert.equal(p.input.value, '');
  assert.equal(revoke.mock.callCount(), 3);
});

test('晨报的逐句时间与章节时间可各自采用实测或估算', () => {
  const model = {
    data: { title: '示例', transcript_timing: 'measured_turns',
      chapters: [{ title: '开场', start_seconds: 0, timing_mode: 'estimated_source_segment' }] },
    duration: 20, lines: ready.lines, urls: { audio: '/podcast.mp3' } };
  const html = playerView(model);
  assert.match(html, /字幕按录音时间对齐/);
  assert.match(html, /章节起点为估算时间/);
  model.data.chapters[0].timing_mode = 'measured_turns';
  assert.doesNotMatch(playerView(model), /章节起点为估算时间/);
});

test('实测晨报直接显示逐句稿，只有原稿的往期节目按估算时间标注', () => {
  const model = { data: { title: '示例', transcript_timing: 'measured_turns', chapters: [], items: [] },
    duration: 20, lines: ready.lines, urls: { script: '/script.md', audio: '/podcast.mp3' } };
  const measured = playerView(model);
  assert.match(measured, /字幕按录音时间对齐/);
  assert.match(measured, /data-line="1" title="周行 · 从 00:10 播放"/);
  assert.doesNotMatch(measured, /data-script-retry/);
  const legacy = playerView({ ...model, lines: [] });
  assert.match(legacy, /data-script-retry/);
  assert.match(legacy, /字幕时间为估算值/);
  assert.doesNotMatch(legacy, /字幕按录音时间对齐/);
});

const drain = () => new Promise(resolve => setImmediate(resolve));
const waiting = (code = 'network_busy', retry_after = 4, status = 429) =>
  Response.json({ code, retry_after, message: 'private api message' }, { status });

test('只有明确尚未受理的同网络占用或全站排队会自动再提交，原主题和声线不变', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const responses = [waiting(), waiting('capacity_busy', 6), stream(
    ['writing', 'reviewing', 'rewriting', 'voicing', 'voice_wait', 'voicing']
      .map(stage => JSON.stringify({ type: 'stage', stage })).concat(JSON.stringify(ready)).join('\n'))];
  const requests = [];
  t.mock.method(globalThis,'fetch', async (url, options) => {
    requests.push(options.body);
    return responses.shift();
  });
  const steps = [];
  const result = requestPodcast(origin, '人为什么做梦？', 'calm', new AbortController().signal, v => steps.push(v));
  await drain();
  assert.deepEqual(steps, ['network_busy']);
  t.mock.timers.tick(3999);
  await drain();
  assert.equal(requests.length,1);
  t.mock.timers.tick(1);
  await drain();
  assert.deepEqual(steps,['network_busy','capacity_busy']);
  t.mock.timers.tick(6000);
  assert.equal((await result).title, ready.title);
  assert.deepEqual(steps,['network_busy','capacity_busy','writing','reviewing','rewriting','voicing','voice_wait','voicing']);
  assert.equal(requests.length, 3);
  assert.equal(new Set(requests).size, 1);
  assert.deepEqual(JSON.parse(requests[0]),{ topic:'人为什么做梦?', voice:'calm' });
});

test('等待时可取消并保留输入，连点和切走不会留下后台重试', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = await page(t, async () => waiting());
  p.input.value = '雨后为什么会有泥土味？';
  const pending = p.submit();
  await drain();
  await p.submit();
  assert.equal(p.calls.mock.callCount(),1);
  assert.match(p.get('[data-topic-status]').textContent,/同一网络.*自动提交/);
  assert.equal(p.get('[data-topic-cancel]').textContent,'取消等待');
  p.get('[data-topic-cancel]').onclick();
  await pending;
  t.mock.timers.tick(60000);
  assert.equal(p.input.value, '雨后为什么会有泥土味？');
  assert.equal(p.input.disabled,false);
  assert.equal(p.calls.mock.callCount(),1);
  const retry=p.submit();
  await drain();
  p.player.destroy();
  t.mock.timers.tick(60000);
  await retry;
  assert.equal(p.calls.mock.callCount(),2);
});

test('等候有限时，拒绝无效间隔，断流、配音失败及用完额度均不重发', async t => {
  t.mock.timers.enable({ apis: ['Date','setTimeout'], now: 1_000_000 });
  let next = () => waiting();
  const call = t.mock.method(globalThis,'fetch',async () => next());
  const submit = () => requestPodcast(origin, '夏天', 'calm', new AbortController().signal);
  const expired=assert.rejects(submit(),{code:'network_busy'});
  await drain();
  t.mock.timers.tick(186000);
  await drain();
  await expired;
  assert.equal(call.mock.callCount(),2);
  for (const [make,code] of [
    [() => waiting('daily_limit'),'daily_limit'],
    [() => waiting('rate_limit'),'rate_limit'],
    [() => waiting('network_busy',0),'network_busy'],
    [() => waiting('capacity_busy',900),'capacity_busy'],
    [() => waiting('network_busy',4,503),'network_busy'],
    [() => { throw Error('private api message'); },'unavailable'],
    [() => stream('{"type":"stage","stage":"writing"}\n{"type":"error","code":"network_busy","retry_after":4}'),'network_busy'],
    [() => stream('{"type":"error","code":"voice_busy"}'),'voice_busy'],
    [() => stream('{"type":"error","code":"voice_unavailable"}'),'voice_unavailable'],
  ]) {
    const before = call.mock.callCount();
    next=make;
    await assert.rejects(submit(), err => err.code === code && !err.message.includes('private'));
    assert.equal(call.mock.callCount(),before+1);
  }
});
