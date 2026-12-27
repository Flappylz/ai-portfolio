import { backPass, footballAction, footballLane, rounds, shielding } from '../../runtime/agent/football-rounds.mjs';
import { asset } from '../template.js';
import { plays } from './scenes.js';

// A score describes a style. It cannot tell a run past a defender from a
// shot on goal. Resolve the first accepted verb *within the current play*.
function motion(action, lane) {
  const word = action.match(lane.matches)?.[0] || action;
  if (lane.id === 'defense') return backPass.test(word) ? 'back' : 'defend';
  if (lane.id === 'pressure') return shielding.test(word) ? 'shield' : 'steady';
  if (lane.id === 'team') {
    if (/沟通|商量|补位/.test(word)) return 'call';
    return /配合|协作|跑位|组织|接应/.test(word) ? 'combine' : 'pass';
  }
  if (/反抢|上抢|抢回来|上去抢/.test(word)) return 'press';
  if (/带球|突破|过人|过掉|前突|往前冲/.test(word)) return 'dribble';
  if (/射|起脚|打|自己来|一脚/.test(word)) return 'shoot';
  return 'attack';
}

// Numbers point to the three (or two) on-screen choices. A different,
// explicit move gets its own clip, with no invented A/B/C selection.
const actions = {
  turnover: { defend: 0, press: 1, call: 2, combine: 2 },
  counter: { pass: 0, combine: 0, shoot: 1, dribble: 'dribble', back: 'back', shield: 'hold', steady: 'hold' },
  press: { back: 0, dribble: 1, shield: 2, pass: 'pass', combine: 'pass' },
  lead: { attack: 0, dribble: 0, defend: 1, back: 1, pass: 'pass', combine: 'pass', shield: 'hold', steady: 'hold' },
  miss: { steady: 0, combine: 1, call: 1, pass: 1, shoot: 2, attack: 2 },
};

const additional = {
  'counter-dribble': ['带球突破', '晃开封堵的后卫', { x: 571, y: 246, path: 'M340 445 Q610 393 571 246' }],
  'counter-back': ['回传', '转身回给身后队友', { x: 61, y: 492, path: 'M320 438 Q210 510 61 492' }],
  'counter-hold': ['护住球', '等防守队员先动', { x: 328, y: 438 }],
  'press-pass': ['分给队友', '把球传出包围圈', { x: 686, y: 312, path: 'M475 460 Q632 404 686 312' }],
  'lead-pass': ['传给队友', '交给接应的队友', { x: 832, y: 257, path: 'M548 469 Q720 354 832 257' }],
  'lead-hold': ['控制节奏', '护住球，放慢节奏', { x: 504, y: 475 }],
};

export function matchAction(round, action) {
  const play = plays[round - 1];
  const lane = action && footballLane(action);
  if (!play || !lane) return null;
  const selected = actions[play.shot][motion(action, lane)];
  const index = Number.isInteger(selected) ? selected : -1;
  const move = play.moves[index];
  const file = play.shot + '-' + (move ? 'abc'[index] : selected);
  const extra = additional[file];
  // Out-of-context speech such as shooting while the opponent holds
  // the ball should never show a made-up action or a different option.
  return {
    round, index, play,
    title: move?.action || extra?.[0] || action,
    hint: move?.hint || extra?.[1] || lane.approach,
    tactic: extra?.[2],
    src: move || extra ? asset('assets/football/actions/' + file + '.mp4') : '',
  };
}

export function textAction(previous, next) {
  if (previous === next || previous.report === next || next.retry || next.id === 'football.declined') return null;
  const round = previous.answers.length + 1;
  return matchAction(round, next.answers[round - 1]?.action);
}

// A knowledge hit contains the *next* question. Only the first sentence
// acknowledges this move. Its prompt can mention all three alternatives.
function confirmedMove(round, text) {
  const question = rounds[round]?.question;
  if (!question || !text.endsWith(question)) return;
  const recap = text.slice(0, -question.length).trim();
  if (!/^你(?:会|想|把|选择|护住)[^。？！?!]*。$/.test(recap)) return;
  if (recap === '你想先保住球权。') return '先回传';
  return recap.replace('传给了', '传给');
}

export function voiceAction(round, event, input) {
  const said = event.text || event.transcript || '';
  const recap = confirmedMove(round, said);
  const hit = event.type === 'knowledge_hit';
  const result = round === plays.length;
  if (hit) {
    const expected = result ? 'football.result' : 'football.round_' + round;
    if (event.code !== expected || (event.source && event.source !== 'grounded_fast_path')) return null;
  } else {
    // A complete, uninterrupted recap can recover a missed room event.
    // A repeated question, a TTS delta or a user quoting Leo cannot.
    if (event.type !== 'tts_text' || (event.role && event.role !== 'assistant') ||
        !(result ? /^五道题里[，,].*你的球风/.test(said) : recap)) return null;
  }
  if (event.interrupted || (event.role && event.role !== 'assistant')) return null;
  const sameRound = input?.round === round - 1 || (round === 1 && input?.round === -1);
  const move = sameRound && footballAction(input.raw, round - 1, true).action;
  // The report describes the whole game. Never derive the fifth move from
  // the winning style, which need not match the player's last answer.
  // A generic coach recap can lose the exact verb (e.g. a dribble).
  // Use the player's final words only within the confirmed scoring lane.
  const chosen = move && matchAction(round, move);
  const approved = matchAction(round, recap);
  if (chosen && (!approved || footballLane(move) === footballLane(recap))) return chosen;
  return approved;
}
