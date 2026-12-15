import { icon } from './icons.js';
import { asset, esc } from './template.js';
import { footballLane, groundedReply, initialReplyText } from '../runtime/agent/grounded-replies.mjs';

const handoff = '帮我转人工';
const customerChoices = ['家庭宽带有什么套餐？', '我的宽带一直断线', '本月账单怎么查？', handoff];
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

const followUps = {
  'carrier.verify': [handoff, '暂时不用'],
  'carrier.broadband_offline': ['亮红灯', '亮绿灯', '看不清', handoff],
  'carrier.bill_breakdown': ['套餐月费', '套餐外费用', '一次性扣费', handoff],
};

function coverageReply(session, question) {
  const continuing = session.id === 'carrier.coverage';
  if (!continuing && !/套餐|宽带.*(?:价格|钱|收费|资费)/.test(question)) return;
  const provider = question.match(/(?:中国)?(电信|联通|移动|广电)/)?.[1];
  // A short city name is enough for this exercise. Never store an address,
  // echo a user-supplied location or claim to have checked a real tariff.
  const location = question
    .replace(/(?:中国)?(?:电信|联通|移动|广电)(?:用户)?/, '')
    .replace(/^(?:请问|我家在|我家|我在|我是|我的|我想查一下|想查|地区是|城市是|查一下)/, '')
    .replace(/的?(?:家用|家庭)?(?:宽带|套餐).*$/, '').replace(/[，,]/g, '');
  const region = /^[\u4e00-\u9fa5]{2,5}(?:市|县|省)?$/.test(location) &&
    !/怎么|什么|多少|资费|手机|想|价格|你好|不|天气|谢谢|账单|话费|流量|人工|好的|可以|需要|请问|办理|看看|咨询/.test(location);
  if (continuing && !region && !provider) return;
  const hasRegion = region || Boolean(session.hasRegion);
  const operator = provider || session.operator;
  if (hasRegion && operator) {
    return {
      id: 'carrier.verify', text: '请通过中国' + operator + '的官方渠道核对当地在售套餐和资费。需要我记录转人工的请求吗？',
      note: '已确认地区和运营商，演示无法读取当地业务系统。',
    };
  }
  return {
    id: 'carrier.coverage', hasRegion, operator,
    text: hasRegion ? '知道地区了。你想了解哪家运营商的宽带？'
      : operator ? '这家运营商的在售套餐因地区而异。你想了解哪个城市的宽带？'
        : '宽带套餐和价格因地区而异。你想了解哪个城市、哪家运营商的宽带？',
    choices: hasRegion ? ['中国移动', '中国联通', '中国电信', handoff]
      : operator ? ['北京', '上海', '成都', handoff] : ['北京联通', '上海移动', '成都电信', handoff],
    note: '只需提供城市和运营商。不要输入详细地址或账号。',
  };
}

function customerReply(session, input) {
  const text = input.replace(/[\s。？！?!]+/g, '');
  const declined = /(?:不(?:需要|用|想|要|必)?|别)(?:再|帮我|给我|麻烦你)?(?:接通|转接?|找|联系)?(?:人工|真人)(?:客服|服务)?/g;
  const question = text.replace(declined, '');
  const confirm = session.id === 'carrier.verify';
  if ((/^(?:嗯|好|好的|可以|行|麻烦了|对|是|是的|要|需要|请记录)$/.test(text) && confirm) ||
      /(?:^|[，,])(?:你好[，,]?)?(?:好[的啊]?[，,]?)?(?:请你?|麻烦你?|能否|可以|我想|我要|我需要|帮我|给我|帮忙)*(?:接通|转接?|找|联系)?(?:人工|真人)(?:客服|服务|坐席)?(?:吧|吗|可以吗|好吗|[，,]?谢谢)?$/.test(question)) {
    return {
      id: 'carrier.handoff', text: '已记录转人工请求，这一轮咨询到这里结束。',
      note: '在本页保留咨询内容与转接意图。演示不会接通真实坐席。', done: true,
    };
  }
  if ((confirm && /^(?:暂时|先)?(?:不用|不要|不了|不|不需要|算了)(?:了|谢谢)?$/.test(text)) ||
      (text !== question && /^(?:我|先|暂时|了|谢谢|[，,])*$/.test(question))) {
    return { id: 'carrier.declined', text: '好的，不转人工。还想了解套餐、账单，还是宽带故障？', note: '继续自助咨询，没有发起转接。' };
  }

  const clarify = {
    id: 'carrier.clarify', text: '这个问题暂时超出了演示范围。可以试试宽带排障、套餐和账单，也可以说“转人工”。',
    note: '没有匹配到单一规则。说明能力范围，保留人工服务入口。',
  };
  if (/(?:帮我|给我|现在|马上).{0,8}(?:办理|下单|充值|取消|销户)|余额|账号|投诉|另外|顺便|还有一个/.test(question)) return clarify;
  const signal = session.id === 'carrier.broadband_offline' || /光猫|光信号灯/.test(question);
  if (signal && !/账单|套餐|流量/.test(question)) {
    const lights = question.replace(/(?:不是|没有亮?|不亮|没亮)(?:亮|闪)?[红绿]色?灯?/g, '');
    const color = lights.match(/(?:^|[是亮闪示为在的个灯])([红绿])(?=色|灯|光|的|在|闪|$)/)?.[1];
    const ambiguous = (lights.includes('红') && lights.includes('绿')) ||
      /不确定|好像|看不清|不知道|灯不亮|没亮|如果|还是/.test(question);
    if (color && !ambiguous) {
      return {
        id: 'carrier.signal',
        text: color === '红' ? '光信号灯亮红时，建议通过运营商报修。可以告诉客服亮灯情况和断线时间，先不要恢复出厂设置。'
          : '光信号灯是绿色的。请分别试一下手机和电脑，如果两台设备都无法联网，建议联系运营商进一步排查。',
        note: '根据刚才的指示灯状态给出下一步建议。这里无法远程诊断或提交工单。',
      };
    }
    if (ambiguous || /[红绿]色?灯|灯不亮/.test(question)) {
      return {
        id: 'carrier.broadband_offline', text: '请只看光猫上标着「光信号」的那盏灯。分辨不清时可以联系运营商报修，不用重置设备。',
        choices: ['亮红灯', '亮绿灯', handoff],
        note: '灯光状态不明确，暂时无法判断故障原因。',
      };
    }
  }
  if (session.id === 'carrier.bill_breakdown' && /套餐外|一次性扣费|月费/.test(question) && !/宽带|流量|多少钱/.test(question)) {
    const detail = question.includes('套餐外') ? '请核对超出套餐的用量和计费标准。'
      : question.includes('一次性') ? '请核对这笔扣费的时间、服务名称和金额。' : '请核对本月套餐月费，看看是否有到期的优惠。';
    return {
      id: 'carrier.detail', text: detail + '如果仍有疑问，建议联系人工客服复核。',
      note: '仅引导查账，不收集手机号或账户资料。',
    };
  }
  // Keep the public rule set as the source of all fault, fee and usage guidance.
  const normalized = question
    .replace(/宽带(?:总是?|老是?|经常|一直|时不时)(?:断(?!线|网)|不稳定)/, '宽带断线')
    .replace(/查(?:询|一下|看)?(?:这个月|本月|上个月)?的?(?:账单|话费)|多扣了?钱|怎么多扣了|扣费明细/, '账单明细')
    .replace(/流量(?:不够用|用没了)/, '流量用完');
  const match = groundedReply({ scenario: 'carrier', language: 'zh', turns: [normalized] });
  if (match) return { ...match, note: '命中公开规则，先给出自查步骤。具体费用和账户信息需要业务系统确认。' };

  return coverageReply(session, question) || clarify;
}

// Resolve a shortcut against its own round. Keep the original input for the
// transcript and replay the resolved action when scoring or revising a round.
function footballAction(input, round) {
  const text = input.normalize('NFKC').replace(/\s+/g, '');
  const ordinal = text.match(/^(?:我)?(?:就)?(?:选(?:择)?)?(?:第)?([123一二三abc])(?:个|项|号|选项)?[吧。!]*$/i);
  if (ordinal) {
    const index = '123一二三abc'.indexOf(ordinal[1].toLowerCase()) % 3;
    return footballChoices[round]?.[index];
  }
  if (/不知道|不确定|不清楚|什么意思|怎么选|选哪个|或者|都可以|都行|吗[。!]*$|\?/.test(text)) return;
  // The live recognizer accepts 回房 as an ASR homophone. Typed input is literal.
  const positive = text.replace(/回房/g, '')
    .replace(/(?:不|没|别)(?:想|要|会|选择?|打算|愿意)?(?:先|自己|主动|就地|向前)?(?:把球)?(?:传球?给队友|给队友传球|[和跟]队友(?:沟通|配合|商量)|稳住(?:比分|防线)|传球|分球|回防|射门|突破|进攻|防守|配合|反抢|带球|沟通)/g, '')
    .replace(/(?:球队|队友)的?位置(?:比较|更)?好[时,]?|反击的?时(?:候)?/g, '');
  // A question listing alternatives is not a choice. For a sequence the first move counts.
  const [first, ...other] = positive.split('还是');
  if (footballLane(first) && other.some(item => footballLane(item))) return;
  return positive.split(/(?:然后|接着|再|之后|,|。|[和跟](?=队友))/).find(item => footballLane(item));
}

export function submitTextTurn(scenario, session, input) {
  const text = input.trim();
  if (!text || session.done) return session;
  if (scenario === 'carrier') {
    const reply = customerReply(session, text);
    return { ...reply, choices: reply.done ? [] : reply.choices || followUps[reply.id] || customerChoices };
  }
  const action = footballAction(text, session.answers.length);
  const declined = !action && groundedReply({ scenario, language: 'zh', turns: [text] })?.id === 'football.declined';
  if (declined || /^(?:我想|请|我要|我)?(?:退出|结束|停止|不测了|不想测了)(?:测试|答题|了|吧)?[。！？! ]*$/.test(text)) {
    return { ...session, id: 'football.declined', done: true, choices: [], text: '测试已结束，谢谢参与。', note: '本次提前退出，不生成测试结果。' };
  }
  const lane = action && footballLane(action);
  const turns = [...session.answers.map(answer => answer.action), action];
  const reply = lane && groundedReply({ scenario, language: 'zh', turns });
  if (!reply || reply.id === 'football.declined') {
    return { ...session, note: '这次没有计分。请说一个具体动作，或从下方选择。' };
  }
  const answers = [...session.answers, { text, action, label: lane.label }];
  const done = reply.id === 'football.result';
  return {
    ...reply, done, answers, choices: footballChoices[answers.length] || [],
    note: done ? '同分时保留两种风格。非官方测试，仅供娱乐，不能用于心理诊断。' :
      `这次归入“${lane.label}”。有先后顺序时，只记第一个动作。`,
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

const carrierSteps = {
  coverage: '核实套餐', verify: '确认需求', handoff: '已记录转接', declined: '继续自助咨询',
  clarify: '澄清问题', broadband_offline: '检查光信号', signal: '宽带排障',
  detail: '核对费用', bill_breakdown: '查询账单'
};

export function conversationHeading(scenario, writing) {
  const route = '#/apps/voice?scenario=' + scenario.id;
  const help = scenario.id === 'football' ? '做五次临场选择，看看你的比赛风格。' : '试试询价、排障或转人工，看客服如何回应。';
  return `<header class="demo-heading">
    <img class="demo-cover" alt="" width="76" height="76" src="${asset('assets/gallery/' + scenario.id + '.webp')}">
    <div><h1 class="portfolio-page-title">${esc(scenario.title)}</h1><p>${help}</p></div>
  </header>
  <nav class="tab-links conversation-tabs" aria-label="选择体验方式">
    <a href="${route}&amp;mode=text"${writing ? ' aria-current="page"' : ''}>${icon('chat')}文字体验</a>
    <a href="${route}" data-voice-return${writing ? '' : ' aria-current="page"'}>${icon('call')}语音通话</a>
  </nav>`;
}

export function textDemoView({ scenario, session, notice, messages }) {
  const football = Boolean(session.answers);
  const team = football ? '足球教练' : '运营商客服';
  const label = football ? (session.id === 'football.declined' ? '测试已结束' : session.done ? '你的比赛风格' : '第 ' + (session.answers.length + 1) + ' 题')
    : carrierSteps[session.id?.split('.')[1]] || '来电咨询';
  const progress = football ? '已答 ' + session.answers.length + ' / 5 题' : '本机规则演示';
  const choices = session.choices.map(choice =>
    `<button type="button" data-voice-sample="${esc(choice)}">${esc(choice)}</button>`).join('');
  const results = session.answers?.map(({ text, label }) =>
    `<li><span>${esc(text)}</span><b>${esc(label)}</b></li>`).join('');
  const history = messages.map((message, i) => {
    const user = message.role === 'user';
    const latest = i === messages.length - 1;
    return `<div class="turn${user ? ' user' : ''}${latest ? ' demo-reply' : ''}"${latest ? ' role="status" aria-live="polite" tabindex="-1"' : ''}>
      <span>${user ? '你' : esc(scenario.agentName.split(' · ')[0])}<time>${esc(message.time)}</time></span>
      <p>${esc(message.text)}</p>
    </div>`;
  }).join('');
  const bars = football ? `<div class="question-progress" aria-hidden="true">${Array.from({ length:5 }, (_,i) =>
    `<i${i < session.answers.length ? ' class="answered"' : ''}></i>`).join('')}</div>` : '';
  const fallback = notice && !notice.startsWith('文字体验');
  return `${fallback ? `<p class="demo-alert" role="status" tabindex="-1">${esc(notice)}</p>` : ''}<div class="text-demo-grid" data-text-scenario="${scenario.id}">
    <section class="demo-rationale" aria-label="本轮处理进度">
      <div class="demo-poster">
        <div class="demo-poster-copy"><div class="text-demo-status"><span>${team}</span><span>${progress}</span></div>
          ${bars}<h2>${label}</h2>
          <p role="status">${esc(session.note)}</p>
        </div>
        <img src="${asset('assets/gallery/' + scenario.id + '.webp')}" alt="" width="623" height="414">
      </div>
      ${results ? `<details class="demo-breakdown" data-detail-key="breakdown"${session.done ? ' open' : ''}>
        <summary>${session.id === 'football.result' ? '五轮计分依据' : '查看选择记录'}</summary><ol class="demo-answers">${results}</ol></details>` : ''}
    </section>
    <section class="dialogue-stage" aria-label="模拟文字对话">
      <div class="chat-heading"><h2>${esc(scenario.agentName)}</h2>
        <button type="button" data-voice-restart>${icon('refresh',16)}重新开始</button>
      </div>
      <div class="chat-scroll" tabindex="0" role="region" aria-label="对话记录">${history}</div>
      ${session.done ? '' : `<div class="demo-choices">${choices}</div>
        <form class="demo-input">
          <input id="voice-input" type="text" autocomplete="off" maxlength="360" aria-label="${football ? '你的回答' : '你的问题'}" placeholder="${football ? '也可以自己回答' : '也可以输入问题'}" required>
          <button type="submit" data-voice-send>发送 ${icon('arrow',16)}</button>
        </form>`}
      <div class="demo-tools">
        ${session.answers?.length && session.id !== 'football.declined' ? '<button type="button" data-voice-revise>改选上一题</button>' : ''}
        ${!session.done && football ? '<button type="button" data-voice-exit>退出测试</button>' : ''}
        ${'speechSynthesis' in window ? `<button type="button" data-voice-read aria-pressed="false">${icon('speaker',16)}<span>朗读回复</span></button>` : ''}
      </div>
      ${fallback ? '' : `<p class="demo-scope">${esc(notice)}</p>`}
    </section>
  </div>`;
}
