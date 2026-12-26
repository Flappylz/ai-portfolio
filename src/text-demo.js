import { plays } from './football/scenes.js';
import { footballAction, footballLane } from '../runtime/agent/football-rounds.mjs';
import { groundedReply, initialReplyText } from '../runtime/agent/grounded-replies.mjs';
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
