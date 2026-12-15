import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { attachTransport, clock } from '../src/sources/transport.js';
import { followCaptions } from '../src/sources/follow.js';

// Run the actual player mount and navigation code without a stylesheet loader.
const hooks = registerHooks({
  load(url, context, next) {
    if (url.endsWith('/sources/player.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  },
});
const { mountPlayer } = await import('../src/sources/player.js');
hooks.deregister();

const src = 'https://example.org/digest/2026-12-15/podcast.mp3';
const key = 'playhead:' + src;

function provide(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

function storage(t, values = {}) {
  const entries = new Map(Object.entries(values));
  for (const name of ['localStorage', 'sessionStorage']) provide(t, name, {
    getItem: k => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, String(v)),
  });
  return entries;
}

function control(props = {}) {
  return Object.assign(new EventTarget(), {
    classList: { toggle() {} },
    style: { setProperty(key, value) { this[key] = value; } },
    setAttribute(k, value) { this[k] = value; },
    getAttribute(k) { return this[k]; },
    removeAttribute(k) { delete this[k]; },
    emit(type) { this.dispatchEvent(new Event(type)); },
  }, props);
}

function fixture({ readyState = 4, duration = 300, cover = false, bind = true } = {}) {
  const audio = control({
    src, duration, readyState, currentTime: 0, paused: true, ended: false, isConnected: true,
    'aria-label': '晨报', parentElement: { dataset: { duration: '300' } },
    async play() { this.paused = false; this.ended = false; this.emit('play'); this.emit('timeupdate'); },
    pause() { this.paused = true; this.emit('pause'); },
    load() { this.readyState = 0; this.currentTime = 0; this.error = null; this.paused = true; },
  });
  const button = control(), time = control(), total = control(), feedback = control(), slider = control(), speed = control({ value: '1' });
  const back = control({ dataset: { jump: '-15' } }), ahead = control({ dataset: { jump: '15' } });
  const nodes = {
    '[data-ai-sources-audio]': audio, '[data-episode-toggle]': button, '.episode-feedback': feedback,
    '[data-audio-time]': time, '[data-audio-duration]': cover ? null : total,
    '[data-seek]': cover ? null : slider, '[data-rate]': cover ? null : speed,
    '[data-jump="-15"]': cover ? null : back, '[data-jump="15"]': cover ? null : ahead,
  };
  const root = { querySelector: selector => nodes[selector], querySelectorAll: () => [] };
  const updates = [], ends = [];
  const player = bind ? attachTransport(root, value => updates.push(value), () => ends.push(true)) : null;
  return { audio, button, time, total, feedback, slider, speed, player, updates, ends, back, ahead, nodes };
}

test('前后 15 秒在节目首尾停住，暂停或播放状态不变，并同步字幕与进度条', async t => {
  const saved = storage(t);
  const { player, audio, slider, back, ahead, updates } = fixture();
  assert(back.disabled);
  ahead.emit('click');
  assert.equal(audio.currentTime, 15);
  assert.equal(updates.at(-1), 15);
  assert.equal(slider.style['--played'], '5%');
  assert.equal(audio.paused, true);
  player.seek(7.2);
  back.emit('click');
  assert.equal(audio.currentTime, 0);
  assert(back.disabled);
  await player.play(292);
  ahead.emit('click');
  assert.equal(audio.currentTime, 300);
  assert(ahead.disabled);
  assert.equal(audio.paused, false);
  audio.currentTime = 188;
  back.emit('click');
  assert.equal(updates.at(-1), 173);
  assert.equal(saved.get(key), '173');
  assert.equal(ahead.disabled, false);
});

test('媒体等待时提示加载，继续播放或暂停后恢复操作状态', async t => {
  storage(t);
  const { audio, button, player } = fixture();
  await player.play();
  audio.emit('waiting');
  assert.equal(button['aria-busy'], 'true');
  audio.emit('playing');
  assert.equal(button['aria-busy'], 'false');
  audio.emit('waiting');
  player.pause();
  assert.equal(button['aria-busy'], 'false');
});

test('暂停时拖动立即保存，返回已缓存的节目时声音、字幕和滑块从同一秒开始', async t => {
  const saved = storage(t);
  const first = fixture();
  first.slider.value = '205.1';
  first.slider.emit('input');
  assert.equal(saved.get(key), '205.1');
  first.player.destroy();
  const { audio, player, updates, time, total, slider } = fixture();
  await player.play();
  assert.equal(audio.currentTime, 205.1);
  assert.equal(updates.at(-1), 205.1);
  assert.equal(+slider.value, 205.1);
  assert.equal(time.textContent, '03:25');
  assert.equal(total.textContent, '05:00');
  assert.equal(slider['aria-valuetext'], '03:25，共 05:00');
  audio.currentTime = 207.3;
  player.pause();
  assert.equal(saved.get(key), '207.3');
});

test('预加载关闭时能保留待跳转位置，元数据就绪后再应用最近一次选择', async t => {
  const saved = storage(t, { [key]: '18', 'podcast-rate': '1.5' });
  const { audio, player, speed, updates } = fixture({ readyState: 0 });
  assert.equal(speed.value, '1.5');
  await player.play(62);
  // Some media engines discard seeks until loadedmetadata.
  audio.currentTime = 0;
  audio.readyState = 1;
  audio.emit('timeupdate');
  assert.equal(updates.at(-1), 62);
  audio.emit('loadedmetadata');
  assert.equal(audio.currentTime, 62);
  assert.equal(audio.playbackRate, 1.5);
  speed.value = '2';
  speed.emit('change');
  assert.equal(saved.get('podcast-rate'), '2');
  assert.equal(audio.defaultPlaybackRate, 2);
  assert.equal(audio.playbackRate, 2);
});

test('退出时保存最后一帧、释放媒体，旧事件与迟到的播放失败不会改写新节目', async t => {
  const saved = storage(t);
  const { audio, player, button, feedback, updates, ends } = fixture();
  let fail;
  audio.play = () => new Promise((_, reject) => { fail = reject; });
  const old = player.play();
  audio.currentTime = 34;
  player.destroy();
  assert.equal(saved.get(key), '34');
  assert.equal(audio.src, undefined);
  assert.equal(audio.paused, true);
  saved.set(key, '88');
  const count = updates.length;
  for (const event of ['timeupdate', 'pause', 'error', 'loadedmetadata', 'ended']) audio.emit(event);
  button.emit('click');
  player.seek(6);
  player.destroy();
  fail(new Error('late'));
  await old;
  assert.equal(saved.get(key), '88');
  assert.equal(ends.length, 0);
  assert.equal(updates.length, count);
  assert.equal(feedback.textContent, '');
});

test('播放失败可重试，预览播放器没有滑块和倍速时同样保留位置', async t => {
  storage(t, { [key]: '17' });
  const { audio, button, feedback, time } = fixture({ cover: true });
  assert.equal(time.textContent, '00:17 / 05:00');
  button.emit('click');
  audio.error = { code: 2 };
  audio.emit('error');
  assert.match(feedback.textContent, /重试/);
  assert.equal(button['aria-label'], '播放 晨报');
  button.emit('click');
  assert.equal(feedback.textContent, '');
  assert.equal(audio.error, null);
  assert.equal(audio.currentTime, 17);
  assert.equal(button['aria-label'], '暂停 晨报');
});

test('更早的播放请求被拒绝时，不向正在收听的用户显示误报', async t => {
  storage(t);
  const { audio, player, feedback } = fixture();
  let fail;
  const play = audio.play;
  audio.play = () => new Promise((_, reject) => { fail = reject; });
  const old = player.play();
  audio.play = play;
  await player.play(90);
  fail(new Error('late'));
  await old;
  assert.equal(audio.currentTime, 90);
  assert.equal(feedback.textContent, '');
});

test('异常媒体时长保留节目声明值，实际时长缩短时丢弃越界进度', t => {
  const saved = storage(t, { [key]: '205' });
  const { audio, time, total, slider } = fixture({ duration: Infinity });
  assert.equal(time.textContent, '03:25');
  assert.equal(total.textContent, '05:00');
  audio.duration = NaN;
  audio.emit('loadedmetadata');
  assert.equal(+slider.max, 300);
  audio.duration = 137;
  audio.emit('loadedmetadata');
  assert.equal(time.textContent, '00:00');
  assert.equal(total.textContent, '02:17');
  assert.equal(saved.get(key), '0');
  assert.equal(clock(Infinity), '00:00');
});

test('自然播完只切一次课，回到已完成节目时进度归零', async t => {
  const saved = storage(t);
  const { audio, player, ends } = fixture();
  await player.play(285);
  audio.currentTime = 300;
  audio.ended = true;
  audio.emit('timeupdate');
  audio.pause();
  audio.emit('ended');
  player.destroy();
  audio.emit('ended');
  assert.equal(ends.length, 1);
  assert.equal(saved.get(key), '0');
  assert.equal(fixture().updates.at(-1), 0);
});

test('暂停时手动跳至结尾不触发自动切课，重新播放后自然结束仍切课', async t => {
  storage(t);
  const { player, audio, ahead, ends } = fixture();
  player.seek(295);
  ahead.emit('click');
  audio.ended = true;
  audio.emit('ended');
  assert.equal(ends.length, 0);
  await player.play();
  audio.ended = true;
  audio.emit('ended');
  assert.equal(ends.length, 1);
});

function touch(list, type, clientY) {
  list.dispatchEvent(Object.assign(new Event(type), { touches: [{ clientY }] }));
}

test('字幕滚动到边缘后滑动页面不关跟随，向列表内部翻稿才暂停', () => {
  const list = control({ clientHeight: 180, scrollHeight: 720, scrollTop: 0 });
  const locate = { textContent: '定位当前句' };
  followCaptions(list, locate);
  touch(list, 'touchstart', 100);
  touch(list, 'touchmove', 150);
  assert.equal(locate.textContent, '定位当前句');
  list.scrollTop = 540;
  touch(list, 'touchstart', 150);
  touch(list, 'touchmove', 110);
  assert.equal(locate.textContent, '定位当前句');
  touch(list, 'touchmove', 130);
  assert.equal(locate.textContent, '恢复跟随');
});

test('横竖屏切换后重新定位当前句，手动翻稿期间不抢滚动，退出后停止观察', () => {
  let resize, observed;
  class ResizeObserver {
    constructor(fn) { resize = fn; }
    observe(node) { observed = node; }
    disconnect() { observed = null; }
  }
  const list = control({
    clientHeight: 180, clientTop: 0, scrollHeight: 3000, scrollTop: 0,
    ownerDocument: { defaultView: { ResizeObserver } },
    getBoundingClientRect: () => ({ top: 0, bottom: 180 }),
  });
  const follow = followCaptions(list);
  let top = 20;
  follow.update({ getBoundingClientRect: () => ({ top: top - list.scrollTop, bottom: top + 32 - list.scrollTop }) });
  assert.equal(observed, list);
  top = 260;
  resize();
  assert.equal(list.scrollTop, 254);
  touch(list, 'touchstart', 100);
  touch(list, 'touchmove', 140);
  top = 416;
  resize();
  assert.equal(list.scrollTop, 254);
  follow.resume();
  assert.equal(list.scrollTop, 410);
  follow.destroy();
  assert.equal(observed, null);
});

// Keep DOM/media stand-ins local to these tests. The router, fetch handling,
// storage, transport and chapter activation run through the production entry.
function playerPage(t, request) {
  const origin = 'https://example.org';
  const saved = storage(t);
  const doc = { activeElement: null };
  const location = { hash: '' };
  const node = () => control({
    dataset: {}, ownerDocument: doc, replaceChildren() {}, querySelectorAll: () => [],
    focus() { doc.activeElement = this; },
  });
  const routes = {
    week: '2026-12-15', podcast: '/digest/2026-12-15/podcast.mp3', audio_duration: 300, items: [],
    digest: '/digest/2026-12-15/digest.md', chapters: [{ title: '本期问题', start_seconds: 0 }],
    transcript_timing: 'measured_turns', transcript: [{ text: '欢迎收听', start_seconds: 0 }],
    pinned_playlist: { chapters: ['01', '02'].map(n => ({
      title: '第 ' + n + ' 课', duration: 300, audio: '/learning/demo/chapter-' + n + '/podcast.mp3',
      script: '/learning/demo/chapter-' + n + '/script.md',
    })) },
  };
  t.mock.method(globalThis, 'fetch', async url =>
    url === origin + '/api/overview' ? Response.json(routes) : request(url));
  provide(t, 'location', location);
  provide(t, 'window', { scrollTo() {} });
  let nodes = {};
  const body = {
    querySelector(selector) {
      if (selector === '[data-lesson][aria-current]') return null;
      if (selector === '[data-script-retry]' && !this.html.includes('data-script-retry')) return null;
      return nodes[selector] ??= node();
    },
    querySelectorAll: () => [],
    set innerHTML(html) {
      this.html = html;
      const media = fixture({ bind: false });
      media.audio.src = html.match(/<audio[^>]*src="([^"]+)"/)?.[1] || '';
      nodes = { ...media.nodes, audio: media.audio };
      this.querySelector('.track-title').textContent = html.match(/class="track-title">([^<]+)/)?.[1] || '';
      this.querySelector('[data-script-retry]')?.setAttribute('hidden', true);
    },
  };
  const header = { '[data-player-body]': body, '.edition-picker': { replaceChildren() {}, querySelector: node } };
  const player = mountPlayer({ querySelector: name => header[name] ??= node() }, { origin, prefix: '#' });
  t.after(() => player.destroy());
  return {
    saved, doc, header, location, get: selector => body.querySelector(selector), get html() { return body.html; },
    select(path) { location.hash = '#' + path; return player.select(path); },
  };
}

test('独立站带斜线的课程地址选中课程页签，播放中切课沿用该课进度', async t => {
  const page = playerPage(t, () => new Response('林岚：欢迎收听'));
  const oldKey = 'playhead:https://example.org/learning/demo/chapter-02/podcast.mp3';
  page.saved.set(oldKey, '42');
  await page.select('/course/02');
  assert.equal(page.header['[data-mode="course"]']['aria-current'], 'page');
  const courseKey = 'playhead:' + page.get('audio').src;
  assert.equal(courseKey, oldKey + '?v=chat1');
  assert.equal(page.get('audio').currentTime, 0);
  const slider = page.get('[data-seek]');
  slider.value = '127.5';
  slider.emit('input');
  await page.select('course/01');
  page.get('[data-episode-toggle]').emit('click');
  page.get('[data-skip="1"]').onclick();
  assert.equal(page.location.hash, '#course/02');
  await page.select('course/02');
  assert.equal(page.get('audio').paused, false);
  assert.equal(page.get('audio').currentTime, 127.5);
  assert.equal(page.saved.get(courseKey), '127.5');
  assert.equal(page.saved.get(oldKey), '42');
});

test('晨报首屏只取目录，打开简报后主标题仍保持一致', async t => {
  let reads = 0;
  const page = playerPage(t, () => { reads++; return new Response('## 一个不同的小标题？\n正文'); });
  await page.select('daily');
  assert.equal(reads, 0);
  assert.equal(page.get('audio').src, src + '?v=chat1');
  assert.ok(page.html.includes('href="' + src + '?v=chat1"'));
  assert.equal(page.get('.track-title').textContent, '本期问题');
  const notes = page.get('.source-notes');
  notes.open = true;
  notes.ontoggle();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 1);
  assert.match(page.get('[data-notes]').innerHTML, /一个不同的小标题/);
  assert.equal(page.get('.track-title').textContent, '本期问题');
});

test('讲稿重试期间用户已移动到倍速控件时，加载成功不夺回焦点', async t => {
  let requests = 0;
  const { promise, resolve } = Promise.withResolvers();
  const page = playerPage(t, () => ++requests === 1 ? new Response('', { status: 503 }) : promise);
  await page.select('course/01');
  const retry = page.get('[data-script-retry]');
  assert.equal(retry.hidden, false);
  retry.focus();
  const pending = retry.onclick();
  assert.equal(retry.getAttribute('aria-disabled'), 'true');
  page.doc.activeElement = page.get('[data-rate]');
  resolve(new Response('林岚：继续收听'));
  await pending;
  assert.match(page.get('#caption-lines').innerHTML, /继续收听/);
  assert.equal(page.doc.activeElement, page.get('[data-rate]'));
});

test('最新一期失败时仅给出有效的重试入口，历史期失败仍可切回最新一期', async t => {
  const page = playerPage(t);
  fetch.mock.mockImplementation(async () => new Response('', { status: 503 }));
  await page.select('daily');
  assert.match(page.html, /重试/);
  assert.doesNotMatch(page.html, /查看最新一期/);
  await page.select('daily/2026-12-14');
  assert.match(page.html, /href="#daily">查看最新一期/);
});
