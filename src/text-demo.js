import { icon } from './icons.js';
import { esc } from './template.js';
import { cover, demoThumbnail } from './cover.js';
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
      note: '选一个动作，也可以自己写。说了好几个动作时，只算你先做的那个。',
    };
  }
  return {
    choices: customerChoices, text: '你好，我是小岚。你想问宽带套餐、查账单，还是家里断网了？',
    note: '小岚可以教你查账、排查故障。这里查不到个人账单和当地资费。',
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
      id: 'carrier.verify', text: '我查不到当地报价，请通过中国' + operator + '的官方渠道核对月费。需要转人工吗？',
      note: '这里可以模拟转人工。想继续咨询小岚，可以选「暂时不用」。',
    };
  }
  return {
    id: 'carrier.coverage', hasRegion, operator,
    text: hasRegion ? '你想了解哪家运营商的宽带？'
      : operator ? '同一家运营商在各地的套餐也会不同。你想问哪个城市的？'
        : '宽带套餐和价格各地不同。你在哪个城市？想了解哪家运营商？',
    choices: hasRegion ? ['中国移动', '中国联通', '中国电信', handoff]
      : operator ? ['北京', '上海', '成都', handoff] : ['北京联通', '上海移动', '成都电信', handoff],
    note: '只说城市和运营商就够了，不用填详细地址或账号。',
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
      id: 'carrier.handoff', text: '我已记录你的转人工请求。这是模拟咨询，不会接通真人客服。',
      note: '刚才的对话只留在这个页面。点「重新开始」可以再试一次。', done: true,
    };
  }
  if ((confirm && /^(?:暂时|先)?(?:不用|不要|不了|不|不需要|算了)(?:了|谢谢)?$/.test(text)) ||
      (text !== question && /^(?:我|先|暂时|了|谢谢|[，,])*$/.test(question))) {
    return { id: 'carrier.declined', text: '好的，不转人工。你还想问套餐、查账单，还是排查宽带故障？', note: '小岚会继续回答你的问题。' };
  }

  const clarify = {
    id: 'carrier.clarify', text: '这超出了演示范围。你可以问我「宽带断了怎么办」或「账单怎么查」，也可以说「转人工」。',
    note: '一次问一件事。这里不能代办业务或查询个人账户。',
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
        text: color === '红' ? '建议联系运营商报修。告诉客服光猫亮了红灯，再说说从什么时候开始断网。先不要恢复出厂设置。'
          : '用手机和电脑分别连一下家里的网络。如果两台设备都上不了网，建议联系运营商排查。',
        note: '小岚可以根据灯的颜色给你建议。检测线路和安排维修需要联系运营商。',
      };
    }
    if (ambiguous || /[红绿]色?灯|灯不亮/.test(question)) {
      return {
        id: 'carrier.broadband_offline', text: '看看光猫上标着「光信号」的那盏灯。如果看不清，直接联系运营商就好，先别重置设备。',
        choices: ['亮红灯', '亮绿灯', handoff],
        note: '注意区分电源灯和光信号灯。',
      };
    }
  }
  if (session.id === 'carrier.bill_breakdown' && /套餐外|一次性扣费|月费/.test(question) && !/宽带|流量|多少钱/.test(question)) {
    const detail = question.includes('套餐外') ? '先查超出套餐的用量，再按套餐外的计费标准算一算。'
      : question.includes('一次性') ? '先看看这笔钱是什么时候扣的，对应哪项服务，金额是否相符。' : '对比一下上个月的月费，看看这个月有没有优惠到期。';
    return {
      id: 'carrier.detail', text: detail + '如果对不上，建议联系运营商的人工客服核实。',
      note: '请在运营商的官方应用里核对明细，不要在这里发送个人账单。',
    };
  }
  // Keep the public rule set as the source of all fault, fee and usage guidance.
  const normalized = question
    .replace(/^(?:我?家里?的?|我家里的)?(?:总是?|老是?|经常|一直|时不时|突然)?(?:上不了网|没网|断网|掉线)(?:了|怎么办|了怎么办)?$/, '宽带断线')
    .replace(/宽带(?:总是?|老是?|经常|一直|时不时)(?:断(?!线|网)|不稳定)/, '宽带断线')
    .replace(/查(?:询|一下|看)?(?:这个月|本月|上个月)?的?(?:账单|话费)|多扣了?钱|怎么多扣了|扣费明细/, '账单明细')
    .replace(/流量(?:不够用|用没了)/, '流量用完');
  const match = groundedReply({ scenario: 'carrier', language: 'zh', turns: [normalized] });
  if (match) {
    const guidance = {
      'carrier.broadband_offline': '如果拿不准，可以选「看不清」。',
      'carrier.bill_breakdown': '选择有变化的那项费用，看看下一步怎么核对。',
      'carrier.data_overage': '你可以查查套餐详情里有没有写明流量用完后的收费方式。',
    };
    return { ...match, note: guidance[match.id] };
  }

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
    return { ...session, id: 'football.declined', done: true, choices: [], text: '好，测试结束。下次有空再来玩！', note: '这次没答完五题，暂时没有球风报告。' };
  }
  const lane = action && footballLane(action);
  const turns = [...session.answers.map(answer => answer.action), action];
  const reply = lane && groundedReply({ scenario, language: 'zh', turns });
  if (!reply || reply.id === 'football.declined') {
    return { ...session, note: '这题还没有计分。你最先会做什么？点一个选项就行。' };
  }
  const answers = [...session.answers, { text, action, label: lane.label }];
  const done = reply.id === 'football.result';
  return {
    ...reply, done, answers, choices: footballChoices[answers.length] || [],
    note: done ? '教练只根据你刚才的五次选择总结球风。结果仅供娱乐，不能用来判断你的性格。' :
      `你刚才的选择给「${lane.label}」加了 1 分。点「改选上一题」可以换答案。`,
  };
}

export function reviseFootballAnswer(session) {
  if (!session.answers?.length || session.id === 'football.declined') return session;
  const previous = session.answers.slice(0, -1).reduce(
    (state, answer) => submitTextTurn('football', state, answer.text),
    startTextDemo('football'),
  );
  return { ...previous, note: '上一题的答案已撤回。请重新选择，计分时只算新答案。' };
}

const carrierSteps = {
  coverage: '咨询宽带套餐', verify: '核对当地资费', handoff: '咨询已结束', declined: '继续咨询',
  clarify: '换个问题试试', broadband_offline: '看看光信号灯', signal: '排查宽带故障',
  detail: '核对费用', bill_breakdown: '查看账单明细', data_overage: '流量用完了怎么办？'
};

export function conversationHeading(scenario, writing) {
  const route = '#/apps/voice?scenario=' + scenario.id;
  const help = scenario.id === 'football' ? '教练 Leo 出五道球场情境题，测测你踢球的风格。' : '问小岚怎么选宽带套餐、查账单或排查断网原因。';
  return `<header class="demo-heading">
    ${demoThumbnail(scenario.id)}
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
    : carrierSteps[session.id?.split('.')[1]] || '宽带和账单咨询';
  const progress = football ? '已答 ' + session.answers.length + ' / 5 题' : '模拟咨询';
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
    <section class="demo-rationale" aria-label="当前进度和提示">
      <div class="demo-poster">
        <div class="demo-poster-copy"><div class="text-demo-status"><span>${team}</span><span>${progress}</span></div>
          ${bars}<h2>${label}</h2>
          <p role="status">${esc(session.note)}</p>
        </div>
        ${cover(scenario.id, 'poster')}
      </div>
      ${results ? `<details class="demo-breakdown" data-detail-key="breakdown"${session.done ? ' open' : ''}>
        <summary>${session.id === 'football.result' ? '查看五道题的计分明细' : '查看选择记录'}</summary><ol class="demo-answers">${results}</ol></details>` : ''}
    </section>
    <section class="dialogue-stage" aria-label="模拟文字对话">
      <div class="chat-heading"><h2>${esc(scenario.agentName)}</h2>
        <button type="button" data-voice-restart>${icon('refresh',16)}重新开始</button>
      </div>
      <div class="chat-scroll" tabindex="0" role="region" aria-label="对话记录">${history}</div>
      ${session.done ? '' : `<div class="demo-choices">${choices}</div>
        <form class="demo-input">
          <input id="voice-input" type="text" autocomplete="off" maxlength="360" aria-label="${football ? '你的回答' : '你的问题'}" placeholder="${football ? '也可以写下你会怎么做' : '也可以直接输入问题'}" required>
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
