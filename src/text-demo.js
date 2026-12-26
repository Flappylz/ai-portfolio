import { icon } from './icons.js';
import { esc } from './template.js';
import { cover, demoThumbnail } from './cover.js';
import { footballLane, groundedReply, initialReplyText } from '../runtime/agent/grounded-replies.mjs';

const footballChoices = [
  ['先回防', '就地反抢', '和队友沟通'],
  ['传给队友', '自己射门'],
  ['先稳住防线', '向前突破', '冷静控制节奏'],
  ['主动进攻', '稳住比分'],
  ['保持冷静', '和队友配合', '继续寻找射门机会'],
];

export function startTextDemo(scenario) {
  if (scenario !== 'football') throw new RangeError('Unknown demo');
  return {
    answers: [], choices: footballChoices[0], text: initialReplyText('football', 'zh'),
    note: '选一个动作，也可以自己写。说了好几个动作时，只算你先做的那个。',
  };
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
  if (scenario !== 'football') throw new RangeError('Unknown demo');
  const action = footballAction(text, session.answers.length);
  const declined = !action && groundedReply({ scenario: 'football', language: 'zh', turns: [text] })?.id === 'football.declined';
  if (declined || /^(?:我想|请|我要|我)?(?:退出|结束|停止|不测了|不想测了)(?:测试|答题|了|吧)?[。！？! ]*$/.test(text)) {
    return { ...session, id: 'football.declined', done: true, choices: [], text: '好，测试结束。下次有空再来玩！', note: '这次没答完五题，暂时没有球风报告。' };
  }
  const lane = action && footballLane(action);
  const turns = [...session.answers.map(answer => answer.action), action];
  const reply = lane && groundedReply({ scenario: 'football', language: 'zh', turns });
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

export function conversationHeading(scenario, writing) {
  const route = '#/apps/voice?scenario=' + scenario.id;
  const help = '教练 Leo 出五道球场情境题，测测你踢球的风格。';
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
  const team = '足球教练';
  const label = session.id === 'football.declined' ? '测试已结束' : session.done ? '你的比赛风格' : '第 ' + (session.answers.length + 1) + ' 题';
  const progress = '已答 ' + session.answers.length + ' / 5 题';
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
  const bars = `<div class="question-progress" aria-hidden="true">${Array.from({ length:5 }, (_,i) =>
    `<i${i < session.answers.length ? ' class="answered"' : ''}></i>`).join('')}</div>`;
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
          <input id="voice-input" type="text" autocomplete="off" maxlength="360" aria-label="你的回答" placeholder="也可以写下你会怎么做" required>
          <button type="submit" data-voice-send>发送 ${icon('arrow',16)}</button>
        </form>`}
      <div class="demo-tools">
        ${session.answers?.length && session.id !== 'football.declined' ? '<button type="button" data-voice-revise>改选上一题</button>' : ''}
        ${!session.done ? '<button type="button" data-voice-exit>退出测试</button>' : ''}
        ${'speechSynthesis' in window ? `<button type="button" data-voice-read aria-pressed="false">${icon('speaker',16)}<span>朗读回复</span></button>` : ''}
      </div>
      ${fallback ? '' : `<p class="demo-scope">${esc(notice)}</p>`}
    </section>
  </div>`;
}
