import { art, dayLabel } from './library.js';
import { recordings } from './recordings.js';
import { fileUrl } from './catalog.js';
import { clock, escape as e } from './transport.js';
import { icon } from '../icons.js';

// Real openings from published episodes. The bounds come from the same measured
// chapters as the daily player. Never request a generation or change its voice.
export const examples = ['2026-12-21', '2026-12-19', '2026-12-18']
  .filter(date => recordings[date]?.intro > 0);

function playLabel(seconds) {
  return icon('play', 14) + clock(seconds);
}

export function excerptShelf() {
  if (!examples.length) return '';
  return `<section class="opening-shelf" aria-labelledby="opening-title">
    <div class="opening-head"><h3 id="opening-title">听听晨报的开场</h3><span>选个话题，换个角度接着聊</span></div>
    <div class="opening-grid">
      ${examples.map(date => {
        const { title, intro } = recordings[date];
        return `<div class="opening">
          ${art(date)}
          <div>
            <p>${dayLabel(date)}</p>
            <h4>${e(title)}</h4>
            <div class="opening-actions">
              <button type="button" data-clip="${date}" aria-pressed="false" aria-label="试听《${e(title)}》开场，${Math.round(intro)} 秒">${playLabel(intro)}</button>
              <button type="button" data-take-topic="${date}" aria-label="用作选题，${e(title)}">用作选题 ${icon('arrow', 15)}</button>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
    <p class="topic-error" role="status" data-opening-error></p>
  </section>`;
}

export function attachExcerpts(form, origin, stopOthers, fill) {
  const message = form.querySelector?.('[data-opening-error]');
  let preview;
  function stop() {
    if (!preview) return;
    const { audio, button, intro, name } = preview;
    preview = null;
    audio.onended = audio.ontimeupdate = audio.onplaying = audio.onwaiting = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    button.removeAttribute('aria-busy');
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = playLabel(intro);
  }
  for (const button of form.querySelectorAll('[data-clip]')) {
    button.onclick = async () => {
      if (preview?.button === button) return stop();
      stopOthers();
      const date = button.dataset.clip;
      const { intro, title } = recordings[date];
      const audio = new Audio(fileUrl(`/digest/${date}/podcast.mp3`, origin));
      preview = { button, audio, intro, name: button.getAttribute('aria-label') };
      if (message) message.textContent = '';
      button.setAttribute('aria-pressed', 'true');
      button.setAttribute('aria-label', `停止试听，${title}`);
      function fail() {
        if (preview?.audio !== audio) return;
        stop();
        if (message) message.textContent = '这段开场暂时无法播放。可以换一段试听，或直接选用题目。';
      }
      function update() {
        if (preview?.audio !== audio) return;
        if (audio.currentTime >= intro) return stop();
        button.setAttribute('aria-busy', 'false');
        button.innerHTML = `<i aria-hidden="true"></i>${clock(intro - audio.currentTime)}`;
      }
      function waiting() {
        if (preview?.audio !== audio) return;
        button.setAttribute('aria-busy', 'true');
        button.textContent = '加载中';
      }
      audio.ontimeupdate = audio.onplaying = update;
      audio.onwaiting = waiting;
      audio.onended = () => { if (preview?.audio === audio) stop(); };
      audio.onerror = fail;
      waiting();
      try { await audio.play(); } catch { fail(); }
    };
  }
  for (const button of form.querySelectorAll('[data-take-topic]')) {
    button.onclick = () => {
      stopOthers();
      if (message) message.textContent = '';
      fill(recordings[button.dataset.takeTopic].title);
    };
  }
  return stop;
}
