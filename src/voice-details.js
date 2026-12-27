import { esc } from './template.js';
import { icon } from './icons.js';

const architecture = [
  '浏览器采集语音', 'LiveKit WebRTC 传输', '识别语音和停顿', '对话模型准备回答',
  '同时核对信息', '查资料或调用工具', 'ElevenLabs 合成语音', '显示字幕和通话记录',
];

const sequence = speaker => [
  ['建立会话', '浏览器', 'LiveKit', '通话是否接通，能否找到通话编号'],
  ['接收语音', '浏览器', '语音识别', '用户开口后，字幕是否及时出现'],
  ['理解问题', '语音识别', '对话模型', '用户想问什么，哪些细节需要追问'],
  ['查证信息', '对话模型', '知识库和核验模型', '找到了哪条规则，它是否适用于当前情况'],
  ['合成语音', speaker, 'ElevenLabs', '从开始合成到收到第一段音频用了多久'],
  ['播放回复', '语音合成', '浏览器', `字幕是否跟上声音，插话后 ${speaker} 是否停下`],
  ['结束通话', speaker, '通话记录', '双方说了什么，通话持续多久，为什么结束'],
];
const number = index => String(index + 1).padStart(2, '0');

export function voiceDetails({ scenario, fastModel, asrModel, ttsModel, transport, micStatus, session }) {
  const speaker = esc(scenario.speakerName || '语音助手');
  const trace = session?.traceId || session?.sessionId;
  const fields = [
    ['对话模型', fastModel, '理解问题并生成回复'], ['语音识别', asrModel, '把语音转成文字'], ['语音合成', ttsModel, '把回复读出来'],
    ['音频传输', 'LiveKit WebRTC', '连接浏览器和语音服务'], ['通话状态', transport, micStatus],
    ['会话编号', trace || '尚未建立', trace ? '可以用它查找这次通话' : '通话开始后生成']
  ];
  const boundary = scenario.direction === 'outbound'
    ? '网页只模拟教练来电，不会拨打电话。教练根据你在五道题中的选择总结球风，结果仅供娱乐。'
    : '演示不接通真实坐席，也无法查询你的账户。账单和套餐价格请向运营商核实。';
  return `<details class="voice-detail-pages" id="voice-details" data-detail-key="technical">
    <summary>技术架构与演示规则</summary>
    <article class="voice-detail-page">
      <h2>${speaker} 怎样听懂并回答问题</h2>
      <ol class="detail-flow">${architecture.map((name, i) =>
        `<li><b>${number(i)}</b><span>${name}</span></li>`).join('')}</ol>
      <section class="sequence-block" aria-labelledby="sequence-title">
        <h3 id="sequence-title">怎样检查一次通话</h3>
        <div class="sequence-lanes" aria-hidden="true"><span>步骤</span><span>事件</span><span>信息传递</span><span>核对内容</span></div>
        <ol>${sequence(speaker).map(([name, from, to, evidence], i) => `<li class="sequence-row">
          <b>${number(i)}</b><strong>${name}</strong>
          <span class="sequence-path">${from}<span class="sr-only">到</span>${icon('arrow',16)}${to}</span>
          <span class="sequence-evidence">${evidence}</span>
        </li>`).join('')}</ol>
      </section>
      <h3>本次通话的模型和连接状态</h3>
      <dl class="detail-evidence-grid">${fields.map(([label, value, note]) =>
        `<div><dt>${label}</dt><dd>${esc(value)}</dd><dd>${esc(note)}</dd></div>`).join('')}</dl>
    </article>
    <article class="voice-detail-page">
      <h2>演示流程和使用范围</h2>
      <div class="detail-two-col">
        <section><h3>通话流程</h3>
          <ol class="business-flow">${scenario.workflow.map((step, i) =>
            `<li><b>${number(i)}</b><span>${esc(step)}</span></li>`).join('')}</ol>
        </section>
        <section><h3>知识库</h3>
          <ul class="detail-knowledge">${scenario.knowledge.map(([name, detail]) =>
            `<li><b>${esc(name)}</b><small>${esc(detail)}</small></li>`).join('')}</ul>
        </section>
      </div>
      <div class="detail-boundary"><span>演示范围</span><p>${boundary}如果语音连不上，可以切换到文字体验。</p></div>
    </article>
  </details>`;
}
