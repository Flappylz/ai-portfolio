import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import { aiSourcesCaseView, bindEpisode, episodePreview, stopAiSourcesAudio } from '../src/ai-sources-case.js';
import { attachTransport, clock, playhead } from '../src/sources/transport.js';
import { attachExcerpts, examples } from '../src/sources/excerpts.js';
import { recordings } from '../src/sources/recordings.js';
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
    hasAttribute(k) { return Object.hasOwn(this, k); },
    removeAttribute(k) { delete this[k]; },
    toggleAttribute(k, on) { if (on) this.setAttribute(k, ''); else this.removeAttribute(k); },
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
    '#podcast-speed': cover ? null : control(),
    '[data-jump="-15"]': cover ? null : back, '[data-jump="15"]': cover ? null : ahead,
  };
  const root = { querySelector: selector => nodes[selector], querySelectorAll: () => [] };
  const updates = [];
  const player = bind ? attachTransport(root, value => updates.push(value)) : null;
  return { audio, button, time, total, feedback, slider, speed, player, updates, back, ahead, nodes };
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
  speed.emit('click');
  assert.equal(saved.get('podcast-rate'), '2');
  assert.equal(audio.defaultPlaybackRate, 2);
  assert.equal(audio.playbackRate, 2);
});

test('退出时保存最后一帧、释放媒体，旧事件与迟到的播放失败不会改写新节目', async t => {
  const saved = storage(t);
  const { audio, player, button, feedback, updates } = fixture();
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

test('案例试听与公开快照的音频和五个跳转点一致，离开后旧按钮不会触发新页面播放', async t => {
  storage(t);
  t.after(stopAiSourcesAudio);
  const snapshot = JSON.parse(await readFile(new URL('../public/evidence/ai-sources/snapshot.json', import.meta.url)));
  const html = aiSourcesCaseView({ route: '#/apps/ai-sources' }, '', path => path);
  const url = snapshot.artifact_urls['podcast.mp3'];
  for (const markup of [html, episodePreview()]) {
    assert.ok(markup.includes('src="' + url + '"'));
    assert.doesNotMatch(markup, /course|learning|课程|autoplay/);
  }
  const chapters = [...html.matchAll(/data-episode-offset="([\d.]+)"/g)]
    .map(([, episodeOffset]) => control({ dataset: { episodeOffset } }));
  assert.deepEqual(chapters.map(row => +row.dataset.episodeOffset), snapshot.chapters.slice(1).map(c => c.start_seconds));
  function mount(buttons) {
    const { audio, nodes } = fixture({ duration: snapshot.audio_duration, bind: false });
    audio.src = url;
    audio.parentElement.dataset.duration = html.match(/data-duration="([\d.]+)"/)[1];
    bindEpisode({
      querySelector: selector => nodes[selector],
      querySelectorAll: selector => selector === '[data-episode-offset]' ? buttons : [],
    });
    return audio;
  }
  const audio = mount(chapters);
  for (const chapter of chapters) {
    chapter.emit('click');
    assert.equal(audio.currentTime, +chapter.dataset.episodeOffset);
    assert.equal(audio.paused, false);
    assert.equal(chapter['aria-current'], 'true');
    assert.equal(chapters.filter(row => row.hasAttribute('aria-current')).length, 1);
  }
  stopAiSourcesAudio();
  assert.equal(audio.src, undefined);
  const next = mount([]);
  chapters[0].emit('click');
  assert.equal(next.paused, true);
  assert.equal(next.currentTime, snapshot.chapters.at(-1).start_seconds);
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

test('自然播完后回到已完成节目时进度归零', async t => {
  const saved = storage(t);
  const { audio, player } = fixture();
  await player.play(285);
  audio.currentTime = 300;
  audio.ended = true;
  audio.emit('timeupdate');
  audio.pause();
  audio.emit('ended');
  player.destroy();
  audio.emit('ended');
  assert.equal(saved.get(key), '0');
  assert.equal(fixture().updates.at(-1), 0);
});

test('暂停时手动跳至结尾保持暂停，点击播放可以从头重听', async t => {
  storage(t);
  const { player, audio, ahead, button } = fixture();
  player.seek(295);
  ahead.emit('click');
  audio.ended = true;
  audio.emit('ended');
  assert.equal(audio.paused, true);
  assert.equal(button['aria-label'], '播放 晨报');
  await player.play();
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.paused, false);
});

test('独立站主导航回到作品集，只有播客在本站切换，跳到正文不会更改地址', async t => {
  const location = { origin: 'https://fengliangze.pages.dev', pathname: '/podcast/', hash: '#/course/03?view=transcript' };
  const win = control({ scrollTo() {}, history: { replaceState(state, title, hash) { location.hash = hash; } } });
  const main = { focused: 0, focus() { this.focused++; } };
  const skip = control();
  const body = { querySelector: () => control() };
  const host = { querySelector: key => key === '[data-player-body]' ? body : control({ replaceChildren() {} }) };
  const app = { querySelector: key => ({ main, '.skip-link': skip, '[data-sources-app]': host })[key] };
  provide(t, 'window', win);
  provide(t, 'location', location);
  provide(t, 'document', { querySelector: () => app });
  const requests = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const loader = registerHooks({
    load(url, context, next) {
      if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
      return next(url, context);
    },
  });
  try {
    await import('../src/sources/standalone.js');
  } finally {
    loader.deregister();
  }
  const base = 'https://fengliangze.pages.dev/';
  assert.doesNotMatch(app.innerHTML + host.innerHTML, /course|learning|课程|订阅课|学习进度/);
  assert.ok(app.innerHTML.includes('href="' + base + '#/" aria-current="page">作品</a>'));
  assert.doesNotMatch(app.innerHTML + host.innerHTML, /#\/(?:projects|apps)"|>案例<|>应用<|全部应用|全部案例/);
  assert.ok(host.innerHTML.includes('全部作品</a>'));
  for (const path of ['#/', '#/method', '#/contact', 'resume/fengliangze-ai-product-manager.pdf']) {
    assert.ok(app.innerHTML.includes('href="' + base + path), path);
  }
  assert.ok(host.innerHTML.includes('href="' + base + '#/projects/ai-sources"'));
  assert.match(host.innerHTML, /href="#daily"/);
  assert.match(host.innerHTML, /href="#topic"/);
  assert.equal(requests.mock.calls[0].arguments[0], location.origin + '/api/overview');
  assert.equal(location.hash, '#daily');
  assert.equal(skip.dispatchEvent(new Event('click', { cancelable: true })), false);
  assert.equal(main.focused, 2);
  assert.equal(location.hash, '#daily');
  win.emit('pagehide');
  assert.equal(requests.mock.calls[0].arguments[1].signal.aborted, true);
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
function playerPage(t, request, { prefix = '#', overview = {}, width = 1280 } = {}) {
  const origin = 'https://example.org';
  const saved = storage(t);
  const doc = { activeElement: null };
  const location = { hash: '', origin };
  const replacements = [];
  const history = {
    state: { index: 1 },
    replaceState(state, title, hash) {
      assert.equal(state, this.state);
      replacements.push(hash);
      location.hash = hash;
    },
  };
  const node = () => control({
    dataset: {}, ownerDocument: doc, replaceChildren() {}, prepend(item) { item.parentElement = this; }, querySelectorAll: () => [],
    focus() { doc.activeElement = this; },
    scrollIntoView(options) { this.scroll = options; },
  });
  const routes = {
    week: '2026-12-15', podcast: '/digest/2026-12-15/podcast.mp3', audio_duration: 300, items: [],
    digest: '/digest/2026-12-15/digest.md', chapters: [{ title: '本期问题', start_seconds: 0 }],
    transcript_timing: 'measured_turns', transcript: [{ text: '欢迎收听', start_seconds: 0 }],
    episodes: [{ date: '2026-12-14' }],
    pinned_playlist: { chapters: [{ title: '不应显示', audio: '/learning/demo/chapter-01/podcast.mp3' }] },
    ...overview,
  };
  const calls = t.mock.method(globalThis, 'fetch', async (url, options) =>
    url === origin + '/api/overview' ? Response.json(routes) : request(url, options));
  provide(t, 'location', location);
  const compact = control({ matches: width <= 760 });
  provide(t, 'window', { scrollTo() {}, history, matchMedia(query) {
    assert.equal(query, '(max-width: 760px)');
    return compact;
  } });
  let nodes = {};
  let chapters = [];
  const body = {
    querySelector(selector) {
      if (selector === '[data-script-retry]' && !this.html.includes('data-script-retry')) return null;
      return nodes[selector] ??= node();
    },
    querySelectorAll(selector) {
      if (selector === '[data-chapter-index]') return chapters;
      if (selector === '[data-source-index]') return Object.values(nodes).filter(item => item?.dataset?.sourceIndex != null);
      return [];
    },
    set innerHTML(html) {
      this.html = html;
      chapters = [...html.matchAll(/data-chapter-index="(\d+)"/g)].map(() => node());
      for (const chapter of chapters) chapter.parentElement = { matches: () => false, clientHeight: 0 };
      const media = fixture({ bind: false });
      media.audio.src = html.match(/<audio[^>]*src="([^"]+)"/)?.[1] || '';
      media.button.focus = () => { doc.activeElement = media.button; };
      media.button.scrollIntoView = options => { media.button.scroll = options; };
      nodes = { ...media.nodes, audio: media.audio };
      for (const [attr, index] of html.matchAll(/data-source-index="(\d+)"/g)) {
        this.querySelector('[' + attr + ']').dataset.sourceIndex = index;
      }
      this.querySelector('.track-title').textContent = html.match(/class="track-title">([^<]+)/)?.[1] || '';
      this.querySelector('[data-script-retry]')?.setAttribute('hidden', true);
    },
  };
  const edition = node();
  const picker = { replaceChildren() { this.innerHTML = ''; }, querySelector: () => edition };
  const header = { '[data-player-body]': body, '.edition-picker': picker };
  const host = { querySelector: name => header[name] ??= node() };
  const base = prefix === '#' ? 'https://fengliangze.pages.dev/' : '';
  const player = mountPlayer(host, { origin, prefix, base });
  t.after(() => player.destroy());
  return {
    saved, doc, header, host, location, replacements, calls, edition, picker, compact,
    get: selector => body.querySelector(selector), get html() { return body.html; },
    get chapters() { return chapters; },
    select(path) { location.hash = prefix + path; return player.select(path.split('?')[0]); },
  };
}

for (const prefix of ['#', '#/apps/ai-sources/']) {
  test(prefix + ' 旧书签只打开晨报，原地更正地址，忽略过时的目录和进度', async t => {
    const page = playerPage(t, () => assert.fail('不应请求旧资料'), { prefix });
    const stale = 'playhead:https://example.org/learning/demo/chapter-01/podcast.mp3?v=chat1';
    page.saved.set(stale, '78');
    const bookmarks = ['course', '/course/01/', 'course/999?view=transcript', 'learning/demo/chapter-01', 'subscribe'];
    for (const path of bookmarks) {
      await page.select(path);
      assert.equal(page.location.hash, prefix + 'daily');
      assert.equal(page.header['[data-mode="daily"]']['aria-current'], 'page');
      assert.equal(page.get('audio').src, src + '?v=chat1');
      assert.equal(page.get('audio').paused, true);
      assert.equal(page.get('audio').currentTime, 0);
      assert.doesNotMatch(page.host.innerHTML + page.html + page.picker.innerHTML,
        /不应显示|course|lesson|learning|课程|订阅课|学习进度/);
    }
    assert.equal(page.replacements.length, bookmarks.length);
    assert.equal(page.calls.mock.callCount(), 1);
    assert.equal(page.saved.get(stale), '78');
    assert.match(page.host.innerHTML, prefix === '#' ?
      /href="https:\/\/fengliangze\.pages\.dev\/#\/projects\/ai-sources"/ : /href="#\/projects\/ai-sources"/);
  });

  test(prefix + ' 切换往期、返回最新一期及再次打开往期时各自续听，结束后停留在本期', async t => {
    const page = playerPage(t, url => {
      assert.equal(url, 'https://example.org/digest/2026-12-14/overview.json');
      return Response.json({ week: '2026-12-14', podcast: '/digest/2026-12-14/podcast.mp3', audio_duration: 300,
        items: [], chapters: [{ title: '开场', start_seconds: 0 }, { title: '对谈', start_seconds: 65 }] });
    }, { prefix });
    await page.select('');
    page.edition.value = '2026-12-14';
    page.edition.onchange();
    assert.equal(page.location.hash, prefix + 'daily/2026-12-14');
    await page.select('daily/2026-12-14');
    const current = page.header['[data-mode="daily"]'];
    assert.equal(current.href, prefix + 'daily/2026-12-14');
    assert.match(page.picker.innerHTML, /value="2026-12-15"/);
    assert.equal(page.get('[data-skip="-1"]').disabled, true);
    page.get('[data-skip="1"]').onclick();
    assert.equal(page.get('audio').currentTime, 65);
    assert.equal(page.chapters[1]['aria-current'], 'true');
    assert.equal(page.get('[data-skip="1"]').disabled, true);
    let prevented = 0;
    for (const ctrlKey of [false, true]) current.onclick({ currentTarget: current, ctrlKey, preventDefault() { prevented++; } });
    assert.equal(prevented, 1);
    assert.equal(page.get('audio').paused, false);
    await page.select('daily');
    assert.equal(page.get('audio').currentTime, 0);
    await page.select('daily/2026-12-14');
    const audio = page.get('audio');
    assert.equal(audio.currentTime, 65);
    assert.equal(audio.paused, true);
    page.get('[data-skip="-1"]').onclick();
    assert.equal(audio.currentTime, 0);
    audio.ended = true;
    audio.pause();
    audio.emit('ended');
    assert.equal(page.location.hash, prefix + 'daily/2026-12-14');
    assert.equal(page.replacements.length, 0);
  });
}

test('晨报标题下可打开章节与来源，保持播放位置和播放状态', async t => {
  const page = playerPage(t, () => assert.fail(), { overview: { items: [
    { title: '采访', platform: 'youtube', url: 'https://example.org/interview' },
  ] } });
  await page.select('daily');
  assert.match(page.html, /data-show-chapters.*1 个章节/);
  assert.match(page.html, /data-show-sources.*1 条来源/);
  const audio = page.get('audio');
  await audio.play();
  audio.currentTime = 48;
  audio.emit('timeupdate');
  page.get('[data-index-toggle]').onclick();
  assert.equal(page.get('#track-chapters').hidden, true);
  page.get('[data-show-chapters]').onclick();
  assert.equal(page.get('[data-index-toggle]')['aria-expanded'], 'true');
  assert.equal(page.get('#track-chapters').hidden, false);
  assert.equal(page.doc.activeElement, page.get('[data-index-toggle]'));
  assert.equal(page.get('.track-index').scroll.block, 'nearest');
  page.get('[data-show-sources]').onclick();
  assert.equal(page.get('.source-panel').open, true);
  assert.equal(page.doc.activeElement, page.get('.source-panel > summary'));
  assert.equal(page.get('.source-panel').scroll.block, 'start');
  assert.equal(audio.currentTime, 48);
  assert.equal(audio.paused, false);
  assert.equal(page.calls.mock.callCount(), 1);
});

test('往期请求尚未完成或失败时可以直接换日期', async t => {
  const pending = Promise.withResolvers();
  const page = playerPage(t, () => pending.promise);
  await page.select('daily');
  const request = page.select('daily/2026-12-14');
  assert.match(page.picker.innerHTML, /value="2026-12-14" selected/);
  pending.resolve(new Response('', { status: 503 }));
  await request;
  assert.match(page.html, /重试/);
  assert.match(page.picker.innerHTML, /value="2026-12-15"/);
  page.edition.value = '2026-12-15';
  page.edition.onchange();
  assert.equal(page.location.hash, '#daily/2026-12-15');
  await page.select('daily/2026-12-15');
  assert.equal(page.get('audio').src, src + '?v=chat1');
});

test('切回最新一期后丢弃迟到的往期响应，不覆盖音频或日期', async t => {
  const waiting = Promise.withResolvers();
  const page = playerPage(t, () => waiting.promise);
  await page.select('daily');
  const pending = page.select('daily/2026-12-14');
  await page.select('daily');
  assert.ok(page.calls.mock.calls[1].arguments[1].signal.aborted);
  waiting.resolve(Response.json({ week: '2026-12-14' }));
  await pending;
  assert.equal(page.get('audio').src, src + '?v=chat1');
  assert.match(page.picker.innerHTML, /value="2026-12-15" selected/);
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
  const page = playerPage(t, () => ++requests === 1 ? new Response('', { status: 503 }) : promise,
    { overview: { transcript: [], script: '/digest/2026-12-15/script.md' } });
  await page.select('daily');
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

test('循环倍速显示、读屏文字、实际音频和记忆同步，损坏的设置恢复 1 倍', t => {
  const saved = storage(t, { 'podcast-rate': '7' });
  const { audio, speed, nodes, player } = fixture();
  assert.equal(audio.playbackRate, 1);
  assert.equal(speed.textContent, '1×');
  assert.match(nodes['#podcast-speed'].textContent, /当前 1 倍速/);
  for (const rate of [1.25, 1.5, 2, 0.75, 1]) {
    speed.emit('click');
    assert.equal(audio.playbackRate, rate);
    assert.equal(audio.defaultPlaybackRate, rate);
    assert.equal(speed.textContent, rate + '×');
    assert.ok(nodes['#podcast-speed'].textContent.includes('当前 ' + rate + ' 倍速'));
    assert.equal(saved.get('podcast-rate'), String(rate));
  }
  player.destroy();
  speed.emit('click');
  assert.equal(saved.get('podcast-rate'), '1');
});

for (const width of [320, 390, 1280]) {
  test('晨报 ' + width + ' 宽的章节展开、精确定位与来源直达', async t => {
    const starts = [0, 39.4, 110.25, 184, 240.75, 296];
    const page = playerPage(t, () => assert.fail(), { width, overview: {
      chapters: starts.map((start_seconds, i) => ({ title: '话题 ' + i, start_seconds })),
      items: Array.from({ length: 11 }, (_, i) => ({ title: '原文 ' + i, url: 'https://example.org/' + i })),
    } });
    await page.select('daily');
    const toggle = page.get('[data-index-toggle]');
    const list = page.get('#track-chapters');
    const audio = page.get('audio');
    const prev = page.get('[data-skip="-1"]');
    const next = page.get('[data-skip="1"]');
    assert.equal(list.hidden, width <= 760);
    assert.equal(toggle['aria-expanded'], String(width > 760));
    assert.equal(page.get('[data-index-action]').textContent, width > 760 ? '收起' : '展开');
    assert.match(page.html, /本期章节 <small>6 章/);
    assert.ok(page.html.indexOf('class="track-index"') < page.html.indexOf('class="caption-section"'));
    assert.ok(page.html.indexOf('class="source-panel"') < page.html.indexOf('class="caption-section"'));
    const controls = page.html.split('class="track-controls')[1].split('class="episode-feedback"')[0];
    for (const attr of ['data-skip="-1"', 'data-skip="1"', 'data-jump="-15"', 'data-jump="15"', 'data-rate']) {
      assert.ok(controls.includes(attr), attr);
    }
    assert.equal(prev.disabled, true);
    next.onclick();
    assert.equal(audio.currentTime, starts[1]);
    prev.onclick();
    assert.equal(audio.currentTime, 0);
    if (list.hidden) toggle.onclick();
    assert.equal(list.hidden, false);
    page.chapters[2].onclick();
    assert.equal(audio.currentTime, 110.25);
    assert.equal(page.chapters[2]['aria-current'], 'true');
    for (const [i, chapter] of page.chapters.entries()) {
      chapter.onclick();
      assert.equal(audio.currentTime, starts[i]);
      assert.equal(audio.paused, false);
    }
    assert.equal(next.disabled, true);
    page.get('[data-show-sources]').onclick();
    assert.equal(page.get('.source-panel').open, true);
    assert.equal([...page.html.matchAll(/data-source-index="/g)].length, 11);
    assert.equal(audio.currentTime, starts.at(-1));
    page.compact.matches = width > 760;
    page.compact.emit('change');
    assert.equal(list.hidden, width > 760);
    assert.equal(page.calls.mock.callCount(), 1);
  });
}

test('从字幕打开对应来源时高亮并聚焦原文，不会切换播放位置，顶部入口恢复完整列表', async t => {
  const page = playerPage(t, () => assert.fail(), { width: 390, overview: {
    transcript: [{ text: '核对这一句', start_seconds: 0, item_id: 'b' }],
    items: ['a', 'b'].map(id => ({ id, title: id, url: 'https://example.org/' + id })),
  } });
  await page.select('daily');
  assert.match(page.html, /data-line-source="1"[^>]*>本句来源/);
  const audio = page.get('audio');
  await audio.play();
  audio.currentTime = 13;
  audio.emit('timeupdate');
  const target = page.get('[data-source-index="1"]');
  const captions = page.get('#caption-lines');
  captions.closest = selector => selector === '[data-line-source]' ? { dataset: { lineSource: '1' } } : null;
  captions.emit('click');
  assert.equal(page.get('.source-panel').open, true);
  assert.ok(target.hasAttribute('data-referenced'));
  assert.equal(page.doc.activeElement, target);
  assert.equal(target.scroll.block, 'start');
  assert.equal(audio.currentTime, 13);
  assert.equal(audio.paused, false);
  page.get('.source-list').scrollTop = 400;
  page.get('.source-coverage').open = true;
  page.get('[data-show-sources]').onclick();
  assert.equal(page.get('.source-list').scrollTop, 0);
  assert.equal(page.get('.source-coverage').open, false);
  assert.equal(target.hasAttribute('data-referenced'), false);
});

test('手机讲稿、章节、来源和简报互切只改变阅读内容，不聚焦隐藏标题或重建音频', async t => {
  const page = playerPage(t, () => assert.fail(), { width: 390, overview: {
    items: [{ title: '访谈', url: 'https://example.org/1' }],
  } });
  await page.select('daily');
  const audio = page.get('audio');
  await audio.play();
  audio.currentTime = 75.25;
  audio.emit('timeupdate');
  const selectors = ['[data-show-chapters]', '[data-show-sources]', '[data-read-notes]', '[data-read-text]'];
  for (const [index, pane] of ['chapters', 'sources', 'notes', 'transcript'].entries()) {
    const target = page.get(selectors[index]);
    target.focus();
    target.onclick();
    assert.equal(page.doc.activeElement, target);
    assert.equal(page.get('.daily-reader').dataset.reading, pane);
    for (const [i, selector] of selectors.entries()) assert.equal(page.get(selector)['aria-pressed'], String(index === i));
    assert.equal(page.get('audio'), audio);
    assert.equal(audio.currentTime, 75.25);
    assert.equal(audio.paused, false);
  }
  assert.equal(page.get('.source-notes').open, true);
  assert.equal(page.get('.source-panel').scroll, undefined);
  assert.equal(page.calls.mock.callCount(), 1);
});

test('节目单只显示当前标签的有效续听时间，不延用其他录音的进度', t => {
  const saved = storage(t, { [key]: '27.25' });
  assert.equal(playhead(src, 300), 27.25);
  assert.equal(playhead(src + '?v=chat2', 300), 0);
  assert.equal(playhead('blob:demo', 300), 0);
  for (const value of ['-3', '300', '400', 'bad', 'Infinity']) {
    saved.set(key, value);
    assert.equal(playhead(src, 300), 0);
  }
  globalThis.sessionStorage.getItem = () => { throw Error('blocked'); };
  assert.equal(playhead(src, 300), 0);
});

test('晨报开场仅在点击后读取，切换或填题时释放上段音频，首章结束即停', async t => {
  const clips = examples.map(clip => control({ dataset: { clip }, 'aria-label': '试听' + clip }));
  const take = control({ dataset: { takeTopic: examples[1] } });
  const message = control();
  const form = {
    querySelector: () => message,
    querySelectorAll: name => name === '[data-clip]' ? clips : [take],
  };
  const heard = [];
  provide(t, 'Audio', class {
    constructor(url) { this.src = url; this.currentTime = 0; heard.push(this); }
    play() { this.onplaying(); return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() { this.released = true; }
  });
  let selected, stop;
  stop = attachExcerpts(form, 'https://example.org', () => stop(), text => { selected = text; });
  assert.equal(heard.length, 0);
  await clips[0].onclick();
  assert.equal(clips[0]['aria-pressed'], 'true');
  assert.equal(heard[0].src, 'https://example.org/digest/' + examples[0] + '/podcast.mp3?v=chat1');
  const lateFailure = heard[0].onerror;
  await clips[1].onclick();
  assert.ok(heard[0].paused && heard[0].released);
  lateFailure();
  assert.equal(message.textContent, '');
  assert.equal(clips[0]['aria-pressed'], 'false');
  assert.equal(clips[1]['aria-pressed'], 'true');
  heard[1].currentTime = recordings[examples[1]].intro;
  heard[1].ontimeupdate();
  assert.ok(heard[1].released);
  await clips[2].onclick();
  take.onclick();
  assert.equal(selected, recordings[examples[1]].title);
  assert.ok(heard[2].released);
  await clips[0].onclick();
  heard[3].onerror();
  assert.match(message.textContent, /暂时无法播放/);
  assert.ok(heard[3].released);
});

test('点击简报里的实测时间会从该位置播放，再把焦点放回播放器', async t => {
  const page = playerPage(t, () => assert.fail(), { width: 390 });
  await page.select('daily');
  const notes = page.get('[data-notes]');
  notes.closest = query => query === '[data-note-start]' ? { dataset: { noteStart: '110.22' } } : null;
  notes.emit('click');
  assert.equal(page.get('audio').currentTime, 110.22);
  assert.equal(page.get('audio').paused, false);
  assert.equal(page.doc.activeElement, page.get('[data-episode-toggle]'));
  assert.equal(page.get('[data-episode-toggle]').scroll.block, 'center');
});

test('窄屏讲稿共用同一组搜索和定位，字号可收放，旋转后还原电脑的折叠偏好', async t => {
  const page = playerPage(t, () => assert.fail(), { width: 390 });
  page.saved.set('listen-collapsed', 'true');
  await page.select('daily');
  const get = page.get;
  const tools = get('.reader-tools'), group = get('.cue-tools');
  const size = get('[data-read-size]'), section = get('.daily-reader');
  assert.equal(group.parentElement, tools);
  assert.equal(tools.hidden, false);
  assert.equal(get('#caption-lines').hidden, false);
  get('[data-show-chapters]').onclick();
  size.onclick();
  assert.equal(section.dataset.reading, 'transcript');
  assert.equal(size['aria-expanded'], 'true');
  assert.equal(section.hasAttribute('data-show-size'), true);
  get('[data-caption-size="1"]').onclick();
  assert.match(get('[data-size-label]').textContent, /中号/);
  const escape = Object.assign(new Event('keydown'), { key: 'Escape' });
  section.dispatchEvent(escape);
  assert.equal(size['aria-expanded'], 'false');
  assert.equal(page.doc.activeElement, size);
  get('[data-read-notes]').onclick();
  group.emit('click');
  assert.equal(section.dataset.reading, 'transcript');
  page.compact.matches = false;
  page.compact.emit('change');
  assert.equal(tools.hidden, true);
  assert.equal(group.parentElement, get('.caption-controls'));
  assert.equal(get('#caption-lines').hidden, true);
  assert.equal(page.saved.get('listen-collapsed'), 'true');
  page.compact.matches = true;
  page.compact.emit('change');
  assert.equal(get('#caption-lines').hidden, false);
  assert.equal(group.parentElement, tools);
  assert.equal(get('audio').paused, true);
});

test('手机横竖屏切换保留章节、来源和简报，桌面查词时优先展示讲稿', async t => {
  const page = playerPage(t, () => assert.fail(), { width: 390, overview: {
    items: [{ title: '访谈', url: 'https://example.org/1' }],
  } });
  await page.select('daily');
  const get = page.get;
  const audio = get('audio');
  await audio.play();
  audio.currentTime = 127.5;
  function phone(on) {
    page.compact.matches = on;
    page.compact.emit('change');
  }
  for (const [tab, pane, details] of [
    ['[data-show-chapters]', 'chapters', null],
    ['[data-show-sources]', 'sources', '.source-panel'],
    ['[data-read-notes]', 'notes', '.source-notes'],
  ]) {
    get(tab).onclick();
    phone(false);
    if (details) get(details).open = false;
    phone(true);
    assert.equal(get('.daily-reader').dataset.reading, pane);
    assert.equal(get(tab)['aria-pressed'], 'true');
    if (details) assert.equal(get(details).open, true);
    else assert.equal(get('#track-chapters').hidden, false);
  }
  phone(false);
  get('.text-find').hidden = false;
  phone(true);
  assert.equal(get('.daily-reader').dataset.reading, 'transcript');
  assert.equal(get('.text-find').hidden, false);
  assert.equal(get('audio'), audio);
  assert.equal(audio.currentTime, 127.5);
  assert.equal(audio.paused, false);
});
