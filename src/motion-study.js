// Both close-ups use the same decoded frame of the 1152 × 720 offline film.
const fps = 60;
const last = 719;
const marks = [326, 494];

export const studyView = `<details class="motion-study">
  <summary>逐帧看口型<span>放大对照</span></summary>
  <div class="study-select">
    <button type="button" data-word="0">定位「卖」</button>
    <button type="button" data-word="1">定位「百」</button>
  </div>
  <div class="study-pair">
    <span>调整前</span><span>调整后</span>
    <canvas width="488" height="136" role="img" aria-label="同一帧的嘴部细节，左侧调整前，右侧调整后"></canvas>
  </div>
  <div class="study-steps">
    <button type="button" data-step="-1">前一帧</button>
    <output aria-label="画面时间"></output>
    <button type="button" data-step="1">后一帧</button>
  </div>
  <small>对照片每秒 60 帧。先看双唇何时合拢，再看张开要几帧。点上方视频继续播放。</small>
</details>`;

export function bindStudy(panel, film, current, choose) {
  const output = panel.querySelector('output');
  const context = panel.querySelector('canvas').getContext('2d');
  if (!context) { panel.hidden = true; return; }
  const steps = panel.querySelectorAll('[data-step]');
  let frame = marks[0];
  let pending = false;

  function render() {
    if (!pending || !panel.open || !film.paused || film.seeking || film.readyState < 2) return;
    if (Math.floor(film.currentTime * fps) !== frame) return;
    for (let i = 0; i < 2; i++) {
      context.drawImage(film, 173 + i * 576, 405, 240, 136, i * 248, 0, 240, 136);
    }
    pending = false;
    output.textContent = (frame / fps).toFixed(3) + ' 秒';
  }
  function seek() {
    // Aim just inside the frame to avoid rounding onto its predecessor.
    if (pending && panel.open) film.currentTime = (frame + .25) / fps;
  }
  function pauseAt(next) {
    film.pause();
    frame = Math.max(0, Math.min(last, next));
    pending = true;
    output.textContent = '定位中';
    for (const step of steps) step.disabled = frame === (step.dataset.step === '-1' ? 0 : last);
    if (film.error || (!film.readyState && film.preload === 'none')) {
      film.preload = 'auto';
      film.load();
    } else if (film.readyState) seek();
  }

  panel.addEventListener('toggle', () => {
    if (!panel.open) { pending = false; return; }
    const section = current();
    if (!section) choose(1);
    pauseAt(marks[section - 1] ?? marks[0]);
    panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
  for (const button of panel.querySelectorAll('[data-word]')) {
    button.addEventListener('click', () => {
      const i = Number(button.dataset.word);
      choose(i + 1);
      pauseAt(marks[i]);
    });
  }
  for (const button of steps) {
    button.addEventListener('click', () => pauseAt(frame + Number(button.dataset.step)));
  }
  film.addEventListener('loadedmetadata', seek);
  film.addEventListener('seeked', render);
  film.addEventListener('loadeddata', render);
  film.addEventListener('canplay', render);
  film.addEventListener('play', () => { if (panel.open) panel.open = false; });
  film.addEventListener('error', () => {
    pending = false;
    context.clearRect(0, 0, 488, 136);
    output.textContent = '请重新定位';
  });
}
