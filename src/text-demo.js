import { footballLane, groundedReply, initialReplyText } from '../runtime/agent/grounded-replies.mjs';

const customerChoices = ['家庭宽带有什么套餐？', '我的宽带一直断线', '本月账单怎么查？', '帮我转人工'];
const footballChoices = [
  ['先回防', '就地反抢', '和队友沟通'],
  ['传给队友', '自己射门'],
  ['先稳住防线', '向前突破', '冷静控制节奏'],
  ['主动进攻', '稳住比分'],
  ['保持冷静', '和队友配合', '继续寻找射门机会'],
];

export function startTextDemo(scenario) {
  if (scenario === 'football') {
    return {
      answers: [], choices: footballChoices[0], text: initialReplyText(scenario, 'zh'),
      note: '每次回答最多记一次选择。回答不明确时保留当前题目。',
    };
  }
  return {
    choices: customerChoices, text: '你好，我是小岚。想问套餐、账单，还是宽带故障？',
    note: '公开规则可以直接回答。涉及账户或当地资费时，需要先核验。',
  };
}

function customerReply(session, text) {
  if (/转人工|人工客服|找人工|真人客服/.test(text) && !/不(?:用|要|想)?转人工/.test(text)) {
    return {
      id: 'carrier.handoff', text: '已记录转人工请求，这一轮咨询到这里结束。',
      note: '在本页保留咨询内容与转接意图。演示不会接通真实坐席。', done: true,
    };
  }
  if (session.id === 'carrier.broadband_offline' && /^(?:是|亮|闪|一直|光猫|光信号灯|显示|的|在|着|有)*(红|绿)[色灯的闪着。！!]*$/.test(text)) {
    return {
      id: 'carrier.signal',
      text: text.includes('红') ? '光信号灯亮红时，建议通过运营商报修。可以告诉客服亮灯情况和断线时间，先不要恢复出厂设置。'
        : '光信号灯是绿色的。请分别试一下手机和电脑，如果两台设备都无法联网，建议联系运营商进一步排查。',
      note: '根据刚才的指示灯状态给出下一步建议。这里无法远程诊断或提交工单。',
    };
  }
  if (session.id === 'carrier.bill_breakdown' && /^(?:是)?(?:套餐外(?:费用)?|一次性扣费|套餐月费|月费)[。！!]?$/.test(text)) {
    return {
      id: 'carrier.detail', text: '请在该项下核对扣费时间、服务名称和金额。如果不认识这笔费用，建议联系人工客服复核。',
      note: '仅引导查账，不收集手机号或账户资料。',
    };
  }
  const match = groundedReply({ scenario: 'carrier', language: 'zh', turns: [text] });
  if (match) return { ...match, note: '命中公开规则，先给出自查步骤。具体费用和账户信息需要业务系统确认。' };
  if (session.id === 'carrier.coverage' && /电信|联通|移动|广电/.test(text)) {
    return {
      id: 'carrier.verify', text: '请通过运营商的官方渠道核对当地在售套餐。需要我记录转人工的请求吗？',
      note: '已收到运营商信息，演示无法读取当地业务系统。',
    };
  }
  if (/套餐|宽带.*(?:价格|钱|收费|资费)|多少钱/.test(text)) {
    return {
      id: 'carrier.coverage', text: '具体套餐和价格要查当地运营商的业务系统。你想办哪个运营商、哪个城市的宽带？',
      note: '先补齐地区和运营商。缺少实时资费时，避免猜测报价。',
    };
  }
  return {
    id: 'carrier.clarify', text: '这个问题暂时超出了演示范围。可以试试宽带排障、套餐和账单，也可以说“转人工”。',
    note: '没有匹配到单一规则。说明能力范围，保留人工服务入口。',
  };
}

export function submitTextTurn(scenario, session, input) {
  const text = input.trim();
  if (!text || session.done) return session;
  if (scenario === 'carrier') {
    const reply = customerReply(session, text);
    return { ...reply, choices: reply.done ? [] : customerChoices };
  }
  const turns = [...session.answers.map(answer => answer.text), text];
  const reply = groundedReply({ scenario, language: 'zh', turns });
  if (/^(?:退出|结束|停止|不测了)[。！？! ]*$/.test(text) || reply?.id === 'football.declined') {
    return { ...session, id: 'football.declined', done: true, choices: [], text: '测试已结束，谢谢参与。', note: '本次提前退出，不生成测试结果。' };
  }
  const lane = footballLane(text);
  if (!reply || !lane) {
    return { ...session, note: '这次没有计分。请说一个具体动作，或从下方选择。' };
  }
  const answers = [...session.answers, { text, label: lane.label }];
  const done = reply.id === 'football.result';
  return {
    ...reply, done, answers, choices: footballChoices[answers.length] || [],
    note: done ? '同分时保留两种风格。非官方测试，仅供娱乐，不能用于心理诊断。' :
      `这次归入“${lane.label}”。即使同时提到多个动作，也只计一次。`,
  };
}

export function reviseFootballAnswer(session) {
  if (!session.answers?.length || session.id === 'football.declined') return session;
  const previous = session.answers.slice(0, -1).reduce(
    (state, answer) => submitTextTurn('football', state, answer.text),
    startTextDemo('football'),
  );
  return { ...previous, note: '上一次选择已撤回。重新回答后，按新选择计分。' };
}

export function textDemoView({ scenario, session, notice, messages, portrait, escape }) {
  const football = Boolean(session.answers);
  const progress = football ? `已答 ${session.answers.length} / 5 题` : '本机规则演示';
  const choices = session.choices.map(choice =>
    `<button type="button" data-voice-sample="${escape(choice)}">${escape(choice)}</button>`).join('');
  const results = session.answers?.map(({ text, label }) =>
    `<li><div><span>${escape(text)}</span><b>${label}</b></div></li>`).join('');
  return `<div class="text-demo-grid">
    <section class="dialogue-stage" aria-label="模拟文字对话">
      <div class="text-demo-status"><span class="access-badge">文字模拟</span><span>${progress}</span></div>
      <div class="demo-reply" role="status" aria-live="polite" tabindex="-1">
        <img ${portrait} alt="">
        <div><h2>${escape(scenario.agentName)}</h2><p>${escape(session.text)}</p></div>
      </div>
      ${session.done ? '' : `<div class="demo-choices">${choices}</div>
        <form class="demo-input">
          <input id="voice-input" type="text" autocomplete="off" maxlength="360" aria-label="${football ? '你的回答' : '你的问题'}" placeholder="${football ? '也可以自己回答' : '也可以输入问题'}" required>
          <button type="submit" data-voice-send>发送</button>
        </form>`}
      <div class="demo-tools">
        ${session.answers?.length && session.id !== 'football.declined' ? '<button type="button" data-voice-revise>改选上一题</button>' : ''}
        <button type="button" data-voice-restart>重新开始</button>
        ${!session.done && football ? '<button type="button" data-voice-exit>退出测试</button>' : ''}
        ${'speechSynthesis' in window ? '<button type="button" data-voice-read>朗读回复</button>' : ''}
      </div>
    </section>
    <aside class="demo-rationale"><h2>${session.id === 'football.result' ? '五轮计分依据' : '这一步为什么这样处理'}</h2>
      <p role="status">${escape(session.note)}</p>
      ${results ? `<ol class="demo-answers">${results}</ol>` : ''}
      <p class="demo-scope">${escape(notice)}</p>
      ${messages ? `<details class="text-history" data-detail-key="text-history"><summary>查看完整对话</summary>${messages}</details>` : ''}
    </aside>
  </div>`;
}
