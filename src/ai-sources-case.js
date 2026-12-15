import { attachTransport, clock, sourceOrigin, transport } from './sources/transport.js';

// The portfolio stays on one published episode while the player updates daily.
export const episodeDate = '2026-12-15';
const label = '12 月 15 日晨报';
const duration = 455.25;
const samples = [87, 85, 69, 73, 94, 81, 76, 72, 78, 92, 91, 78, 77, 84, 82, 74, 78, 99, 79, 72, 78, 69, 79, 95, 97, 80, 80, 68, 69, 97, 80, 79, 95, 83, 75, 80, 72, 78, 73, 95, 86, 68, 73, 76, 82, 74, 83, 90, 74, 77, 75, 73, 82, 94, 74, 72, 71, 81, 82, 71, 95, 95, 85, 94]; // RMS in 64 equal windows of the public MP3.
const topics = [
  [27.5, '客服回复与解决率'],
  [118.76, '从演示到交付'],
  [226.81, '报价与收入'],
  [331.77, '复盘方法'],
  [426.93, '三项行动'],
];

const issue = `${sourceOrigin}/digest/${episodeDate}/`;

export function aiSourcesCaseView(item, sections, asset) {

  return `<section class="case-proof episode-listen" aria-labelledby="episode-title">
      <h2 id="episode-title">试听 2026 年 ${label}</h2>
      <p>客服 20 秒就回复，问题解决了吗？这期节目长 7 分 35 秒。点击话题可直接试听。要核对原话，打开节目，展开「原始来源」即可查看原片。</p>
      ${transport(issue + 'podcast.mp3?v=chat1', label, duration)}
      <div class="episode-chapters" role="group" aria-label="按话题播放">
        ${topics.map(([offset, title]) =>
          `<button type="button" data-episode-offset="${offset}">${clock(offset)}　${title}</button>`).join('')}
      </div>
      <div class="case-card-actions">
        <a class="text-link" href="${issue}deck.pdf" target="_blank" rel="noopener noreferrer">查看本期 PDF ↗</a>
        <a class="text-link" href="${issue}deck.pptx" target="_blank" rel="noopener noreferrer">获取 PPTX ↗</a>
        <a class="text-link" href="${item.route}/daily/${episodeDate}?view=transcript">阅读播客稿 →</a>
      </div>
    </section>
    <section class="case-proof topic-case" aria-labelledby="topic-case-title">
      <h2 id="topic-case-title">想听自己的问题？</h2>
      <p>试试“AI 客服回复变快了，怎么知道问题真的解决了？”选一组声音，就能生成约一分钟的双人对话。你可以点一句话回听，也可以下载 MP3。</p>
      <p>晨报有可核对的原片。自选话题由 AI 即时编写，单独播放，不混入晨报和公开节目库。</p>
      <a class="text-link" href="${item.route}/topic">输入主题生成播客 →</a>
    </section>
    ${sections}
    <details class="case-technical" id="episode-record">
      <summary>本期的制作记录与原始来源</summary>
      <p>GPT-6.2 Sol 生成编辑稿和对话稿，两位 AI 主播用 Eleven v4 Turbo 分 10 段录制 29 轮对话，按每次换人的实际时间对齐字幕和 6 个章节。</p>
      <p>本期收录 11 条 YouTube 视频和 1 条哔哩哔哩视频。与上一期相比，新增 8 条，重合 4 条。</p>
      <div class="case-card-actions">
        <a class="text-link" href="https://www.youtube.com/watch?v=asPA1ke_c8c" target="_blank" rel="noopener noreferrer">Lenny’s Podcast · Jeff Patton 谈产品决策 ↗</a>
        <a class="text-link" href="https://www.bilibili.com/video/BV1dACXzAEDV" target="_blank" rel="noopener noreferrer">同济子豪兄 · 25 个硬件创客项目 ↗</a>
        <a class="text-link" href="${issue}sources.csv" target="_blank" rel="noopener noreferrer">完整来源清单 ↗</a>
        <a class="text-link" href="${asset('evidence/ai-sources/snapshot.json')}" download>下载数据快照 ↓</a>
        <a class="text-link" href="${item.route}">浏览日更节目目录 →</a>
      </div>
    </details>
  `;
}

let active;
export function stopAiSourcesAudio() {
  active?.destroy();
  active = null;
}

export function episodePreview() {
  // Show the RMS contour relative to a quiet passage, so peaks remain legible on a phone.
  const wave = `<span class="episode-wave" aria-hidden="true">${samples.map(value =>
    `<i style="height:${Math.max(5, (value - 66) * 2.45)}%"></i>`).join('')}</span>`;
  return transport(issue + 'podcast.mp3?v=chat1', label + '试听', duration, wave);
}

export function bindEpisode(root) {
  if (!root.querySelector('[data-ai-sources-audio]')) return;
  const chapters = [...root.querySelectorAll('[data-episode-offset]')];
  active = attachTransport(root, time => {
    const current = chapters.findLast(chapter => Number(chapter.dataset.episodeOffset) <= time);
    for (const chapter of chapters) {
      if (chapter === current) chapter.setAttribute('aria-current', 'true');
      else chapter.removeAttribute('aria-current');
    }
  });
  chapters.forEach(chapter => chapter.addEventListener('click', () => active.play(+chapter.dataset.episodeOffset)));
}
