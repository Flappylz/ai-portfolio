import { podcastName } from '../data/product-names.js';
import './player.css';
import { followCaptions } from './follow.js';
import { demoReturn, linkArchitecture } from '../site-frame.js';
import { attachTransport, escape as e, sourceOrigin } from './transport.js';
import { catalogue, currentIndex, estimateLines, fileUrl, lessonNumber, selection } from './catalog.js';
import { captionRows, editionView, notesView, playerView } from './view.js';
import { mountTopic } from './topic.js';

function setting(key) {
  try { return localStorage.getItem('listen-' + key); } catch { return null; }
}
function persist(key, value) {
  try { localStorage.setItem('listen-' + key, value); } catch { /* private browsing */ }
}

async function read(url, signal, asText = false) {
  if (!url) throw new Error();
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), credentials: 'omit' });
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error();
  return asText ? response.text() : response.json();
}

function keepVisible(button, force = false) {
  if (!button || !button.parentElement.clientHeight) return;
  const list = button.parentElement;
  const top = button.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (force || top < 0 || top + button.offsetHeight > list.clientHeight) {
    list.scrollTop += top - Math.max(0, (list.clientHeight - button.offsetHeight) / 2);
  }
}

function bindNotes(body, url, signal, data) {
  const summary = body.querySelector('.source-notes');
  const notes = body.querySelector('[data-notes]');
  let hasText = false;
  let request;
  async function load() {
    if (hasText || request || signal.aborted) return;
    request = new AbortController();
    const pending = AbortSignal.any([signal, request.signal]);
    notes.innerHTML = '<p role="status">正在加载资料…</p>';
    try {
      const text = await read(url, pending, true);
      if (pending.aborted) return;
      const html = notesView(text, data);
      if (!html.trim()) throw new Error();
      notes.innerHTML = html;
      hasText = true;
    } catch {
      if (pending.aborted || !summary.open) return;
      notes.innerHTML = '<div class="notes-error"><p role="alert">暂时打不开正文。请重试，或点上方链接查看原文。</p><button type="button" class="button">重新加载</button></div>';
      notes.querySelector('button').onclick = load;
    } finally {
      if (!pending.aborted) request = null;
    }
  }
  summary.ontoggle = () => {
    if (summary.open) void load();
    else {
      request?.abort();
      request = null;
    }
  };
}

function bindPlayer(container, model, next, signal) {
  const { course, data, library, index } = model;
  let lines = model.lines;
  const query = selector => container.querySelector(selector);
  const audio = query('audio');
  const captions = query('#caption-lines');
  const captionSection = query('.caption-section');
  const tracking = followCaptions(captions, query('[data-follow-line]'));
  signal.addEventListener('abort', tracking.destroy, { once: true });
  const toggle = query('[data-caption-toggle]');
  const decrease = query('[data-caption-size="-1"]');
  const increase = query('[data-caption-size="1"]');
  const chapterButtons = [...container.querySelectorAll('[data-chapter-index]')];
  let lineButtons = [...container.querySelectorAll('[data-line]')];
  const retryScript = query('[data-script-retry]');
  const previous = query('[data-skip="-1"]');
  const forward = query('[data-skip="1"]');
  const indexToggle = query('[data-index-toggle]');
  const chapterList = query('#track-chapters');
  const chapters = course ? [] : data?.chapters ?? [];
  const nextLesson = library?.lessons[index + 1];
  let selectedChapter = -1;
  let currentLine = -1;
  let position = 0;
  let fontStep = Math.min(3, Math.max(0, Number(setting('size')) || 0));
  let collapsed = setting('collapsed') === 'true';
  function controls() {
    captionSection.dataset.fontStep = fontStep;
    decrease.disabled = !fontStep || collapsed || !lines.length;
    increase.disabled = fontStep === 3 || collapsed || !lines.length;
    query('.caption-controls').hidden = collapsed || !lines.length;
    captions.hidden = collapsed;
    query('.caption-hint').hidden = collapsed || !lines.length;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.title = collapsed ? '显示字幕' : '收起字幕';
    toggle.setAttribute('aria-label', '边听边读，' + toggle.title);
    if (!collapsed) tracking.resize();
  }
  function resize(step) {
    fontStep = Math.min(3, Math.max(0, fontStep + step));
    persist('size', fontStep);
    controls();
  }
  function highlight(buttons, old, current) {
    buttons[old]?.removeAttribute('aria-current');
    const active = buttons[current];
    active?.setAttribute('aria-current', 'true');
    if (buttons === lineButtons) tracking.update(active);
    else if (!active?.parentElement.matches(':focus-within')) keepVisible(active);
  }
  function sync(time) {
    position = time;
    const chapter = currentIndex(chapters, time);
    if (chapter !== selectedChapter) {
      highlight(chapterButtons, selectedChapter, chapter);
      selectedChapter = chapter;
    }
    if (previous) previous.disabled = course ? !index : chapter < 1;
    if (forward) forward.disabled = course ? !nextLesson : chapter + 1 >= chapters.length;
    const line = currentIndex(lines, time);
    if (currentLine !== line) {
      highlight(lineButtons, currentLine, line);
      currentLine = line;
    }
  }
  const player = attachTransport(container, sync, () => {
    if (course && nextLesson) next(index + 1, true);
  });
  controls();
  function playAt(seconds) {
    player.play(+seconds);
    tracking.resume();
  }
  const excerpt = query('[data-issue-excerpt]');
  if (excerpt) excerpt.onclick = () => {
    playAt(Number(excerpt.dataset.issueExcerpt));
    const toggle = query('[data-episode-toggle]');
    toggle.focus({ preventScroll: true });
    toggle.scrollIntoView({ block: 'center' });
  };
  query('[data-seek]').addEventListener('input', tracking.resume);
  container.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', tracking.resume));
  function step(by) {
    if (course) next(index + by, !audio.paused);
    else playAt(chapters[selectedChapter + by].start_seconds);
  }
  if (previous) previous.onclick = () => step(-1);
  if (forward) forward.onclick = () => step(1);
  decrease.onclick = () => resize(-1);
  increase.onclick = () => resize(1);
  if (indexToggle) indexToggle.onclick = () => {
    chapterList.hidden = !chapterList.hidden;
    indexToggle.setAttribute('aria-expanded', String(!chapterList.hidden));
    if (!chapterList.hidden) keepVisible(chapterList.querySelector('[aria-current]'), true);
  };
  toggle.onclick = () => {
    collapsed = !collapsed;
    persist('collapsed', collapsed);
    controls();
  };
  captions.addEventListener('click', event => {
    const row = event.target.closest('[data-line]');
    if (row) playAt(lines[row.dataset.line].start_seconds);
  });
  // A slow or unavailable script must not block the audio or force a reload.
  async function loadScript() {
    if (!retryScript || retryScript.getAttribute('aria-disabled') === 'true' || signal.aborted) return;
    const status = query('[data-script-status]');
    // Keep keyboard focus on the button during the retry, unless the user moves it.
    retryScript.setAttribute('aria-disabled', 'true');
    status.textContent = '正在加载讲稿，可以先听音频。';
    try {
      const script = await read(model.urls.script, signal, true);
      if (signal.aborted) return;
      lines = estimateLines(script, model.duration);
      if (!lines.length) throw new Error();
      const restoreFocus = retryScript === captions.ownerDocument.activeElement;
      captions.innerHTML = captionRows(lines);
      lineButtons = [...captions.querySelectorAll('[data-line]')];
      controls();
      sync(position);
      tracking.resume();
      if (restoreFocus && !collapsed) captions.focus({ preventScroll: true });
    } catch {
      if (signal.aborted) return;
      status.textContent = '暂时打不开讲稿，可以先听音频。';
      retryScript.hidden = false;
      retryScript.removeAttribute('aria-disabled');
    }
  }
  if (retryScript) retryScript.onclick = loadScript;
  chapterButtons.forEach((button, i) => button.onclick = () => playAt(chapters[i].start_seconds));
  keepVisible(query('[data-lesson][aria-current]'), true);
  if (new URLSearchParams(location.hash.split('?')[1]).get('view') === 'transcript') {
    collapsed = false;
    controls();
    // Cached episodes can render before the outer router focuses the main landmark.
    queueMicrotask(() => {
      if (signal.aborted || !captions.isConnected) return;
      captions.focus({ preventScroll: true });
      captionSection.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  return { ...player, loadScript };
}

export function mountPlayer(host, { base = '', prefix = '#/apps/ai-sources/', origin = sourceOrigin } = {}) {
  let library;
  let controller;
  let active;
  let follow = '';
  let current = '';
  let daily = 'daily';
  let lesson = 'course';
  let studio = {};
  host.innerHTML = `${demoReturn('ai-sources', podcastName, base)}
    <header class="listen-heading">
      <h1 class="portfolio-page-title">${podcastName}</h1>
      <nav class="listen-switch" aria-label="收听内容">
        <a data-mode="daily" href="${prefix}daily">每日晨报</a>
        <a data-mode="course" href="${prefix}course">AI 课程</a>
        <a data-mode="topic" href="${prefix}topic">主题播客</a>
      </nav>
      <div class="edition-picker"></div>
    </header><div data-player-body></div>`;
  const body = host.querySelector('[data-player-body]');
  const picker = host.querySelector('.edition-picker');
  const dailyTab = host.querySelector('[data-mode="daily"]');
  const courseTab = host.querySelector('[data-mode="course"]');
  const topicTab = host.querySelector('[data-mode="topic"]');
  // The shorthand routes (daily, course) and their dated/numbered links
  // represent the same recording. A click on the active tab must not restart it.
  function keepPlaying(event) {
    if (active && event.currentTarget.hasAttribute('aria-current') &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) event.preventDefault();
  }
  dailyTab.onclick = courseTab.onclick = topicTab.onclick = keepPlaying;
  function next(index, autoplay) {
    const href = prefix + 'course/' + lessonNumber(index);
    follow = autoplay ? href : '';
    location.hash = href;
  }
  function stop() {
    controller?.abort();
    active?.destroy();
    active = null;
  }
  async function select(route = '') {
    route = route.replace(/^\/+|\/+$/g, '');
    stop();
    controller = new AbortController();
    const { signal } = controller;
    const autoplay = !!follow && follow === location.hash;
    follow = '';
    const isCourse = route.split('/')[0] === 'course';
    const isTopic = route === 'topic';
    if (!base) linkArchitecture(host, 'ai-sources', isTopic ? 'topic' : 'daily');
    for (const [element, on] of [[dailyTab, !isCourse && !isTopic], [courseTab, isCourse], [topicTab, isTopic]]) {
      if (on) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    }
    picker.replaceChildren();
    current = route;
    if (!autoplay) window.scrollTo({ top: 0, behavior: 'instant' });
    if (isTopic) {
      active = mountTopic(body, origin, studio, bindPlayer);
      return;
    }
    const loading = isCourse ? '正在加载课程…' : '正在加载晨报…';
    body.innerHTML = `<div class="player-message loading" role="status"><span>${loading}</span></div>`;
    try {
      if (!library) {
        const data = await read(origin + '/api/overview', signal);
        if (signal.aborted) return;
        library = catalogue(data);
      }
      const choice = selection(route, library);
      const { date, index } = choice;
      const course = choice.kind === 'course';
      const data = choice.item || await read(origin + '/digest/' + date + '/overview.json', signal);
      if (signal.aborted) return;
      if (date && data.week !== date) throw new Error();
      const url = path => fileUrl(path, origin);
      const urls = { audio: url(data.audio || data.podcast), script: url(data.script),
        notes: url(data.summary || data.digest), deck: url(data.deck), pdf: url(data.pdf) };
      // A private audition is supplied only by the local editorial server.
      if (data.local_review && location.origin === origin) {
        for (const [kind, path] of Object.entries({ audio: data.podcast, script: data.script })) {
          const local = new URL(path, origin);
          if (local.origin === origin) urls[kind] = local.href;
        }
        urls.original = url(data.local_review.original_podcast);
      }
      const duration = Number(data.audio_duration || data.duration);
      if (!urls.audio || !Number.isFinite(duration) || duration <= 0) throw new Error();
      if (!course && (!Array.isArray(data.items) || !Array.isArray(data.chapters))) throw new Error();
      const lines = Array.isArray(data.transcript) ? data.transcript : [];
      const topic = data.transcript_timing === 'measured_turns' ? data.chapters?.[0]?.title : '';
      const model = { library, data, course, lines, index, prefix, duration, urls, topic };
      body.innerHTML = playerView(model);
      picker.innerHTML = editionView(model);
      if (course) lesson = 'course/' + lessonNumber(index);
      else daily = 'daily/' + data.week;
      dailyTab.href = prefix + daily;
      courseTab.href = prefix + lesson;
      const edition = picker.querySelector('select');
      edition.onchange = () => { location.hash = prefix + (course ? 'course/' : 'daily/') + edition.value; };
      active = bindPlayer(body, model, next, signal);
      const currentLesson = body.querySelector('[data-lesson][aria-current]');
      if (currentLesson) currentLesson.onclick = keepPlaying;
      if (autoplay) void active.play();
      bindNotes(body, urls.notes, signal, data);
      await active.loadScript();
    } catch (error) {
      if (signal.aborted) return;
      picker.replaceChildren();
      const message = /^(没有找到|这节课)/.test(error.message) ? error.message : '暂时打不开节目，请检查网络后重试。';
      const latest = route && route !== 'daily' ? `<a class="text-link" href="${prefix}daily">查看最新一期 →</a>` : '';
      body.innerHTML = `<div class="player-message"><p role="alert">${e(message)}</p>
        <div><button type="button" class="button primary">重试</button>
        ${latest}</div></div>`;
      body.querySelector('button').onclick = () => { library = null; select(current); };
    }
  }
  return { select, destroy() { stop(); studio = {}; } };
}
