import { plays } from './football/scenes.js';
import { footballLane, groundedReply, initialReplyText } from '../runtime/agent/grounded-replies.mjs';
export { conversationHeading, textDemoView } from './football/view.js';

const footballChoices = plays.map(play => play.moves.map(move => move.action));

export function startTextDemo(scenario) {
  if (scenario !== 'football') throw new RangeError('Unknown demo');
  return {
    answers: [], choices: footballChoices[0], text: initialReplyText('football', 'zh'),
    note: '选一个动作或自己写，只计最先做的动作。',
  };
}

// Quoted evidence must be a contiguous part of the input. Normalizing spaces
// and full-width characters is useful for matching, not for quoting a player.
function originalFragment(input, action) {
  if (input.includes(action)) return action;
  const chars = Array.from(input);
  const positions = [];
  let normalized = '';
  chars.forEach((char, index) => {
    normalized += char.normalize('NFKC').trim();
    while (positions.length < normalized.length) positions.push(index);
  });
  const start = normalized.indexOf(action);
  return start < 0 ? input : chars.slice(positions[start], positions[start + action.length - 1] + 1).join('');
}

function footballAction(input, round) {
  const text = input.normalize('NFKC').replace(/\s+/g, '');
  const ordinal = text.match(/^(?:我)?(?:就)?(?:选(?:择)?)?(?:第)?([123一二三abc])(?:个|项|号|选项)?[吧。!]*$/i);
  if (ordinal) {
    const index = '123一二三abc'.indexOf(ordinal[1].toLowerCase()) % 3;
    return { action: footballChoices[round]?.[index], ordinal: true };
  }
  // The live recognizer accepts 回房 as an ASR homophone. Typed input is literal.
  const positive = text.replace(/回房/g, ',')
    .replace(/(?:不|没|别)(?:想|要|会|选择?|打算|愿意)?(?:贸然)?(?:先|自己|主动|就地|向前)?(?:把球)?(?:传球?给队友|给队友传球|[和跟]队友(?:沟通|配合|商量)|稳住(?:比分|防线)|传球|分球|回防|射门|突破|进攻|防守|配合|反抢|带球|沟通)/g, ',')
    .replace(/(?:球队|队友)的?位置(?:比较|更)?好[时,]?|反击的?时(?:候)?/g, ',');
  // A question listing alternatives is not a choice. For a sequence the first move counts.
  const [first, ...other] = positive.split('还是');
  if ((footballLane(first) && other.some(item => footballLane(item))) || /什么意思|怎么选|选哪个|吗[。!]*$|\?/.test(text)) {
    return { question: true };
  }
  if (/不知道|不确定|不清楚|或者|都可以|都行/.test(text)) return {};
  let move = positive.split(/然后|接着|再|,|。|(?=[和跟]队友)/).find(part => footballLane(part));
  if (!move) return {};
  // “后” separates moves in “回防后传球” but can also be part of “在后场回防”.
  for (const { index } of move.matchAll(/之?后/g)) {
    const before = move.slice(0, index);
    if (footballLane(before)) {
      move = before;
      break;
    }
  }
  return { action: move };
}

function scoringNote(answer, round) {
  const source = answer.ordinal
    ? `「${answer.text}」对应「${answer.action}」`
    : `按「${answer.fragment}」计`;
  return `第 ${round} 题${source}，${answer.label}加 1 分。只计最先做的动作。`;
}

export function submitTextTurn(scenario, session, input) {
  const text = input.trim();
  if (!text || session.done) return session;
  if (scenario !== 'football') throw new RangeError('Unknown demo');
  const index = session.answers.length;
  const { action, ordinal, question } = footballAction(text, index);
  const declined = !action && groundedReply({ scenario: 'football', language: 'zh', turns: [text] })?.id === 'football.declined';
  const exit = declined || /^(?:我想|请|我要|我)?(?:退出|结束|停止|不测了|不想测了)(?:测试|答题|了|吧)?[。！？! ]*$/.test(text);
  if (session.report && (exit || /^(?:取消改选|取消|不改了)$/.test(text))) return session.report;
  if (exit) {
    return { ...session, id: 'football.declined', done: true, choices: [], text: '好，测试结束。下次有空再来玩！', note: '这次没答完五题，暂时没有球风报告。' };
  }
  const lane = action && footballLane(action);
  if (!lane) {
    const note = question ? '你是在问我怎么选，这题还没有计分。你最先会做什么？'
      : '这题还没有计分。你最先会做什么？点一个选项就行。';
    return { ...session, retry: true, note };
  }
  const match = action.length > 20 ? action.match(lane.matches)?.[0] || action : action;
  const answer = { text, action, label: lane.label, ordinal: Boolean(ordinal),
    fragment: ordinal ? text : originalFragment(text, match) };
  // A report edit replaces exactly one vote in its original position.
  const answers = (session.report || session).answers.slice();
  answers[index] = answer;
  const turns = answers.map(item => item.action);
  const reply = groundedReply({ scenario: 'football', language: 'zh', turns });
  if (!reply || reply.id === 'football.declined') return { ...session, retry: true, note: '这题还没有计分，请选一个动作。' };
  const done = reply.id === 'football.result';
  const evidence = scoringNote(answer, index + 1);
  return {
    ...reply, done, answers, choices: footballChoices[answers.length] || [],
    note: done ? evidence + '最高分并列时算混合球风。结果仅供娱乐，不能用来判断你的性格。' : evidence,
  };
}

export function reviseFootballAnswer(session, round = session.answers.length) {
  const complete = session.id === 'football.result';
  if (session.report || session.id === 'football.declined' || !Number.isInteger(round) ||
      round < 1 || round > session.answers.length || (!complete && round !== session.answers.length)) return session;
  const removed = session.answers[round - 1];
  const answers = session.answers.slice(0, round - 1);
  const previous = answers.length
    ? groundedReply({ scenario: 'football', language: 'zh', turns: answers.map(item => item.action) })
    : startTextDemo('football');
  const context = answers.length ? `第 ${answers.length} 题，` : '';
  const choice = removed.ordinal ? removed.action : removed.fragment;
  const change = complete ? `第 ${round} 题原选「${choice}」。` : `已撤回第 ${round} 题的「${choice}」。`;
  return {
    ...previous, answers, choices: footballChoices[round - 1], revising: true, former: removed,
    report: complete ? session : undefined,
    text: change + context + previous.text,
    note: complete ? '只改这一题，其他四题保留。选好后直接更新报告。'
      : `第 ${round} 题原来的 1 分已撤回，只计新答案。`,
  };
}
