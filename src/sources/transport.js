export const sourceOrigin = import.meta.env?.DEV ? location.origin + '/listen-data' : 'https://ai-big-bang.760871196.workers.dev';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function clock(seconds) {
  const time = Number.isFinite(+seconds) ? Math.max(0, Math.round(seconds)) : 0;
  return [Math.floor(time / 60), time % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function jumpButton(offset) {
  const label = offset < 0 ? '后退 15 秒' : '快进 15 秒';
  return `<button type="button" class="track-jump" data-jump="${offset}" aria-label="${label}" title="${label}">
    <svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
      <path d="M8 7.2A14.5 14.5 0 1 1 3.5 18M8 7.2l6.2 1.7M8 7.2l3-5.8"/>
    </svg><span aria-hidden="true">15</span>
  </button>`;
}

function chapterButton(step) {
  const label = step < 0 ? '上一章' : '下一章';
  return `<button type="button" class="track-skip" data-skip="${step}" aria-label="${label}" title="${label}">
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M5 4h2.5v16H5zm14 0L8.5 12 19 20z"/>
    </svg>
  </button>`;
}

const rates = [1, 1.25, 1.5, 2, 0.75];

export function transport(url, title, duration, cover = '', hasChapters = false, graph = '') {
  const name = escape(title);
  const time = `<span data-audio-time>00:00 / ${clock(duration)}</span>`;
  const toggle = `<button type="button" data-episode-toggle aria-label="播放 ${name}" class="episode-toggle"><span class="play-symbol" aria-hidden="true"></span></button>`;
  return `<div data-duration="${duration}" class="player-track${cover ? ' player-cover' : ''}">
    <audio preload="none" data-ai-sources-audio aria-label="${name}" src="${escape(url)}"></audio>
    ${cover ? cover + toggle + time : `<div class="track-controls${hasChapters ? ' with-chapters' : ''}" role="group" aria-label="播放控制">
      ${toggle}
      ${hasChapters ? chapterButton(-1) : ''}
      ${jumpButton(-15)}
      <div class="seek-controls">
        <span data-audio-time>00:00</span>
        <span class="scrubber${graph ? ' measured' : ''}">${graph}<input type="range" min="0" step="0.1" max="${duration}" value="0" data-seek aria-label="播放进度" aria-valuetext="00:00"><span class="seek-hint" aria-hidden="true" hidden></span></span>
        <span data-audio-duration>${clock(duration)}</span>
      </div>
      ${jumpButton(15)}
      ${hasChapters ? chapterButton(1) : ''}
      <button type="button" class="rate-control" data-rate aria-label="播放速度" aria-describedby="podcast-speed">1×</button>
      <span class="sr-only" id="podcast-speed" role="status" aria-atomic="true"></span>
    </div>`}
    <span role="status" class="episode-feedback"></span>
  </div>`;
}

// The playlist and the transport use the same tab-scoped, versioned key.
export function playhead(src, duration) {
  if (!src || src.startsWith('blob:')) return 0;
  try {
    const value = Number(sessionStorage.getItem('playhead:' + src));
    return value > 0 && value < duration ? value : 0;
  } catch { return 0; }
}

export function attachTransport(root, onTime) {
  const audio = root.querySelector('[data-ai-sources-audio]');
  const button = root.querySelector('[data-episode-toggle]');
  const feedback = root.querySelector('.episode-feedback');
  const name = audio.getAttribute('aria-label');
  const slider = root.querySelector('[data-seek]');
  const speed = root.querySelector('[data-rate]');
  const speedLabel = root.querySelector('#podcast-speed');
  let rate = 1;
  const time = root.querySelector('[data-audio-time]');
  const total = root.querySelector('[data-audio-duration]');
  const back = root.querySelector('[data-jump="-15"]');
  const ahead = root.querySelector('[data-jump="15"]');
  const bars = root.querySelectorAll('.episode-wave i');
  const storageKey = audio.src.startsWith('blob:') ? null : 'playhead:' + audio.src;
  let duration = Number(audio.parentElement.dataset.duration) || 0;
  let desired = playhead(audio.src, duration);
  let destroyed = false;
  let attempt = 0;
  try {
    if (speed) {
      const stored = Number(localStorage.getItem('podcast-rate'));
      if (rates.includes(stored)) rate = stored;
    }
  } catch { /* Playback does not require storage. */ }
  let pendingSeek = desired > 0;
  const cleanup = [];
  function listen(node, type, handler) {
    if (!node) return;
    node.addEventListener(type, handler);
    cleanup.push(() => node.removeEventListener(type, handler));
  }
  function remember() {
    if (!storageKey) return;
    try { sessionStorage.setItem(storageKey, String(audio.ended ? 0 : desired)); } catch { /* optional */ }
  }
  function error() {
    if (!audio.isConnected || destroyed) return;
    feedback.textContent = '没能播放，请点播放键重试。';
    loading(false);
    sync();
  }
  function loading(busy) {
    button.classList.toggle('is-loading', busy);
    button.setAttribute('aria-busy', String(busy));
  }
  function sync() {
    const active = !audio.paused && !audio.error && !audio.ended;
    button.classList.toggle('playing', active);
    button.setAttribute('aria-label', (active ? '暂停' : '播放') + ' ' + name);
    if (!active) {
      loading(false);
      remember();
    }
  }
  function showTime() {
    if (total) {
      time.textContent = clock(desired);
      total.textContent = clock(duration);
    } else if (duration) time.textContent = clock(desired) + ' / ' + clock(duration);
    if (slider) {
      slider.max = duration;
      slider.value = desired;
      slider.setAttribute('aria-valuetext', clock(desired) + '，共 ' + clock(duration));
      const fill = Math.min(100, 100 * desired / (duration || 1)) + '%';
      slider.style.setProperty('--played', fill);
      slider.parentElement?.style?.setProperty('--played', fill);
    }
    if (back) back.disabled = desired <= 0;
    if (ahead) ahead.disabled = desired >= duration;
    bars.forEach((bar, i) => bar.classList.toggle('elapsed', i / bars.length < desired / duration));
    onTime?.(desired);
  }
  function applyPosition() {
    // A preload="none" recording can ignore a seek until metadata arrives.
    pendingSeek = !audio.readyState;
    audio.currentTime = desired;
  }
  function seek(to) {
    if (destroyed || !Number.isFinite(+to)) return;
    desired = Math.max(0, Math.min(+to, duration || Infinity));
    applyPosition();
    remember();
    showTime();
  }
  async function play(offset) {
    if (destroyed) return;
    const request = ++attempt;
    feedback.textContent = '';
    try {
      if (audio.error) {
        audio.load();
        pendingSeek = desired > 0;
      }
      if (offset !== undefined) seek(offset);
      else if (audio.ended) seek(0);
      else if (pendingSeek) applyPosition();
      await audio.play();
    } catch (reason) {
      if (request === attempt && reason?.name !== 'AbortError') error();
    }
  }
  function setRate() {
    audio.defaultPlaybackRate = audio.playbackRate = rate;
    if (speed && (!speed.title || speed.value !== String(rate))) {
      speed.value = String(rate);
      speed.textContent = rate + '×';
      speed.title = '当前 ' + rate + ' 倍速，点击切换至 ' + nextRate() + ' 倍速';
      if (speedLabel) speedLabel.textContent = speed.title;
    }
  }
  function nextRate() {
    return rates[(rates.indexOf(rate) + 1) % rates.length];
  }
  function metadata() {
    if (Number.isFinite(audio.duration) && audio.duration > 0) duration = audio.duration;
    if (duration && desired >= duration) seek(0);
    else if (pendingSeek) applyPosition();
    setRate();
    showTime();
  }
  function readPosition() {
    if (!audio.readyState || pendingSeek || audio.error) return;
    desired = audio.currentTime;
  }
  function pause() {
    if (destroyed) return;
    attempt++;
    audio.pause();
  }
  listen(speed, 'click', () => {
    rate = nextRate();
    setRate();
    try { localStorage.setItem('podcast-rate', speed.value); } catch { /* optional */ }
  });
  listen(slider, 'input', () => seek(slider.value));
  for (const button of [back, ahead]) listen(button, 'click', () => {
    readPosition();
    seek(desired + Number(button.dataset.jump));
  });
  listen(button, 'click', () => audio.paused || audio.error ? void play() : pause());
  listen(audio, 'error', error);
  listen(audio, 'loadedmetadata', metadata);
  listen(audio, 'waiting', () => loading(!audio.paused));
  listen(audio, 'playing', () => loading(false));
  listen(audio, 'play', sync);
  listen(audio, 'pause', () => { readPosition(); showTime(); sync(); });
  listen(audio, 'timeupdate', () => {
    readPosition();
    showTime();
  });
  listen(audio, 'ended', sync);
  if (audio.readyState) metadata();
  else { setRate(); showTime(); }
  return { play, seek, pause, destroy() {
    if (destroyed) return;
    destroyed = true;
    cleanup.forEach(remove => remove());
    readPosition();
    remember();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } };
}
