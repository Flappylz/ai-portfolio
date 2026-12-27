import { asset } from '../template.js';
import { icon } from '../icons.js';
import { demoReturn } from '../site-frame.js';
import { dialogueModels, dialogueName } from '../../runtime/agent/voice-profile.mjs';
import { maxMessage } from '../../runtime/agent/companion-profile.mjs';
import { gestures } from './motion.js';

export const starters = [
  ['陪我练面试', '你来当面试官吧。请先问我一道 AI 产品经理面试题。'],
  ['聊点轻松的', '今天终于忙完了。想做件十分钟就能开心起来的小事，你会选什么？'],
];

export function companionView(project, flow) {
  return `<section class="section-pad companion-stage" aria-labelledby="xm-title">
    ${demoReturn(project.id, project.productTitle, '', flow === 'motion' ? 'motion' : 'call')}
    <header class="xm-heading">
      <h1 class="portfolio-page-title" id="xm-title">${project.productTitle}</h1>
      <label><span>对话模型</span>
        <select data-xm-model>${dialogueModels.map(id => `<option value="${id}">${dialogueName(id)}</option>`).join('')}</select>
      </label>
    </header>
    <div class="xm-layout">
      <div class="xm-portrait">
        <div class="xm-frame">
          <img class="xm-poster" src="${asset('assets/xiaoguan/poster.webp?v=hd1')}" width="768" height="1024" fetchpriority="high" alt="">
          <canvas data-xm-screen width="768" height="1024" role="img" aria-label="小关，跟着语音改变表情的 AI 数字人"></canvas>
          <span class="xm-loading" aria-hidden="true">正在加载画面…</span>
          <p data-xm-caption hidden></p>
          <div class="xm-overlay">
            <span class="xm-badge">AI 数字人</span>
            <button type="button" data-expand-field="companion" aria-label="沉浸模式" aria-pressed="false"></button>
            <button type="button" data-xm-motion aria-label="暂停画面" title="暂停画面">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="4" y="3" width="3" height="12" rx="1"/><rect x="11" y="3" width="3" height="12" rx="1"/></svg>
            </button>
          </div>
        </div>
        <div class="xm-gestures" role="group" aria-label="点一下让小关做动作">
          ${Object.entries(gestures).map(([name, label]) => `<button type="button" data-pose="${name}">${label}</button>`).join('')}
        </div>
        <div class="xm-recovery">
          <p data-xm-video-error role="status" hidden></p>
          <button type="button" class="text-link" data-xm-reload hidden>重新加载画面</button>
        </div>
      </div>
      <section class="xm-conversation" aria-label="和小关对话">
        <div class="xm-top">
          <p role="status" data-xm-status>麦克风已关闭</p>
          <time data-xm-time hidden></time>
          <button data-xm-end hidden>${icon('call', 16)}<span data-xm-end-label>结束通话</span></button>
        </div>
        <div class="xm-center">
          <div data-xm-start>
            <h2>今天想聊点什么？</h2>
            <p>点选话题就能发送。你也可以开麦或打字，小关会用语音回答。</p>
            <div class="xm-starters">
              ${starters.map(([name, text], i) => `<button data-starter="${i}"><span>${name}<span class="xm-example">${text}</span></span> ${icon('arrow', 16)}</button>`).join('')}
            </div>
            <p class="xm-tip" id="xm-mic-hint">关麦只关闭你的声音。想让小关停下，可以开麦插话或点「打断小关」。</p>
          </div>
          <div data-xm-log role="log" aria-label="本次对话" tabindex="0" hidden></div>
        </div>
        <div class="xm-commands" role="group" aria-label="开麦或打字" aria-describedby="xm-privacy">
          <p role="status" data-xm-notice hidden></p>
          <button class="button" data-xm-play hidden>${icon('speaker')} 允许播放声音</button>
          <div class="xm-talk">
            <button class="button primary" aria-describedby="xm-mic-hint" data-xm-mic>${icon('mic')} 开麦聊天</button>
            <button class="button" data-xm-stop hidden>打断小关</button>
          </div>
          <form class="companion-input-row" data-xm-form>
            <input data-xm-input aria-label="给小关发消息" type="text" placeholder="给小关发句话…" autocomplete="off" maxlength="${maxMessage}" enterkeyhint="send">
            <button type="submit" disabled>发送 ${icon('arrow', 16)}</button>
          </form>
        </div>
      </section>
    </div>
    <div class="xm-info">
      <p id="xm-privacy">每次最多 3 分钟。对话会发送到云端处理，请勿输入个人隐私。本站不使用摄像头。</p>
      <span data-xm-rate></span>
      <span data-xm-active></span>
    </div>
  </section>`;
}
