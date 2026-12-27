import { recordings } from './recordings.js';
import { envelope } from './envelope.js';
import { clock } from './transport.js';

// Use measured windows only when the file and its duration match this edition.
// Unindexed editions keep their regular elapsed-time slider.
export function soundline(week, audio, duration, chapters) {
  const row = recordings[week];
  if (!row || row.seconds !== duration || !audio?.split('?')[0].endsWith(`/digest/${week}/podcast.mp3`)) return '';
  return plotWave(row.wave, duration, chapters);
}

function plotWave(wave, duration, chapters) {
  const heights = [...wave].map(n => 2 + Math.round(parseInt(n, 36) * .4));
  const width = heights.length * 4;
  const bars = heights.map((h,i) => `M${4 * i + 2} ${18-h}v${2*h}`).join('');
  const ticks = chapters.filter(ch => ch.start_seconds > 0 && ch.start_seconds < duration &&
    ch.timing_mode === 'measured_turns').map(ch =>
    `M${(width * ch.start_seconds / duration).toFixed(2)} 0v36`).join('');
  const marks = ticks ? `<svg class="chapter-marks" viewBox="0 0 ${width} 36" preserveAspectRatio="none">
    <path d="${ticks}" stroke="#132b45" stroke-width="4" vector-effect="non-scaling-stroke"/>
    <path d="${ticks}" stroke="white" vector-effect="non-scaling-stroke"/></svg>` : '';
  const plot = `<svg viewBox="0 0 ${width} 36" preserveAspectRatio="none"><path d="${bars}" stroke="currentColor" stroke-width="2.55" stroke-linecap="round"/></svg>`;
  return `<span class="soundline" aria-hidden="true">${plot}${plot}${marks}</span>`;
}

// Personal episodes never have to leave the tab for a waveform. Cache only
// the compact measurement, not the decoded samples or the object URL.
const clipWaves = new WeakMap();

async function analyseClip(clip, duration, Decoder) {
  const bytes = await clip.arrayBuffer();
  const decoder = new Decoder(1, 1, 8000);
  const pcm = await decoder.decodeAudioData(bytes);
  if (Math.abs(pcm.duration - duration) >= 1) return '';
  return envelope(Array.from({ length: pcm.numberOfChannels }, (_, i) => pcm.getChannelData(i)));
}

export async function drawClip(slider, clip, duration, signal) {
  const wrapper = slider?.closest?.('.scrubber');
  const Decoder = slider?.ownerDocument?.defaultView?.OfflineAudioContext;
  if (!wrapper || !Decoder || !(clip instanceof Blob) || !clip.size ||
      !Number.isFinite(duration) || duration <= 0 || duration > 300 || signal.aborted) return;
  try {
    if (!clipWaves.has(clip)) clipWaves.set(clip, analyseClip(clip, duration, Decoder));
    const wave = await clipWaves.get(clip);
    if (!wave || signal.aborted || !wrapper.isConnected || wrapper.querySelector('.soundline')) return;
    wrapper.insertAdjacentHTML('afterbegin', plotWave(wave, duration, []));
    wrapper.classList.add('measured');
  } catch {
    // Nonessential decoration. The native range remains usable on decoder failure.
  }
}

export function bindSeekHint(slider, chapters, lines = []) {
  const wrapper = slider?.closest?.('.scrubber');
  if (!wrapper) return;
  const label = wrapper.querySelector('.seek-hint');
  function locate(event) {
    const rect = slider.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const fraction = Math.max(0, Math.min(1, (x - 6) / Math.max(1, rect.width - 12)));
    const time = Number(slider.max) * fraction;
    const chapter = chapters.findLast(row => row.start_seconds <= time);
    const turn = !chapter && lines.findLast(row => row.start_seconds <= time);
    const title = chapter?.timing_mode === 'measured_turns' ? chapter.title : turn?.speaker;
    label.textContent = clock(time) + (title ? '  ' + title : '');
    label.style.left = x + 'px';
    label.hidden = false;
    const bounds = label.getBoundingClientRect();
    const limit = slider.ownerDocument.documentElement.clientWidth;
    const offset = Math.max(0, 8 - bounds.left) - Math.max(0, bounds.right - limit + 8);
    if (offset) label.style.left = (x + offset) + 'px';
  }
  slider.addEventListener('pointermove', locate);
  slider.addEventListener('pointerdown', locate);
  for (const type of ['pointercancel','pointerleave','pointerup','blur']) {
    slider.addEventListener(type, () => { label.hidden = true; });
  }
}
