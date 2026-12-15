// The portfolio stays on one published episode while the player updates daily.
export const episodeDate = '2026-12-15';
const label = '12 月 15 日晨报';
const duration = 408.74;
const samples = [95, 87, 91, 93, 81, 98, 85, 83, 93, 85, 84, 84, 88, 72, 86, 89, 74, 77, 95, 78, 98, 84, 78, 70, 67, 80, 89, 86, 80, 78, 85, 86, 69, 89, 90, 83, 79, 91, 82, 77, 68, 83, 86, 84, 72, 92, 79, 74, 83, 83, 85, 87, 91, 78, 82, 88, 79, 79, 78, 83, 72, 88, 83, 78]; // RMS in 64 equal windows of the public MP3.
const topics = [
  [25.8, '客服回复与解决率'],
  [107, '从演示到交付'],
  [205.14, '报价与收入'],
  [297.6, '复盘方法'],
  [380.92, '三项行动'],
];

function issueUrl(item) {
  return new URL(`digest/${episodeDate}/`, item.route).href;
}

export function aiSourcesCaseView(item, sections, asset) {
  const issue = issueUrl(item);
  return `<section class="case-proof episode-listen" aria-labelledby="episode-title">
      <h2 id="episode-title">试听 2026 年 ${label}</h2>
      <p>客服 20 秒就回复，问题解决了吗？这期节目长 6 分 49 秒。点击话题可直接试听，也可以按讲稿末尾的链接核对原话。</p>
      <audio controls preload="none" src="${issue}podcast.mp3" data-ai-sources-audio
        aria-label="2026 年 ${label}"></audio>
      <span role="status" class="episode-feedback"></span>
      <div class="episode-chapters" role="group" aria-label="按话题播放">
        ${topics.map(([offset, title]) =>
          `<button type="button" data-episode-offset="${offset}">${clock(offset)}　${title}</button>`).join('')}
      </div>
      <div class="case-card-actions">
        <a class="text-link" href="${issue}deck.pdf" target="_blank" rel="noopener noreferrer">查看本期 PDF ↗</a>
        <a class="text-link" href="${issue}deck.pptx" target="_blank" rel="noopener noreferrer">获取 PPTX ↗</a>
        <a class="text-link" href="${issue}script.md" target="_blank" rel="noopener noreferrer">阅读播客稿 ↗</a>
      </div>
    </section>
    ${sections}
    <details class="case-technical">
      <summary>本期的制作记录与原始来源</summary>
      <p>GPT-6.2 Sol 生成编辑稿和对话稿，ElevenLabs Eleven v4 合成双人播客。29 轮对话分别录制，再按实测时间对齐字幕和 6 个章节。</p>
      <p>本期收录 11 条 YouTube 视频和 1 条哔哩哔哩视频。与上一期相比，新增 8 条，重合 4 条。</p>
      <div class="case-card-actions">
        <a class="text-link" href="https://www.youtube.com/watch?v=asPA1ke_c8c" target="_blank" rel="noopener noreferrer">Lenny’s Podcast · Jeff Patton 谈产品决策 ↗</a>
        <a class="text-link" href="https://www.bilibili.com/video/BV1dACXzAEDV" target="_blank" rel="noopener noreferrer">同济子豪兄 · 25 个硬件创客项目 ↗</a>
        <a class="text-link" href="${issue}sources.csv" target="_blank" rel="noopener noreferrer">完整来源清单 ↗</a>
        <a class="text-link" href="${asset('evidence/ai-sources/snapshot.json')}" download>下载数据快照 ↓</a>
        <a class="text-link" href="${item.route}" target="_blank" rel="noopener noreferrer">浏览日更节目目录 ↗</a>
      </div>
    </details>
  `;
}

export function stopAiSourcesAudio() {
  document.querySelector('[data-ai-sources-audio]')?.pause();
}

export function episodePreview(item) {
  const issue = issueUrl(item);
  return `<div class="episode-preview">
    <div class="episode-meta"><span>${episodeDate.replaceAll('-', '.')} · 晨报</span><span data-audio-time>00:00 / ${clock(duration)}</span></div>
    <button type="button" class="episode-toggle" aria-label="播放 ${label}" data-episode-toggle>
      <span class="play-symbol" aria-hidden="true"></span>
      <span class="episode-wave" aria-hidden="true">${samples.map(value => `<i style="height:${value}%"></i>`).join('')}</span>
    </button>
    <audio preload="none" data-ai-sources-audio src="${issue}podcast.mp3"></audio>
    <span role="status" class="episode-feedback"></span>
  </div>`;
}

function clock(seconds) {
  const time = Math.round(seconds);
  return [Math.floor(time / 60), time % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function bindEpisode(root) {
  const audio = root.querySelector('[data-ai-sources-audio]');
  if (!audio) return;
  const button = root.querySelector('[data-episode-toggle]');
  const feedback = root.querySelector('.episode-feedback');
  const bars = root.querySelectorAll('.episode-wave i');
  const time = root.querySelector('[data-audio-time]');
  function error() {
    if (audio.isConnected) feedback.textContent = '暂时无法播放，请重试或查看本期讲稿。';
  }
  async function play() {
    feedback.textContent = '';
    if (audio.error) audio.load();
    try { await audio.play(); }
    catch (reason) { if (reason.name !== 'AbortError') error(); }
  }
  audio.addEventListener('error', error);
  root.querySelectorAll('[data-episode-offset]').forEach(chapter => {
    chapter.addEventListener('click', () => {
      audio.currentTime = Number(chapter.dataset.episodeOffset);
      void play();
    });
  });
  if (!button) return;
  button.addEventListener('click', () => audio.paused ? void play() : audio.pause());
  function showState() {
    const playing = !audio.paused;
    button.classList.toggle('playing', playing);
    button.setAttribute('aria-label', (playing ? '暂停' : '播放') + ' ' + label);
  }
  audio.addEventListener('play', showState);
  audio.addEventListener('pause', showState);
  audio.addEventListener('timeupdate', () => {
    if (!Number.isFinite(audio.duration)) return;
    const progress = audio.currentTime / audio.duration;
    time.textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration);
    bars.forEach((bar, index) => bar.classList.toggle('elapsed', index / bars.length < progress));
  });
}
