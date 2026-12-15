export const sourceOrigin = import.meta.env?.DEV ? location.origin + '/listen-data' : 'https://ai-big-bang.760871196.workers.dev';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function clock(seconds) {
  const time = Math.max(0, Math.round(seconds) || 0);
  return [Math.floor(time / 60), time % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function transport(url, title, duration, cover = '') {
  const name = escape(title);
  const time = `<span data-audio-time>00:00 / ${clock(duration)}</span>`;
  const toggle = `<button type="button" data-episode-toggle aria-label="播放 ${name}" class="episode-toggle"><span class="play-symbol" aria-hidden="true"></span></button>`;
  return `<div data-duration="${duration}" class="player-track${cover ? ' player-cover' : ''}">
    <audio preload="none" data-ai-sources-audio aria-label="${name}" src="${escape(url)}"></audio>
    ${cover ? cover + toggle + time : `<div class="track-controls">
      ${toggle}
      <div class="seek-controls">
        <input type="range" min="0" step="0.1" max="${duration}" value="0" data-seek aria-label="播放进度" aria-valuetext="00:00">
        ${time}
      </div>
      <select data-rate aria-label="播放速度">${[0.75, 1, 1.25, 1.5, 2].map(n => `<option value="${n}"${n === 1 ? ' selected' : ''}>${n}×</option>`).join('')}</select>
    </div>`}
    <span role="status" class="episode-feedback"></span>
  </div>`;
}

export function attachTransport(root, onTime, onEnd) {
  const audio = root.querySelector('[data-ai-sources-audio]');
  const button = root.querySelector('[data-episode-toggle]');
  const feedback = root.querySelector('.episode-feedback');
  const name = audio.getAttribute('aria-label');
  const slider = root.querySelector('[data-seek]');
  const speed = root.querySelector('[data-rate]');
  const time = root.querySelector('[data-audio-time]');
  const bars = root.querySelectorAll('.episode-wave i');
  const storageKey = 'playhead:' + audio.src;
  let duration = Number(audio.parentElement.dataset.duration) || 0;
  let desired = 0;
  let destroyed = false;
  try {
    desired = Math.max(0, Number(sessionStorage.getItem(storageKey)) || 0);
    if (speed) speed.value = localStorage.getItem('podcast-rate') || '1';
  } catch { /* Playback does not require storage. */ }
  function remember() {
    try { sessionStorage.setItem(storageKey, String(audio.ended ? 0 : desired)); } catch { /* optional */ }
  }
  function error() {
    if (audio.isConnected && !destroyed) feedback.textContent = '暂时无法播放，请重试。';
  }
  function sync() {
    const active = !audio.paused;
    button.classList.toggle('playing', active);
    button.setAttribute('aria-label', (active ? '暂停' : '播放') + ' ' + name);
    if (!active) remember();
  }
  function showTime() {
    if (duration) time.textContent = clock(desired) + ' / ' + clock(duration);
    if (slider) {
      slider.max = duration;
      slider.value = desired;
      slider.setAttribute('aria-valuetext', clock(desired));
    }
    bars.forEach((bar, i) => bar.classList.toggle('elapsed', i / bars.length < desired / duration));
    onTime?.(desired);
  }
  function seek(to) {
    desired = Math.max(0, Math.min(to, duration || Infinity));
    audio.currentTime = desired;
    showTime();
  }
  async function play(offset) {
    feedback.textContent = '';
    if (audio.error) audio.load();
    if (offset !== undefined) seek(offset);
    else if (audio.ended) seek(0);
    else if (desired && !audio.readyState) seek(desired);
    try { await audio.play(); }
    catch (reason) { if (reason.name !== 'AbortError') error(); }
  }
  function setRate() {
    audio.defaultPlaybackRate = audio.playbackRate = Number(speed?.value) || 1;
  }
  speed?.addEventListener('change', () => {
    setRate();
    try { localStorage.setItem('podcast-rate', speed.value); } catch { /* optional */ }
  });
  slider?.addEventListener('input', () => seek(+slider.value));
  button.addEventListener('click', () => audio.paused ? void play() : audio.pause());
  audio.addEventListener('error', error);
  audio.addEventListener('loadedmetadata', () => {
    duration = audio.duration;
    if (desired >= duration) seek(0);
    setRate();
    showTime();
  });
  audio.addEventListener('play', sync);
  audio.addEventListener('pause', sync);
  audio.addEventListener('timeupdate', () => {
    if (destroyed || !audio.readyState) return;
    desired = audio.currentTime;
    showTime();
  });
  audio.addEventListener('ended', () => {
    remember();
    onEnd?.();
  });
  if (desired >= duration) desired = 0;
  setRate();
  showTime();
  return { play, seek, pause: () => audio.pause(), destroy() {
    destroyed = true;
    remember();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } };
}
