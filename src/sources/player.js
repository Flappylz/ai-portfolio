import { podcastName } from '../data/product-names.js';
import { icon } from '../icons.js';
import './player.css';
import { followCaptions } from './follow.js';
import { demoReturn, linkArchitecture } from '../site-frame.js';
import { attachTransport, escape as e, sourceOrigin } from './transport.js';
import { catalogue, currentIndex, estimateLines, fileUrl, selection } from './catalog.js';
import { captionRows, editionView, notesView, playerView } from './view.js';
import { mountLibrary, mountPortfolioMenu } from './library.js';
import { bindSearch } from './finder.js';
import { bindSeekHint, drawClip } from './soundline.js';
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

function bindPlayer(container, model, signal) {
  const { data } = model;
  let lines = model.lines;
  const query = selector => container.querySelector(selector);
  const captions = query('#caption-lines');
  const captionSection = query('.caption-section');
  const tracking = followCaptions(captions, query('[data-follow-line]'));
  signal.addEventListener('abort', tracking.destroy, { once: true });
  const finder = bindSearch(captionSection, captions, tracking, signal);
  const toggle = query('[data-caption-toggle]');
  const decrease = query('[data-caption-size="-1"]');
  const increase = query('[data-caption-size="1"]');
  const chapterButtons = [...container.querySelectorAll('[data-chapter-index]')];
  let lineButtons = [...container.querySelectorAll('[data-line]')];
  // A single edition-wide shortcut follows the current turn when no more
  // specific source exists. Never move a control away from the keyboard user.
  const issueLink = query('[data-playing-source]');
  function placeSource(line) {
    if (!issueLink || issueLink === issueLink.ownerDocument?.activeElement) return;
    const row = line?.closest?.('.cue-row');
    issueLink.hidden = !row;
    if (row) row.append(issueLink);
  }
  if (issueLink) {
    issueLink.onblur = () => placeSource(lineButtons[currentLine]);
    issueLink.onclick = () => showSources();
  }
  const retryScript = query('[data-script-retry]');
  const previous = query('[data-skip="-1"]');
  const forward = query('[data-skip="1"]');
  const indexToggle = query('[data-index-toggle]');
  const chapterList = query('#track-chapters');
  const chapters = data?.chapters ?? [];
  const slider = query('[data-seek]');
  bindSeekHint(slider, chapters, model.audio ? lines : []);
  if (model.audio) void drawClip(slider, model.audio, model.duration, signal);
  const daily = query('.daily-reader');
  const transcriptTab = query('[data-read-text]');
  const notesTab = query('[data-read-notes]');
  const compact = indexToggle && window.matchMedia?.('(max-width: 760px)');
  const tools = indexToggle && query('.reader-tools');
  const sizeButton = indexToggle && query('[data-read-size]');
  function showSize(open) {
    if (!sizeButton) return;
    sizeButton.setAttribute('aria-expanded', String(open));
    daily.toggleAttribute('data-show-size', open);
  }
  function readPane(pane) {
    if (!daily || !indexToggle) return;
    if (compact?.matches) {
      showSize(false);
      if (pane !== 'transcript') finder?.close(true, false);
    }
    daily.dataset.reading = pane;
    for (const [selector, name] of [['[data-read-text]', 'transcript'], ['[data-show-chapters]', 'chapters'],
      ['[data-show-sources]', 'sources'], ['[data-read-notes]', 'notes']]) {
      const button = query(selector);
      if (compact?.matches) button?.setAttribute('aria-pressed', String(name === pane));
      else button?.removeAttribute('aria-pressed');
    }
    if (pane === 'transcript') tracking.resize();
  }
  let selectedChapter = -1;
  let currentLine = -1;
  let position = 0;
  let fontStep = Math.min(3, Math.max(0, Number(setting('size')) || 0));
  let collapsed = setting('collapsed') === 'true';
  function controls() {
    // On phones the four tabs already control whether the transcript is visible.
    // Retain the independent desktop collapse preference across rotation.
    const folded = collapsed && !compact?.matches;
    captionSection.dataset.fontStep = fontStep;
    decrease.disabled = !fontStep || folded || !lines.length;
    increase.disabled = fontStep === 3 || folded || !lines.length;
    query('.caption-controls').hidden = folded || !lines.length;
    if (tools) {
      tools.hidden = !compact?.matches || !lines.length;
      query('[data-size-label]').textContent = '讲稿字号 · ' + ['默认', '中号', '大号', '特大'][fontStep];
    }
    captions.hidden = folded;
    query('.caption-hint').hidden = folded || !lines.length;
    toggle.setAttribute('aria-expanded', String(!folded));
    toggle.title = folded ? '显示字幕' : '收起字幕';
    toggle.setAttribute('aria-label', '边听边读，' + toggle.title);
    if (!folded) tracking.resize();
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
    if (buttons === lineButtons) {
      placeSource(active);
      tracking.update(active);
    }
    else if (!active?.parentElement.matches(':focus-within')) keepVisible(active);
  }
  function sync(time) {
    position = time;
    model.onPosition?.(time);
    const chapter = currentIndex(chapters, time);
    if (chapter !== selectedChapter) {
      highlight(chapterButtons, selectedChapter, chapter);
      selectedChapter = chapter;
    }
    if (previous) previous.disabled = chapter < 1;
    if (forward) forward.disabled = chapter + 1 >= chapters.length;
    const line = currentIndex(lines, time);
    if (currentLine !== line) {
      highlight(lineButtons, currentLine, line);
      currentLine = line;
    }
  }
  const player = attachTransport(container, sync);
  controls();
  function playAt(seconds) {
    finder?.close(false);
    player.play(+seconds);
    tracking.resume();
  }
  function playFromNotes(seconds) {
    playAt(Number(seconds));
    const toggle = query('[data-episode-toggle]');
    toggle.focus({ preventScroll: true });
    toggle.scrollIntoView({ block: 'center' });
  }
  const excerpt = query('[data-issue-excerpt]');
  if (excerpt) excerpt.onclick = () => playFromNotes(excerpt.dataset.issueExcerpt);
  query('[data-notes]')?.addEventListener('click', event => {
    const jump = event.target.closest('[data-note-start]');
    if (jump) playFromNotes(jump.dataset.noteStart);
  });
  function resumeLine() {
    finder?.close(false);
    tracking.resume();
  }
  const followButton = query('[data-follow-line]');
  if (followButton) followButton.onclick = resumeLine;
  slider.addEventListener('input', resumeLine);
  container.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', resumeLine));
  function step(by) {
    const chapter = chapters[selectedChapter + by];
    if (chapter) playAt(chapter.start_seconds);
  }
  if (previous) previous.onclick = () => step(-1);
  if (forward) forward.onclick = () => step(1);
  decrease.onclick = () => resize(-1);
  increase.onclick = () => resize(1);
  function showChapters(open) {
    chapterList.hidden = !open;
    indexToggle.setAttribute('aria-expanded', String(open));
    query('[data-index-action]').textContent = open ? '收起' : '展开';
    if (open) keepVisible(chapterButtons[selectedChapter], true);
  }
  if (indexToggle) {
    // Move the real buttons. Search, its keyboard focus and the follow state
    // stay attached to the same controls at both sizes.
    const cueTools = query('.cue-tools');
    cueTools.addEventListener('click', () => {
      if (compact?.matches) readPane('transcript');
    }, { capture: true, signal });
    sizeButton.onclick = () => {
      const open = sizeButton.getAttribute('aria-expanded') !== 'true';
      finder?.close(true, false);
      readPane('transcript');
      showSize(open);
    };
    daily.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !daily.hasAttribute('data-show-size')) return;
      showSize(false);
      sizeButton.focus({ preventScroll: true });
    }, { signal });
    const layout = () => {
      const home = compact?.matches ? tools : query('.caption-controls');
      if (cueTools.parentElement !== home) home.prepend(cueTools);
      if (!compact?.matches) showSize(false);
      controls();
      // Preserve the last selected pane through rotation. A search opened on
      // the wider layout takes priority so its active match remains visible.
      const pane = query('.text-find')?.hidden === false ? 'transcript' : daily.dataset.reading || 'transcript';
      readPane(pane);
      showChapters(!compact?.matches || pane === 'chapters');
      if (compact?.matches && pane === 'sources') query('.source-panel').open = true;
      if (compact?.matches && pane === 'notes') query('.source-notes').open = true;
    };
    layout();
    compact?.addEventListener?.('change', layout, { signal });
    indexToggle.onclick = () => showChapters(chapterList.hidden);
    if (transcriptTab) transcriptTab.onclick = () => {
      readPane('transcript');
      if (captions.hidden) toggle.click();
    };
    if (notesTab) notesTab.onclick = () => {
      readPane('notes');
      const panel = query('.source-notes');
      panel.open = true;
    };
    const panel = query('.source-panel');
    if (panel && !compact?.matches && chapters.length <= 7 && data?.items?.length) panel.open = true;
  }
  const chapterLink = query('[data-show-chapters]');
  if (chapterLink) chapterLink.onclick = () => {
    readPane('chapters');
    showChapters(true);
    if (!compact?.matches) {
      indexToggle.focus({ preventScroll: true });
      query('.track-index').scrollIntoView({ block: 'nearest' });
    }
  };
  function showSources(indices = '') {
    readPane('sources');
    const panel = query('.source-panel');
    panel.open = true;
    const targets = indices ? indices.split(',') : [];
    container.querySelectorAll('[data-source-index]').forEach(item => {
      item.toggleAttribute('data-referenced', targets.includes(item.dataset.sourceIndex));
    });
    const first = targets.length && query(`[data-source-index="${targets[0]}"]`);
    if (!first) {
      query('.source-list').scrollTop = 0;
      const coverage = query('.source-coverage');
      if (coverage) coverage.open = false;
    }
    if (first || !compact?.matches) {
      (first || query('.source-panel > summary')).focus({ preventScroll: true });
      (first || panel).scrollIntoView({ block: 'start' });
    }
  }
  const sourceLink = query('[data-show-sources]');
  if (sourceLink) sourceLink.onclick = () => showSources();
  toggle.onclick = () => {
    finder?.close(false);
    collapsed = !collapsed;
    persist('collapsed', collapsed);
    controls();
  };
  captions.addEventListener('click', event => {
    const row = event.target.closest('[data-line]');
    if (row) return playAt(lines[row.dataset.line].start_seconds);
    const source = event.target.closest('[data-line-source]');
    if (source) showSources(source.dataset.lineSource);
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
      captions.innerHTML = captionRows(lines, true, data);
      lineButtons = [...captions.querySelectorAll('[data-line]')];
      controls();
      sync(position);
      tracking.resume();
      if (restoreFocus && !captions.hidden) captions.focus({ preventScroll: true });
    } catch {
      if (signal.aborted) return;
      status.textContent = '暂时打不开讲稿，可以先听音频。';
      retryScript.hidden = false;
      retryScript.removeAttribute('aria-disabled');
    }
  }
  if (retryScript) retryScript.onclick = loadScript;
  chapterButtons.forEach((button, i) => button.onclick = () => playAt(chapters[i].start_seconds));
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
  let studio = {};
  host.innerHTML = `<div class="listen-bar">${demoReturn('ai-sources', podcastName, base)}
    <header class="listen-heading">
      <h1 class="portfolio-page-title">${podcastName}</h1>
      <nav class="listen-switch" aria-label="收听内容">
        <a data-mode="daily" href="${prefix}daily">${icon('wave', 19)}每日晨报</a>
        <a data-mode="topic" href="${prefix}topic">${icon('mic', 19)}主题播客</a>
      </nav>
      <button type="button" class="library-opener" data-open-library hidden aria-expanded="false" aria-haspopup="dialog">${icon('list', 16)}节目单 <small></small></button>
      <div class="edition-picker"></div>
    </header></div>
    <div class="listen-bench">
      <aside data-library-slot hidden aria-label="查找晨报"><div data-show-library></div></aside>
      <div data-player-body></div>
    </div>
    <dialog class="library-dialog" data-library-dialog aria-label="晨报节目单"></dialog>`;
  const restoreMenu = mountPortfolioMenu(host);
  const shelf = mountLibrary(host, prefix, origin);
  const body = host.querySelector('[data-player-body]');
  const picker = host.querySelector('.edition-picker');
  const dailyTab = host.querySelector('[data-mode="daily"]');
  const topicTab = host.querySelector('[data-mode="topic"]');
  // The active tab can also have a dated URL. Keep the current recording playing.
  function keepPlaying(event) {
    if (active && event.currentTarget.hasAttribute('aria-current') &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) event.preventDefault();
  }
  dailyTab.onclick = topicTab.onclick = keepPlaying;
  function showDates(week) {
    shelf?.show(library, week);
    picker.innerHTML = editionView({ data: { week }, library });
    const edition = picker.querySelector('select');
    edition.onchange = () => { location.hash = prefix + 'daily/' + edition.value; };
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
    const isTopic = route === 'topic';
    // Replace retired bookmarks in place, including any stale query parameters.
    if (route && !isTopic && !/^daily(?:\/|$)/.test(route)) {
      route = 'daily';
      window.history?.replaceState(window.history.state, '', prefix + route);
    }
    if (!base) linkArchitecture(host, 'ai-sources', isTopic ? 'topic' : 'daily');
    for (const [element, on] of [[dailyTab, !isTopic], [topicTab, isTopic]]) {
      if (on) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    }
    picker.replaceChildren();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (isTopic) {
      shelf?.hide();
      active = mountTopic(body, origin, studio, bindPlayer, prefix);
      return;
    }
    body.innerHTML = `<div class="player-message loading" role="status"><span>正在加载晨报…</span></div>`;
    try {
      if (!library) {
        const data = await read(origin + '/api/overview', signal);
        if (signal.aborted) return;
        library = catalogue(data);
      }
      const { date, item } = selection(route, library);
      // A slow or unavailable recording must not lock listeners out of the archive.
      showDates(date || item.week);
      const data = item || await read(origin + '/digest/' + date + '/overview.json', signal);
      if (signal.aborted) return;
      if (date && data.week !== date) throw new Error();
      const url = path => fileUrl(path, origin);
      const urls = {
        audio: url(data.podcast) || url(data.audio), script: url(data.script),
        notes: url(data.digest) || url(data.summary), deck: url(data.deck), pdf: url(data.pdf),
      };
      // A private audition is supplied only by the local editorial server.
      if (data.local_review && location.origin === origin) {
        for (const [kind, path] of Object.entries({ audio: data.podcast, script: data.script })) {
          if (typeof path !== 'string' || !path) continue;
          const local = new URL(path, origin);
          if (local.origin === origin) urls[kind] = local.href;
        }
        urls.original = url(data.local_review.original_podcast);
      }
      const duration = Number(data.audio_duration || data.duration);
      if (!urls.audio || !Number.isFinite(duration) || duration <= 0) throw new Error();
      if (!Array.isArray(data.items) || !Array.isArray(data.chapters)) throw new Error();
      const lines = Array.isArray(data.transcript) ? data.transcript : [];
      const topic = data.transcript_timing === 'measured_turns' ? data.chapters?.[0]?.title : '';
      const model = { data, lines, duration, urls, topic, onPosition: shelf?.position };
      body.innerHTML = playerView(model);
      shelf?.update(data.week, body.querySelector('.track-title').textContent, duration);
      dailyTab.href = prefix + 'daily/' + data.week;
      active = bindPlayer(body, model, signal);
      if (urls.notes) bindNotes(body, urls.notes, signal, data);
      await active.loadScript();
    } catch (error) {
      if (signal.aborted) return;
      const message = error.message === '没有找到这期节目。' ? error.message : '暂时打不开节目，请检查网络后重试。';
      const latest = route && route !== 'daily' ? `<a class="text-link" href="${prefix}daily">查看最新一期 →</a>` : '';
      body.innerHTML = `<div class="player-message"><p role="alert">${e(message)}</p>
        <div><button type="button" class="button primary">重试</button>
        ${latest}</div></div>`;
      body.querySelector('button').onclick = () => { library = null; select(route); };
    }
  }
  return { select, destroy() { stop(); shelf?.destroy(); restoreMenu?.(); studio = {}; } };
}
