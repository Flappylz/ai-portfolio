import { esc } from './template.js';
import { icon } from './icons.js';

const architecture = [
  '浏览器麦克风或文字', 'LiveKit WebRTC 房间', '语音识别与停顿检测', '快模型即时应答',
  '慢模型并行核验', '查询知识库或调用工具', 'ElevenLabs 流式合成', '字幕、指标与会话记录',
];

const sequence = [
  ['建立会话', '浏览器', 'LiveKit', '房间连接状态和会话编号'],
  ['上行音频', '浏览器', '语音识别', '检测到用户开口，开始输出转写'],
  ['识别意图', '语音识别', '快模型', '本轮要处理的请求和需要追问的信息'],
  ['检索与核验', '快模型', '知识库和慢模型', '命中的规则、适用条件和风险'],
  ['流式播报', '语音助手', 'ElevenLabs', '开始合成到返回第一段音频的时间'],
  ['下行播放', '语音合成', '浏览器', '字幕与播放进度，用户打断后是否停播'],
  ['收尾归档', '语音助手', '会话记录', '对话内容、耗时和结束原因'],
];
const number = index => String(index + 1).padStart(2, '0');

export function voiceDetails({ scenario, fastModel, asrModel, ttsModel, transport, micStatus, session }) {
  const trace = session?.traceId || session?.sessionId;
  const fields = [
    ['对话模型', fastModel, '即时应答'], ['语音识别', asrModel, '把语音转成文字'], ['语音合成', ttsModel, '分段生成播报'],
    ['音频传输', 'LiveKit WebRTC', '浏览器与语音房间'], ['通话状态', transport, micStatus],
    ['会话编号', trace || '尚未建立', trace ? '用于核对本次记录' : '通话开始后生成']
  ];
  const boundary = scenario.direction === 'outbound'
    ? '来电只在这个页面内模拟，不会拨打电话。五轮结果用于解释当场的选择，不作心理测评。'
    : '演示不接通真实坐席，也不访问个人账户。涉及账单和套餐价格时，请以运营商核验结果为准。';
  return `<details class="voice-detail-pages" id="voice-details" data-detail-key="technical">
    <summary>技术架构与场景规则</summary>
    <article class="voice-detail-page">
      <h2>实时语音链路</h2>
      <ol class="detail-flow">${architecture.map((name, i) =>
        `<li><b>${number(i)}</b><span>${name}</span></li>`).join('')}</ol>
      <section class="sequence-block" aria-labelledby="sequence-title">
        <h3 id="sequence-title">通话各阶段怎样核对</h3>
        <div class="sequence-lanes" aria-hidden="true"><span>步骤</span><span>事件</span><span>传递路径</span><span>核对内容</span></div>
        <ol>${sequence.map(([name, from, to, evidence], i) => `<li class="sequence-row">
          <b>${number(i)}</b><strong>${name}</strong>
          <span class="sequence-path">${from}<span class="sr-only">到</span>${icon('arrow',16)}${to}</span>
          <span class="sequence-evidence">${evidence}</span>
        </li>`).join('')}</ol>
      </section>
      <h3>模型与会话状态</h3>
      <dl class="detail-evidence-grid">${fields.map(([label, value, note]) =>
        `<div><dt>${label}</dt><dd>${esc(value)}</dd><dd>${esc(note)}</dd></div>`).join('')}</dl>
    </article>
    <article class="voice-detail-page">
      <h2>场景规则和使用范围</h2>
      <div class="detail-two-col">
        <section><h3>业务流程</h3>
          <ol class="business-flow">${scenario.workflow.map((step, i) =>
            `<li><b>${number(i)}</b><span>${esc(step)}</span></li>`).join('')}</ol>
        </section>
        <section><h3>知识库</h3>
          <ul class="detail-knowledge">${scenario.knowledge.map(([name, detail]) =>
            `<li><b>${esc(name)}</b><small>${esc(detail)}</small></li>`).join('')}</ul>
        </section>
      </div>
      <div class="detail-boundary"><span>演示范围</span><p>${boundary}语音服务不可用时，可以继续用文字体验。</p></div>
    </article>
  </details>`;
}
