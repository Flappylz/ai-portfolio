import { attachTransport, clock, sourceOrigin, transport } from './sources/transport.js';

// The portfolio stays on one published episode while the player updates daily.
export const episodeDate = '2026-12-15';
const label = '12 月 15 日晨报';
const duration = 455.25;
const samples = [87, 85, 69, 73, 94, 81, 76, 72, 78, 92, 91, 78, 77, 84, 82, 74, 78, 99, 79, 72, 78, 69, 79, 95, 97, 80, 80, 68, 69, 97, 80, 79, 95, 83, 75, 80, 72, 78, 73, 95, 86, 68, 73, 76, 82, 74, 83, 90, 74, 77, 75, 73, 82, 94, 74, 72, 71, 81, 82, 71, 95, 95, 85, 94]; // RMS in 64 equal windows of the public MP3.
const topics = [
  [27.5, '客服回得快就够了吗？'],
  [118.76, '同事能独立用这个工具吗？'],
  [226.81, '一笔订单能推算全年收入吗？'],
  [331.77, '遮住走势图的后半段'],
  [426.93, '今天可以试的三件事'],
];

const issue = `${sourceOrigin}/digest/${episodeDate}/`;

export function aiSourcesCaseView(item, sections, asset) {
  return `<section class="case-proof episode-listen" aria-labelledby="episode-title">
      <h2 id="episode-title">试听 2026 年 ${label}</h2>
      <p>假设顾客原来要等 2 分钟才收到回复，现在只等 20 秒。怎么知道客服有没有解决问题？本期共 7 分 35 秒。选一个话题，就能从那段对话开始听。</p>
      ${transport(issue + 'podcast.mp3?v=chat1', label, duration)}
      <div class="episode-chapters" role="group" aria-label="按话题播放">
        ${topics.map(([offset, title]) =>
          `<button type="button" data-episode-offset="${offset}"><span>${clock(offset)}</span> ${title}</button>`).join('')}
      </div>
      <div class="case-card-actions">
        <a class="text-link" href="${issue}deck.pdf" target="_blank" rel="noopener noreferrer">查看幻灯片（PDF）↗</a>
        <a class="text-link" href="${issue}deck.pptx" target="_blank" rel="noopener noreferrer">下载幻灯片（PPTX）↗</a>
        <a class="text-link" href="${item.route}/daily/${episodeDate}?view=transcript">边听边读讲稿 →</a>
      </div>
    </section>
    <section class="case-proof topic-case" aria-labelledby="topic-case-title">
      <h2 id="topic-case-title">把你的问题做成一期播客</h2>
      <p>试着问「AI 客服什么时候该转人工？」你可以先试听两组主播的声音，选一组生成播客。听到一半可以回到录音室，点「继续听」接上。最近三期会保留到你刷新或离开这个应用，想留下来可先下载 MP3。</p>
      <p>晨报引用的视频可以在「原始来源」里查看。自选主题的播客由 AI 即时生成，不附来源，请自行核实重要信息。你的节目不会加入公开节目库。</p>
      <a class="text-link" href="${item.route}/topic">输入主题生成播客 →</a>
    </section>
    ${sections}
    <details class="case-technical" id="episode-record">
      <summary>这期晨报是怎么做的？</summary>
      <p>GPT-6.2 Sol 起草简报和讲稿，Eleven v4 Turbo 为两位主播配音。两人共发言 29 次，音频分 10 段合成。字幕和 6 个章节都按录音中每次发言的起点标注。</p>
      <p>本期收录了 12 条视频，11 条来自 YouTube，1 条来自哔哩哔哩。其中 8 条是新收录的，另 4 条上一期也收录过。</p>
      <div class="case-card-actions">
        <a class="text-link" href="https://www.youtube.com/watch?v=asPA1ke_c8c" target="_blank" rel="noopener noreferrer">Lenny’s Podcast · Jeff Patton 谈产品决策 ↗</a>
        <a class="text-link" href="https://www.bilibili.com/video/BV1dACXzAEDV" target="_blank" rel="noopener noreferrer">同济子豪兄 · 25 个硬件创客项目 ↗</a>
        <a class="text-link" href="${issue}sources.csv" target="_blank" rel="noopener noreferrer">查看全部来源（CSV）↗</a>
        <a class="text-link" href="${asset('evidence/ai-sources/snapshot.json')}" download>下载本期数据（JSON）↓</a>
        <a class="text-link" href="${item.route}">收听最新晨报 →</a>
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
  const player = attachTransport(root, time => {
    const current = chapters.findLast(chapter => Number(chapter.dataset.episodeOffset) <= time);
    for (const chapter of chapters) {
      if (chapter === current) chapter.setAttribute('aria-current', 'true');
      else chapter.removeAttribute('aria-current');
    }
  });
  active = player;
  chapters.forEach(chapter => chapter.addEventListener('click', () => player.play(+chapter.dataset.episodeOffset)));
}
