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
function quota(remaining = 3, code = null, resetAt = Date.now() + 3600000) {
  return Response.json({ remaining, code, resetAt });
}
async function page(t, request, prefix = '#', playSample, queryQuota = () => quota()) {
  const calls = t.mock.fn(request);
  const quotas = t.mock.fn(queryQuota);
  t.mock.method(globalThis, 'fetch', (url, options) =>
    url === origin + '/api/podcast/quota' ? quotas(url, options) : calls(url, options));
  const samples = [], saved = [];
  const doc = Object.assign(new EventTarget(), { activeElement: null });
  const node = (data = {}) => Object.assign(new EventTarget(), {
    dataset: {}, classList: { toggle() {} }, style: { setProperty() {} },
    setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; }, getAttribute(k) { return this[k]; },
    ownerDocument: doc, focus() { doc.activeElement = this; }, scrollIntoView(options) { this.scroll = options; },
    select() {}, replaceChildren() {}, load() {}, pause() { this.paused = true; },
    async play() { this.paused = false; this.dispatchEvent(new Event('play')); },
  }, data);
  provide(t, 'Audio', class {
    constructor(src) {
      const audio = node({ src });
      if (playSample) audio.play = playSample;
      samples.push(audio);
      return audio;
    }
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
  await drain();
  assert.deepEqual([...host.innerHTML.matchAll(/data-mode="([^"]+)"/g)].map(m => m[1]), ['daily', 'topic']);
  assert.ok(host.innerHTML.includes('href="' + prefix + 'topic"'));
  assert.ok(host.innerHTML.includes('href="' + prefix + 'daily"'));
  assert.equal(get('[data-mode="topic"]')['aria-current'], 'page');
  assert.equal(calls.mock.callCount(), 0);
  return { player, calls, quotas, saved, get, result, input, previews, samples, suggestion, lines, doc,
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

test('点示例不会抢焦点，输入不合法时把提示和输入框带回视野，且不发请求', async t => {
  const p = await page(t, () => assert.fail());
  const editor = p.get('[data-player-body]').innerHTML;
  assert.ok(editor.indexOf('id="topic-usage"') < editor.indexOf('data-topic-submit'));
  assert.ok(editor.indexOf('data-topic-error') < editor.indexOf('data-topic-submit'));
  assert.match(editor, /试听不占次数/);
  assert.match(editor, /切换到晨报会中断/);
  p.suggestion.focus();
  p.suggestion.onclick({ detail: 1 });
  assert.equal(p.doc.activeElement, p.suggestion);
  assert.equal(p.input.value, p.suggestion.textContent);
  p.input.value = '雨';
  await p.submit();
  assert.equal(p.doc.activeElement, p.input);
  assert.match(p.get('#topic-problem').textContent, /至少 2 个字/);
  assert.equal(p.get('#topic-problem').scroll.block, 'nearest');
  p.suggestion.onclick({ detail: 0 });
  assert.equal(p.input['aria-invalid'], 'false');
  assert.equal(p.calls.mock.callCount(), 0);
});

test('慢速试听允许停掉或换声音，旧音频的迟到事件不会切断新试听', async t => {
  const first = Promise.withResolvers();
  const p = await page(t, () => assert.fail(), '#', function () {
    return this.src.endsWith('casual.mp3') ? first.promise : Promise.resolve();
  });
  const [casual, calm] = p.previews;
  const pending = casual.onclick();
  assert.equal(casual.textContent, '加载中');
  assert.equal(casual['aria-busy'], 'true');
  const lateEnd = p.samples[0].onended;
  await casual.onclick();
  assert.equal(casual['aria-pressed'], 'false');
  assert.ok(p.samples[0].paused);
  await calm.onclick();
  assert.equal(calm.textContent, '停止');
  lateEnd();
  first.reject(new Error('late'));
  await pending;
  assert.equal(p.get('[data-preview-error]').textContent, '');
  assert.equal(calm['aria-pressed'], 'true');
  p.samples[1].onwaiting();
  assert.equal(calm['aria-busy'], 'true');
  p.samples[1].onplaying();
  assert.equal(calm['aria-busy'], 'false');
  p.samples[1].onended();
  assert.equal(calm['aria-pressed'], 'false');
  assert.equal(p.calls.mock.callCount(), 0);
});

test('生成时展示真实阶段，失败后重试与提示一起可见，原主题和声音继续可用', async t => {
  let controller;
  const response = stream(new ReadableStream({ start(reader) { controller = reader; } }));
  const p = await page(t, () => response);
  p.input.value = '夜里为什么会做梦？';
  await p.previews[1].onclick();
  const request = p.submit();
  const operation = p.get('.topic-operation');
  const cancel = p.get('[data-topic-cancel]');
  assert.equal(p.doc.activeElement, cancel);
  assert.equal(operation.scroll.block, 'nearest');
  assert.equal(p.get('[data-topic-submit]').hidden, true);
  assert.equal(p.get('.topic-progress').hidden, false);
  const send = event => controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n'));
  for (const [stage, text] of [['writing', '写播客稿'], ['voicing', '配音']]) {
    send({ type: 'stage', stage });
    await drain();
    assert.ok(p.get('[data-topic-status]').textContent.includes(text));
  }
  assert.equal(p.get('[data-wait-daily]').hidden, true);
  assert.equal(p.quotas.mock.callCount(), 2);
  operation.scroll = null;
  send({ type: 'error', code: 'audio_failed' });
  await request;
  assert.match(p.get('[data-topic-error]').textContent, /音频不完整/);
  assert.equal(p.doc.activeElement, p.get('[data-topic-submit]'));
  assert.equal(p.get('[data-topic-submit] span').textContent, '重新生成');
  assert.equal(operation.scroll.block, 'nearest');
  assert.equal(p.get('.topic-progress').hidden, true);
  assert.equal(p.input.disabled, false);
  assert.equal(p.input.value, '夜里为什么会做梦？');
  assert.equal(p.calls.mock.callCount(), 1);
  p.calls.mock.mockImplementation(() => episode());
  await p.submit();
  assert.equal(p.calls.mock.calls[0].arguments[1].body, p.calls.mock.calls[1].arguments[1].body);
  assert.equal(p.get('[data-topic-error]').textContent, '');
  assert.ok(p.result.html.includes('沉静对谈'));
  assert.equal(p.get('[data-topic-result] .current-track').scroll.block, 'nearest');
});

test('次数用完提示重置时间，阅读次数说明时不夺回焦点', async t => {
  const p = await page(t, () => Response.json({ code: 'daily_limit' }, { status: 429 }));
  p.input.value = '雨后散步';
  const request = p.submit();
  const summary = p.get('.topic-quota summary');
  summary.focus();
  await request;
  assert.equal(p.doc.activeElement, summary);
  assert.match(p.get('[data-topic-error]').textContent, /北京时间.*0 点/);
  assert.equal(p.get('[data-topic-submit] span').textContent, '今日次数已用完');
  assert.equal(p.get('[data-topic-submit]').disabled, true);
  assert.equal(p.get('[data-topic-alternatives]').hidden, false);
  assert.equal(p.quotas.mock.callCount(), 2);
  assert.equal(p.calls.mock.callCount(), 1);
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
  assert.match(p.get('[data-topic-notice]').textContent, /已停止等待.*已保留/);
  const next = p.submit();
  assert.equal(p.get('[data-topic-notice]').textContent, '');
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
  rate.dispatchEvent(new Event('click'));
  rate.dispatchEvent(new Event('click'));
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
  assert.equal(p.get('[data-wait-daily]').hidden, false);
  assert.match(p.get('[data-player-body]').innerHTML, /href="#daily" data-wait-daily/);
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

test('进入主题先查共享余量，提交成功后按服务端余量刷新，换主题及重进仍可查', async t => {
  let remaining = 3;
  const p = await page(t, () => episode(), '#/apps/ai-sources/', undefined, () => quota(remaining));
  const usage = p.get('#topic-usage');
  const html = p.get('[data-player-body]').innerHTML;
  assert.ok(html.indexOf('id="topic-usage"') < html.indexOf('data-topic-input'));
  assert.match(html, /href="#\/apps\/ai-sources\/daily"/);
  assert.match(usage.textContent, /今天还可以生成 3 次/);
  assert.equal(p.quotas.mock.callCount(), 1);
  const [url, options] = p.quotas.mock.calls[0].arguments;
  assert.equal(url, origin + '/api/podcast/quota');
  assert.equal(options.method, 'GET');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.body, undefined);
  p.input.value = '今晚能看到流星吗？';
  remaining = 1;
  await p.submit();
  await drain();
  p.get('[data-topic-edit]').onclick();
  assert.equal(p.quotas.mock.callCount(), 2);
  assert.match(usage.textContent, /生成 1 次/);
  await p.player.select('topic');
  assert.equal(p.quotas.mock.callCount(), 3);
});

for (const [code, text] of [['daily_limit', /全站.*20 次/], ['rate_limit', /当前网络.*5 次/], [null, /今日次数/]]) {
  test('进入时余量为零仍能试听和切换晨报，到期恢复生成 ' + code, async t => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
    const p = await page(t, () => assert.fail(), '#', undefined, () =>
      Date.now() < 6000 ? quota(0, code, 6000) : quota(5));
    const usage = p.get('#topic-usage');
    const button = p.get('[data-topic-submit]');
    assert.match(usage.textContent, text);
    assert.match(usage.textContent, /已用完.*北京时间 0 点重置/);
    assert.equal(button.disabled, true);
    p.suggestion.onclick();
    await p.submit();
    assert.equal(p.calls.mock.callCount(), 0);
    assert.equal(p.get('[data-topic-alternatives]').hidden, false);
    assert.match(p.get('[data-player-body]').innerHTML, /href="#daily"/);
    await p.previews[1].onclick();
    assert.equal(p.samples[0].paused, false);
    t.mock.timers.tick(4999);
    assert.equal(button.disabled, true);
    t.mock.timers.tick(1);
    await drain();
    assert.equal(p.quotas.mock.callCount(), 2);
    assert.match(usage.textContent, /生成 5 次/);
    assert.equal(button.disabled, false);
    assert.equal(p.get('[data-topic-alternatives]').hidden, true);
    assert.equal(p.samples[0].paused, false);
    assert.equal(p.input.value, '周末野餐');
  });
}

test('余量请求超时、无效或过期不伪造数字，仍能生成，旧响应不能覆盖新页面', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  const late = Promise.withResolvers();
  const p = await page(t, () => episode(), '#', undefined, () => late.promise);
  assert.match(p.get('#topic-usage').textContent, /正在查询/);
  t.mock.timers.tick(2500);
  assert.ok(p.quotas.mock.calls[0].arguments[1].signal.aborted);
  assert.match(p.get('#topic-usage').textContent, /仍可尝试生成/);
  for (const response of [quota(-1), quota(6), quota(2.5), quota('1'), quota(1, 'daily_limit'),
    quota(0, 'unknown'), quota(5, null, 3000), new Response('<html>'), new Response('', { status: 503 })]) {
    p.quotas.mock.mockImplementation(() => response);
    await p.player.select('topic');
    await drain();
    assert.match(p.get('#topic-usage').textContent, /仍可尝试生成/);
    assert.equal(p.get('[data-topic-submit]').disabled, false);
  }
  late.resolve(quota(0, 'daily_limit'));
  await drain();
  assert.match(p.get('#topic-usage').textContent, /仍可尝试生成/);
  p.input.value = '飞鸟';
  await p.submit();
  assert.equal(p.calls.mock.callCount(), 1);
  assert.match(p.result.html, /下载 MP3/);
});

test('取消也重新查余量，离开主题会中止查询和到期刷新', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  const post = Promise.withResolvers();
  const late = Promise.withResolvers();
  const p = await page(t, () => post.promise);
  p.input.value = '海浪';
  p.quotas.mock.mockImplementation(() => late.promise);
  const pending = p.submit();
  p.get('[data-topic-cancel]').onclick();
  assert.equal(p.quotas.mock.callCount(), 2);
  const signal = p.quotas.mock.calls[1].arguments[1].signal;
  p.quotas.mock.mockImplementation(() => quota(2));
  await p.player.select('topic');
  assert.ok(signal.aborted);
  post.resolve(episode());
  late.resolve(quota(0, 'daily_limit'));
  await pending;
  await drain();
  assert.match(p.get('#topic-usage').textContent, /生成 2 次/);
  p.player.destroy();
  t.mock.timers.tick(7200000);
  p.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(p.quotas.mock.callCount(), 3);
});

test('并发被拒保留试听和晨报入口，额度被抢占后即使查询失败也按提交错误禁用', async t => {
  const p = await page(t, () => waiting('capacity_busy', 0));
  p.input.value = '海浪';
  await p.submit();
  await drain();
  assert.match(p.get('[data-topic-error]').textContent, /同时制作/);
  assert.equal(p.get('[data-topic-alternatives]').hidden, false);
  assert.equal(p.get('[data-topic-submit]').disabled, false);
  assert.equal(p.quotas.mock.callCount(), 2);
  p.quotas.mock.mockImplementation(() => { throw Error('network'); });
  p.calls.mock.mockImplementation(() => waiting('rate_limit'));
  await p.submit();
  await drain();
  assert.match(p.get('#topic-usage').textContent, /当前网络.*5 次/);
  assert.match(p.get('[data-topic-error]').textContent, /北京时间/);
  assert.equal(p.get('[data-topic-submit]').disabled, true);
  assert.equal(p.get('[data-topic-alternatives]').hidden, false);
  assert.equal(p.doc.activeElement, p.get('[data-topic-alternatives] a'));
  await p.previews[0].onclick();
  assert.equal(p.samples[0].paused, false);
});

test('切换网络后无需等到午夜，已满时可手动刷新，回到页面重新查询', async t => {
  let remaining = 0;
  const resetAt = Date.now() + 3600000;
  const p = await page(t, () => assert.fail(), '#', undefined, () =>
    quota(remaining, remaining ? null : 'rate_limit', resetAt));
  const refresh = p.get('[data-refresh-quota]');
  const submit = p.get('[data-topic-submit]');
  assert.equal(refresh.hidden, false);
  assert.equal(refresh.disabled, false);
  remaining = 4;
  await refresh.onclick();
  assert.equal(submit.disabled, false);
  assert.match(p.get('#topic-usage').textContent, /生成 4 次/);
  p.input.value = '换了网络的草稿';
  await p.previews[0].onclick();
  p.doc.hidden = true;
  p.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(p.quotas.mock.callCount(), 2);
  p.doc.hidden = false;
  remaining = 0;
  p.doc.dispatchEvent(new Event('visibilitychange'));
  await drain();
  assert.equal(submit.disabled, true);
  remaining = 3;
  p.doc.dispatchEvent(new Event('visibilitychange'));
  await drain();
  assert.equal(submit.disabled, false);
  assert.match(p.get('#topic-usage').textContent, /生成 3 次/);
  assert.equal(p.input.value, '换了网络的草稿');
  assert.equal(p.samples[0].paused, false);
  assert.equal(p.calls.mock.callCount(), 0);
});
