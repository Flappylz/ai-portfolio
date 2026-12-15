import './player.css';
import { followCaptions } from './follow.js';
import { demoReturn } from '../site-frame.js';
import { attachTransport, escape as e, sourceOrigin } from './transport.js';
import { catalogue, currentIndex, estimateLines, fileUrl, lessonNumber, selection } from './catalog.js';
import { notesView, playerView } from './view.js';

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

function bindPlayer(container, model, next) {
  const { course, lines, data, library, index } = model;
  const query = selector => container.querySelector(selector);
  const audio = query('audio');
  const captions = query('#caption-lines');
  const captionSection = query('.caption-section');
  const tracking = followCaptions(captions, query('[data-follow-line]'));
  const toggle = query('[data-caption-toggle]');
  const decrease = query('[data-caption-size="-1"]');
  const increase = query('[data-caption-size="1"]');
  const chapterButtons = [...container.querySelectorAll('[data-chapter-index]')];
  const lineButtons = [...container.querySelectorAll('[data-line]')];
  const previous = query('[data-skip="-1"]');
  const forward = query('[data-skip="1"]');
  const chapters = course ? [] : data.chapters;
  const nextLesson = library.lessons[index + 1];
  let selectedChapter = -1;
  let currentLine = -1;
  let fontStep = Math.min(3, Math.max(0, Number(setting('size')) || 0));
  let collapsed = setting('collapsed') === 'true';
  function controls() {
    captionSection.dataset.fontStep = fontStep;
    decrease.disabled = !fontStep || collapsed;
    increase.disabled = fontStep === 3 || collapsed;
    captions.hidden = collapsed;
    query('.caption-hint').hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? '显示字幕' : '收起字幕';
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
    const chapter = currentIndex(chapters, time);
    if (chapter !== selectedChapter) {
      highlight(chapterButtons, selectedChapter, chapter);
      selectedChapter = chapter;
    }
    previous.disabled = course ? !index : chapter < 1;
    forward.disabled = course ? !nextLesson : chapter + 1 >= chapters.length;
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
  query('[data-seek]').addEventListener('input', tracking.resume);
  function step(by) {
    if (course) next(index + by, !audio.paused);
    else playAt(chapters[selectedChapter + by].start_seconds);
  }
  previous.onclick = () => step(-1);
  forward.onclick = () => step(1);
  decrease.onclick = () => resize(-1);
  increase.onclick = () => resize(1);
  toggle.onclick = () => {
    collapsed = !collapsed;
    persist('collapsed', collapsed);
    controls();
  };
  lineButtons.forEach((button, i) => button.onclick = () => playAt(lines[i].start_seconds));
  chapterButtons.forEach((button, i) => button.onclick = () => playAt(chapters[i].start_seconds));
  keepVisible(query('[data-lesson][aria-current]'), true);
  if (new URLSearchParams(location.hash.split('?')[1]).get('view') === 'transcript') {
    collapsed = false;
    controls();
    captions.focus({ preventScroll: true });
    captionSection.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  return player;
}

export function mountPlayer(host, { base = '', prefix = '#/apps/ai-sources/', origin = sourceOrigin } = {}) {
  let library;
  let controller;
  let active;
  let follow = '';
  let current = '';
  let daily = 'daily';
  let lesson = 'course';
  host.innerHTML = `${demoReturn('ai-sources', 'AI 信息源', base)}
    <header class="demo-heading">
      <div><h1 class="portfolio-page-title">AI 信息源</h1>
        <p>收听中文 AI 晨报，回看原始视频，或按章节学习 AI 产品课程。</p></div>
      <nav class="listen-switch" aria-label="收听内容">
        <a data-mode="daily" href="${prefix}daily">每日播客</a>
        <a data-mode="course" href="${prefix}course">AI 课程</a>
      </nav>
    </header><div data-player-body></div>`;
  const body = host.querySelector('[data-player-body]');
  const dailyTab = host.querySelector('[data-mode="daily"]');
  const courseTab = host.querySelector('[data-mode="course"]');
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
    stop();
    controller = new AbortController();
    const { signal } = controller;
    const autoplay = !!follow && follow === location.hash;
    follow = '';
    const isCourse = route.split('/')[0] === 'course';
    for (const [element, on] of [[dailyTab, !isCourse], [courseTab, isCourse]]) {
      if (on) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    }
    const loading = isCourse ? '正在读取课程…' : '正在读取晨报…';
    body.innerHTML = `<p class="player-message" role="status">${loading}</p>`;
    current = route;
    if (!autoplay) window.scrollTo({ top: 0, behavior: 'instant' });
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
      const needsText = !data.transcript?.length;
      const script = needsText ? await read(urls.script, signal, true).catch(() => '') : '';
      if (signal.aborted) return;
      const lines = needsText ? estimateLines(script, duration) : data.transcript;
      const topic = data.transcript_timing === 'measured_turns' ? data.chapters?.[0]?.title : '';
      const model = { library, data, course, lines, index, prefix, duration, urls, topic };
      body.innerHTML = playerView(model);
      if (course) lesson = 'course/' + lessonNumber(index);
      else daily = 'daily/' + data.week;
      dailyTab.href = prefix + daily;
      courseTab.href = prefix + lesson;
      const edition = body.querySelector('[data-edition]');
      if (edition) edition.onchange = () => { location.hash = prefix + 'daily/' + edition.value; };
      active = bindPlayer(body, model, next);
      if (autoplay) void active.play(0);
      const summary = body.querySelector('.source-notes');
      const notes = body.querySelector('[data-notes]');
      let hasText = false;
      summary.ontoggle = async () => {
        if (hasText || !summary.open) return;
        notes.textContent = '正在读取…';
        try {
          const text = await read(urls.notes, signal, true);
          if (signal.aborted) return;
          notes.innerHTML = notesView(text);
          hasText = true;
        } catch {
          notes.textContent = '暂时读不到内容，请重新展开或查看原件。';
        }
      };
    } catch (error) {
      if (signal.aborted) return;
      const message = /^(没有找到|这节课)/.test(error.message) ? error.message : '节目暂时加载失败，请检查网络后重试。';
      body.innerHTML = `<div class="player-message"><p role="alert">${e(message)}</p>
        <button type="button" class="button primary">重试</button>
        <a class="text-link" href="${prefix}daily">查看最新一期 →</a></div>`;
      body.querySelector('button').onclick = () => { library = null; select(current); };
    }
  }
  return { select, destroy: stop };
}
