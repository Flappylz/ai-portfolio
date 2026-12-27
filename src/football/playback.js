import { asset, esc } from '../template.js';
import { fullTime, plays } from './scenes.js';
import { icon } from '../icons.js';
import { previewRoutes, still } from './pitch.js';

// One silent element per attempt. The timer is a stall detector, never a
// substitute for ended. Releasing a clip also invalidates its pending play().
export function playClip(video, src, { reveal, progress, finish, fallback }, clock = globalThis) {
  let closed = false;
  let watchdog;
  let painted = false;
  let lastTime = 0;
  const abort = new AbortController();
  const on = (event, fn) => video.addEventListener(event, fn, { signal: abort.signal });
  function dispose() {
    if (closed) return;
    closed = true;
    clock.clearTimeout(watchdog);
    abort.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  function fail() {
    if (closed) return;
    dispose();
    fallback();
  }
  function watch() {
    clock.clearTimeout(watchdog);
    watchdog = clock.setTimeout(fail, 1700);
  }
  function showFrame() {
    if (closed || painted) return;
    painted = true;
    watch();
    reveal();
  }
  on('error', fail);
  on('pause', () => { if (!video.ended) fail(); });
  on('ended', () => {
    if (closed) return;
    dispose();
    finish();
  });
  on('playing', () => {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(showFrame);
    else showFrame();
  });
  on('timeupdate', () => {
    if (video.currentTime <= lastTime) return;
    lastTime = video.currentTime;
    watch();
    if (video.readyState >= 2) showFrame();
    if (video.duration > 0) progress(Math.min(1, lastTime / video.duration));
  });
  video.defaultMuted = video.muted = video.playsInline = true;
  video.disableRemotePlayback = video.disablePictureInPicture = true;
  video.src = src;
  watch();
  try { video.play()?.catch(fail); } catch { fail(); }
  return dispose;
}

function actionMarkup({ round, play, index, title, hint, tactic }, replay) {
  const routes = tactic ? previewRoutes([{ ...tactic, label: '球' }]) :
    index < 0 ? '<i class="cut-marker" aria-hidden="true"></i>' : previewRoutes(play.moves, index);
  return `<div class="match-cut" data-action-round="${round}" data-action-index="${index}">
    <div class="match-ribbon">
      <span class="match-clock"><b>${play.minute}</b>${play.title}</span>
      <strong>第 ${round} 题 · ${replay ? '动作回放' : '你的选择'}</strong>
    </div>
    <div class="cut-picture">
      ${still(play)}
      ${routes}
      <i class="cut-progress" aria-hidden="true"></i>
    </div>
    <div class="match-caption">
      <span class="cut-line" role="status">${index < 0 ? '' : `<b>${'ABC'[index]}</b>`}
        <strong>${esc(title)}</strong><span>${esc(hint)}</span>
      </span>
      <button type="button" data-action-skip aria-keyshortcuts="Escape">${replay ? '返回' : '跳过回放'} ${icon('arrow', 16)}</button>
    </div>
  </div>`;
}

// Keep the last play on screen until its cut finishes. Live subtitles and
// call controls never wait for the film. Replays keep the existing report.
export function holdReport(layout, action, origin) {
  if (origin || action.round !== plays.length || layout.dataset.shot !== fullTime.shot) return;
  const message = layout.querySelector('.match-verdict, .call-guide');
  if (!message) return;
  layout.dataset.finale = '';
  message.insertAdjacentHTML('beforebegin', `<div class="match-outro" role="status">
    <strong>最后一球</strong><span>回放结束后揭晓球风</span>
  </div>`);
  const note = message.previousElementSibling;
  return () => {
    note.remove();
    delete layout.dataset.finale;
  };
}

export function createActionPlayer(root, lookup) {
  let active;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function stop(restore = false) {
    if (!active) return;
    const { layer, origin, dispose, timer, layout, revealReport } = active;
    active = null;
    const focused = layer.contains(document.activeElement);
    clearTimeout(timer);
    dispose?.();
    layer.remove();
    delete layout.dataset.replaying;
    revealReport?.();
    if (restore && focused) {
      const target = origin?.isConnected ? origin : layout.querySelector('.demo-reply, .call-guide h2');
      target?.focus({ preventScroll: true });
      if (origin?.isConnected) origin.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  function play(action, origin) {
    const frame = root.querySelector('.match-frame');
    if (!action || !frame || document.hidden) return;
    stop();
    const layout = frame.closest('.match-layout');
    delete layout.dataset.preview;
    layout.dataset.replaying = String(action.round);
    frame.querySelector('figcaption').insertAdjacentHTML('beforebegin', actionMarkup(action, Boolean(origin)));
    const layer = frame.querySelector('.match-cut');
    const item = active = { layer, origin, layout, revealReport: holdReport(layout, action, origin) };
    const skip = layer.querySelector('[data-action-skip]');
    const finish = () => { if (active === item) stop(true); };
    skip.addEventListener('click', finish);
    if (origin) {
      frame.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      skip.focus({ preventScroll: true });
    }
    const fallback = item.diagram = () => {
      if (active !== item) return;
      item.dispose?.();
      clearTimeout(item.timer);
      video.remove();
      layer.dataset.mode = 'diagram';
      item.timer = setTimeout(finish, origin ? 3400 : 1550);
    };
    const video = document.createElement('video');
    if (!action.src || motion.matches || !video.canPlayType?.('video/mp4')) {
      fallback();
      return;
    }
    // Keep a visible, inline element from the first play request. The
    // poster matches this play even if the next question is already mounted.
    video.poster = layer.querySelector('.match-still').currentSrc ||
      asset('assets/football/' + action.play.shot + '-sm.webp');
    video.setAttribute('aria-hidden', 'true');
    const meter = layer.querySelector('.cut-progress');
    meter.before(video);
    item.dispose = playClip(video, action.src, {
      reveal() { layer.dataset.mode = 'film'; },
      progress(value) { meter.style.transform = `scaleX(${value})`; },
      finish, fallback,
    });
  }
  root.addEventListener('click', event => {
    if (active && event.target.closest('.coach-options [data-move]')) stop();
    const button = event.target.closest('[data-voice-replay]');
    if (!button) return;
    const round = Number(button.dataset.voiceReplay.replace(/^row-/, ''));
    play(lookup(round), button);
  });
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape' && !event.isComposing && !event.defaultPrevented &&
        !document.querySelector('dialog[open], [aria-modal="true"]')) {
      event.preventDefault();
      stop(true);
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  motion.addEventListener?.('change', () => { if (motion.matches) active?.diagram(); });
  return { play, stop };
}
