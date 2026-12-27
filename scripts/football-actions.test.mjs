
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rounds } from '../runtime/agent/football-rounds.mjs';
import { groundedReply } from '../runtime/agent/grounded-replies.mjs';
import { startTextDemo, submitTextTurn, reviseFootballAnswer, textDemoView } from '../src/text-demo.js';
import { advanceCoach, coachField } from '../src/coach-match.js';
import { matchAction, textAction } from '../src/football/actions.js';
import { holdReport, playClip } from '../src/football/playback.js';
import { bindPitch } from '../src/football/controls.js';
import { plays } from '../src/football/scenes.js';

const game = () => ({ coachRound: 0, coachMoves: [], voiceCallStatus: 'connected' });
const hit = (code, text) => ({ type: 'knowledge_hit', source: 'grounded_fast_path', code, text });
const tts = text => ({ type: 'tts_text', text, transcript: text, role: 'assistant' });
const final = transcript => ({ type: 'final_transcript', transcript, role: 'user', isFinal: true });
const submit = (session, text) => submitTextTurn('football', session, text);
const file = action => action?.src.split('/').pop();
const reply = turns => groundedReply({ scenario: 'football', language: 'zh', turns });

test('十三个选项各有独立 MP4，读取的路径和公开资源目录一致', async () => {
  const files = new Set();
  for (const [i, play] of plays.entries()) {
    for (const { action } of play.moves) {
      const source = matchAction(i + 1, action).src;
      assert.match(source, /^\.\/assets\/football\/actions\/[a-z]+-[abc]\.mp4$/);
      const bytes = await readFile(new URL('../public/' + source, import.meta.url));
      assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
      files.add(source);
    }
  }
  assert.equal(files.size, 13);
});

test('不等接听就有第一题的球场、比分、战术按钮，不提前确认或计票', () => {
  const state = { ...game(), voiceCallStatus: 'ringing' };
  const { field, guide, review } = coachField(state);
  assert.match(field, /data-live-play="turnover"/);
  assert.match(field, /蓝队 0 比 0 橙队/);
  assert.match(field, /战术视角/);
  assert.ok(guide.includes(plays[0].question));
  for (const choice of rounds[0].choices) assert.ok(guide.includes(choice));
  assert.doesNotMatch(field + guide, /data-voice-sample|data-voice-replay|<video/);
  assert.equal(review, '');
  assert.equal(state.coachRound, 0);
});

test('语音页的触屏、方向键、序号和字母只预览路线，不提交答案', () => {
  const events = {};
  const buttons = rounds[2].choices.map((_, i) => ({
    dataset: { move: String(i) },
    closest(selector) { return selector.includes('.coach-options') || selector === '[data-move]' ? this : null; },
    focus() { events.focusin({ target: this }); },
    click() { events.click({ target: this }); },
  }));
  const pitch = {
    dataset: {}, addEventListener(type, fn) { events[type] = fn; },
    querySelectorAll() { return buttons; },
  };
  bindPitch(pitch);
  buttons[2].click();
  events.pointerleave({ pointerType: 'touch' });
  assert.equal(pitch.dataset.preview, '2');
  const key = (key, target) => events.keydown({ key, target, preventDefault() {} });
  key('ArrowRight', buttons[2]);
  assert.equal(pitch.dataset.preview, '0');
  key('2', buttons[0]);
  assert.equal(pitch.dataset.preview, '1');
  key('C', buttons[1]);
  assert.deepEqual(pitch.dataset, { preview: '2' });
  events.focusout();
  assert.deepEqual(pitch.dataset, {});
});

test('两种入口都区分同一球风里的不同动作，不把带球突破演成射门', async () => {
  const paths = new Set();
  const trials = [
    [2, '不射门，我会带球突破', 'counter-dribble'],
    [2, '我回传给身后的队友', 'counter-back'],
    [2, '先护球等一等', 'counter-hold'],
    [3, '我传给右侧队友', 'press-pass'],
    [4, '先分球给队友', 'lead-pass'],
    [4, '我控球，稳住节奏', 'lead-hold'],
  ];
  for (const [i, said, film] of trials) {
    const voice = game();
    let session = startTextDemo('football');
    const history = ['可以'];
    const consent = reply(history);
    advanceCoach(voice, hit(consent.id, consent.text));
    for (let r = 1; r <= i; ++r) {
      const text = r === i ? said : rounds[r - 1].choices[0];
      history.push(text);
      const next = submit(session, text);
      const coach = reply(history);
      assert.equal(advanceCoach(voice, final(text)), undefined);
      const clip = advanceCoach(voice, hit(coach.id, coach.text));
      assert.deepEqual(clip, textAction(session, next), text);
      assert.equal(advanceCoach(voice, tts(coach.text)), undefined);
      if (r === i) {
        assert.equal(file(clip), film + '.mp4', text);
        assert.equal(clip.index, -1);
        assert.ok(clip.tactic?.x > 0 && clip.tactic?.y > 0);
        paths.add(clip.src);
        assert.deepEqual(matchAction(i, next.answers.at(-1).action), clip);
      }
      session = next;
    }
  }
  assert.equal(paths.size, 6);
  for (const path of paths) {
    const video = await readFile(new URL('../public/' + path, import.meta.url));
    assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  }
});

test('场景外的动作保留原话，不借同类型的另一段短片替代', () => {
  for (const [i, choice] of [[1, '自己射门'], [1, '回传'], [2, '反抢'], [3, '自己射门'], [4, '自己射门'], [5, '回防']]) {
    const result = matchAction(i, choice);
    assert.equal(result.index, -1);
    assert.equal(result.src, '');
    assert.equal(result.title, choice);
  }
  assert.equal(file(matchAction(2, '我先突破然后射门')), 'counter-dribble.mp4');
  assert.equal(file(matchAction(2, '我先传球再突破')), 'counter-a.mp4');
  assert.equal(file(matchAction(2, '我回传给队友')), 'counter-back.mp4');
  assert.equal(file(matchAction(4, '头球回传给门将')), 'lead-b.mp4');
  const call = { ...game(), coachRound: 2 };
  advanceCoach(call, final('先带球过人'));
  assert.equal(file(advanceCoach(call, hit('football.round_2', '你会主动进攻。' + rounds[2].question))), 'counter-dribble.mp4');
});

test('五轮 108 条路径，文字、口述序号、教练复述和实际影片逐项对应，TTS 回声不重播', () => {
  const seen = new Set();
  let runs = 0;
  const paths = rounds.reduce((paths, r) => paths.flatMap(path =>
    r.choices.map((_, i) => [...path, i])), [[]]);
  for (const picks of paths) {
    const call = game();
    const turns = ['没问题'];
    let typed = startTextDemo('football');
    assert.equal(advanceCoach(call, hit('football.consent', rounds[0].question)), undefined);
    for (const [i, pick] of picks.entries()) {
      const choice = rounds[i].choices[pick];
      const next = submit(typed, choice);
      const expected = plays[i].shot + '-' + 'abc'[pick] + '.mp4';
      const selected = textAction(typed, next);
      assert.equal(selected.index, pick);
      assert.equal(selected.title, choice);
      assert.equal(file(selected), expected);
      assert.equal(selected.round, i + 1);
      const said = '我选第' + '一二三'[pick] + '个。';
      turns.push(said);
      const response = reply(turns);
      const commitment = hit(response.id, response.text);
      assert.equal(advanceCoach(call, final(said)), undefined);
      const clip = advanceCoach(call, commitment);
      assert.deepEqual(clip, selected);
      assert.equal(advanceCoach(call, commitment), undefined);
      assert.equal(advanceCoach(call, tts(response.text)), undefined);
      assert.equal(call.coachRound, i + 2);
      assert.equal(call.coachMoves.length, i + 1);
      seen.add(file(clip));
      typed = next;
    }
    assert.equal(typed.id, 'football.result');
    assert.equal(call.coachReport, typed.text);
    assert.equal(coachField(call).shot, 'whistle');
    assert.equal(coachField(call).review.match(/data-voice-replay=/g).length, 5);
    runs++;
  }
  assert.equal(runs, 108);
  assert.equal(seen.size, 13);
});

test('复现真实转写的分段、教练确认、换图和报告。字幕增量和打断都不触发动作', async () => {
  const path = new URL('../public/evidence/football/observations.json', import.meta.url);
  const { splitAnswerCheck: { after } } = JSON.parse(await readFile(path, 'utf8'));
  const state = game();
  const expected = [undefined, 'turnover-a.mp4', 'counter-a.mp4', 'press-c.mp4', 'lead-a.mp4', 'miss-b.mp4'];
  const parts = after.finalRecognitionParts.slice();
  for (const [i, { caption, coach, shot }] of after.turns.entries()) {
    for (const part of parts.splice(0, [1, 1, 2, 2, 1, 1][i])) {
      assert.equal(advanceCoach(state, { type: 'partial_transcript', transcript: '我要射门' }), undefined);
      assert.equal(advanceCoach(state, final(part)), undefined);
      assert.equal(advanceCoach(state, { ...tts(coach), interrupted: true }), undefined);
      assert.equal(advanceCoach(state, { ...tts(coach), type: 'tts_text_delta' }), undefined);
      assert.equal(state.coachRound, i);
    }
    assert.equal(state.coachInput.text, caption);
    const selected = advanceCoach(state, hit(after.events[i], coach));
    assert.equal(file(selected), expected[i]);
    assert.equal(coachField(state).shot, shot);
    assert.equal(advanceCoach(state, tts(coach)), undefined);
  }
  assert.equal(parts.length, 0);
  assert.equal(state.coachMoves.length, 5);
  assert.match(state.coachReport, /2 次选择和队友配合/);
});

test('追问不播放，澄清后只播一次，拒绝越轮、伪装角色和断开后的旧事件', () => {
  const state = game();
  advanceCoach(state, hit('football.consent'));
  const attack = hit('football.round_1', '你想马上把球抢回来。' + rounds[1].question);
  for (const event of [final('回防还是反抢？'), hit('football.retry_1'), hit('football.retry_1'),
    { ...attack, scenario: 'another' }, { ...attack, role: 'user' },
    { ...attack, source: 'demo-kb' }, { ...attack, interrupted: true },
    { ...tts(attack.text), role: 'user' }, { ...final('就地反抢'), isFinal: false }]) {
    assert.equal(advanceCoach(state, event), undefined);
    assert.equal(state.coachRound, 1);
  }
  assert.equal(state.coachRetry, true);
  assert.equal(state.coachMoves.length, 0);
  advanceCoach(state, final('那我选第二个'));
  assert.equal(file(advanceCoach(state, attack)), 'turnover-b.mp4');
  assert.equal(state.coachRetry, false);
  advanceCoach(state, final('我把球传给右'));
  advanceCoach(state, attack);
  advanceCoach(state, tts(attack.text));
  advanceCoach(state, final('无人盯防的队友'));
  assert.equal(file(advanceCoach(state, hit('football.round_2'))), 'counter-a.mp4');
  advanceCoach(state, final('两名后卫同时上抢，'));
  advanceCoach(state, hit('football.retry_3'));
  advanceCoach(state, final('我先呼求。'));
  assert.equal(file(advanceCoach(state, hit('football.round_3'))), 'press-c.mp4');
  state.voiceCallStatus = 'ended';
  assert.equal(advanceCoach(state, hit('football.round_4')), undefined);
  assert.equal(state.coachRound, 4);
});

test('只有完整肯定的教练复述能补漏。第五题不能靠获胜球风猜选择', () => {
  const state = game();
  assert.equal(file(advanceCoach(state, hit('football.round_1', '你会马上回防。' + rounds[1].question))), 'turnover-a.mp4');
  assert.equal(advanceCoach(state, tts('好，我再说一遍。' + rounds[1].question)), undefined);
  assert.equal(file(advanceCoach(state, tts('你会自己射门。' + rounds[2].question))), 'counter-b.mp4');
  assert.equal(file(advanceCoach(state, tts('你把球回传给了后卫。' + rounds[3].question))), 'press-a.mp4');
  assert.equal(file(advanceCoach(state, tts('你想守住领先优势。' + rounds[4].question))), 'lead-b.mp4');
  const result = '五道题里，你有 3 次选择优先防守。从这几次选择看，你的球风偏「稳健防守型」。';
  const last = { ...state, coachMoves: state.coachMoves.slice() };
  advanceCoach(state, { type: 'partial_transcript', text: '射门' });
  assert.equal(advanceCoach(state, hit('football.result', result)), undefined);
  assert.equal(state.coachMoves.length, 4);
  advanceCoach(last, final('我先保持冷静'));
  assert.equal(file(advanceCoach(last, tts(result))), 'miss-a.mp4');
  assert.equal(advanceCoach(last, hit('football.result', result)), undefined);
  assert.equal(last.coachMoves.length, 5);
});

test('教练新题和字幕对齐，已说出的片段不清空，记录和回放文案转义', () => {
  const call = game();
  const transcript = [{ role: 'assistant', text: '想试试吗？' }];
  call.voiceConversation = transcript;
  call.voiceTtsText = '想试试吗？';
  advanceCoach(call, hit('football.consent', rounds[0].question));
  assert.equal(call.voiceTtsText, '');
  assert.equal(call.voiceConversation, transcript);
  call.voiceTtsPartial = '你会马上回防。';
  const answer = hit('football.round_1', call.voiceTtsPartial + rounds[1].question);
  assert.equal(file(advanceCoach(call, answer)), 'turnover-a.mp4');
  assert.equal(call.voiceTtsPartial, '你会马上回防。');
  const raw = '<img onerror="a">先回防';
  advanceCoach(call, final(raw));
  assert.equal(advanceCoach(call, hit('football.round_2')).src, '');
  const { guide, review, name } = coachField(call, '<script>bad()</script>');
  assert.doesNotMatch(name + guide + review, /<script>|<img onerror=/);
  assert.match(review, /&lt;imgonerror=&quot;a&quot;&gt;先回防/);
  assert.equal(advanceCoach(call, tts('你会向前突破吗？' + rounds[3].question)), undefined);
});

test('自由回答、否定、撤回和报告改题准确取原回合，预览和取消不重算', () => {
  let session = startTextDemo('football');
  for (const text of ['怎么选？', '都可以', '', '退出测试']) {
    assert.equal(textAction(session, submit(session, text)), null);
  }
  for (const [text, expected] of [
    ['先回防再跟队友沟通', 'turnover-a.mp4'], ['不射门，传给右侧无人盯防的队友', 'counter-a.mp4'],
    ['不回传，我要突破', 'press-b.mp4'], ['第一个', 'lead-a.mp4'], ['我会寻找队友配合', 'miss-b.mp4'],
  ]) {
    const next = submit(session, text);
    assert.equal(file(textAction(session, next)), expected);
    session = next;
  }
  const prior = JSON.stringify(session);
  for (const [i, play] of plays.entries()) {
    const edit = reviseFootballAnswer(session, i + 1);
    assert.equal(textAction(edit, submit(edit, '取消改选')), null);
    for (const [pick, { action }] of play.moves.entries()) {
      const next = submit(edit, action);
      assert.equal(file(textAction(edit, next)), play.shot + '-' + 'abc'[pick] + '.mp4');
      assert.equal(next.answers.length, 5);
      for (const [j, answer] of session.answers.entries()) if (j !== i) assert.equal(next.answers[j], answer);
    }
  }
  const view = textDemoView({ scenario: { agentName: 'Leo' }, session });
  assert.equal(view.match(/data-voice-replay="row-/g).length, 5);
  assert.equal(view.match(/data-voice-revise=/g).length, 5);
  assert.equal(JSON.stringify(session), prior);
  assert.equal(matchAction(1, '保持冷静').src, '');
  assert.equal(matchAction(2, '不知道'), null);
  assert.equal(matchAction(6, '自己射门'), null);
  const undo = reviseFootballAnswer(submit(startTextDemo('football'), '就地反抢'));
  assert.equal(file(textAction(undo, submit(undo, '第一项'))), 'turnover-a.mp4');
});

function media(block = false) {
  const events = [];
  const timers = new Set();
  const clock = { setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); } };
  const video = Object.assign(new EventTarget(), {
    currentTime: 0, duration: 2.4, readyState: 2,
    play() { if (block) return Promise.reject(new Error('denied')); },
    requestVideoFrameCallback(fn) { this.paint = fn; },
    pause() { this.paused = true; },
    removeAttribute() { this.src = ''; },
    load() { this.released = true; },
  });
  const send = type => video.dispatchEvent(new Event(type));
  const dispose = playClip(video, 'counter-b.mp4', {
    reveal: () => events.push('reveal'), progress: n => events.push(n),
    finish: () => events.push('ended'), fallback: () => events.push('fallback'),
  }, clock);
  return { events, timers, video, send, dispose };
}

test('无声、内联，解码出画后才揭开静帧，实际 ended 才结束，释放事件与定时器', () => {
  const { video, events, send, timers } = media();
  assert.ok(video.muted && video.defaultMuted && video.playsInline);
  send('playing');
  assert.deepEqual(events, []);
  video.paint();
  video.currentTime = 1.2;
  send('timeupdate');
  assert.deepEqual(events, ['reveal', .5]);
  assert.equal(timers.size, 1);
  video.currentTime = 2.4;
  send('timeupdate');
  assert.equal(events.includes('ended'), false);
  video.ended = true;
  send('pause');
  send('ended');
  send('error');
  assert.deepEqual(events, ['reveal', .5, 1, 'ended']);
  assert.ok(video.released && video.paused && !video.src);
  assert.equal(timers.size, 0);
});

test('失败、停滞、外部暂停、策略拒播只降级一次。跳过或切题后忽略迟到事件', async () => {
  for (const type of ['error', 'pause', 'timeout', 'blocked', 'dispose']) {
    const { video, send, events, dispose, timers } = media(type === 'blocked');
    send('playing');
    if (type === 'dispose') dispose();
    else if (type === 'timeout') [...timers][0]();
    else if (type === 'blocked') await Promise.resolve();
    else send(type);
    video.paint();
    send('ended');
    send('error');
    dispose();
    assert.equal(timers.size, 0);
    assert.ok(video.released);
    assert.deepEqual(events, type === 'dispose' ? [] : ['fallback']);
  }
});

test('首次揭晓等最后一球结束，通话字幕和回看已读报告不受影响', () => {
  const action = matchAction(5, '保持冷静');
  const messages = [];
  const target = {
    insertAdjacentHTML(at, html) {
      assert.equal(at, 'beforebegin');
      messages.push(html);
      this.previousElementSibling = { remove: () => messages.pop() };
    },
  };
  const layout = {
    dataset: { shot: 'whistle' },
    querySelector(selector) {
      assert.equal(selector, '.match-verdict, .call-guide');
      return target;
    },
  };
  assert.equal(holdReport(layout, action, {}), undefined);
  assert.equal(holdReport(layout, matchAction(2, '传球')), undefined);
  assert.ok(!('finale' in layout.dataset));
  const done = holdReport(layout, action);
  assert.ok('finale' in layout.dataset);
  assert.match(messages[0], /最后一球/);
  assert.doesNotMatch(messages[0], /决策型|次选择|进攻型/);
  done();
  assert.equal(messages.length, 0);
  assert.ok(!('finale' in layout.dataset));
  layout.dataset.shot = 'miss';
  assert.equal(holdReport(layout, action), undefined);
});

test('教练分清描述、追问和真正的选择，文字和语音只播放球员确认的动作', () => {
  const voice = game();
  let session = startTextDemo('football');
  const history = ['可以'];
  const heard = () => {
    const coach = reply(history);
    const clip = advanceCoach(voice, hit(coach.id, coach.text));
    assert.equal(advanceCoach(voice, tts(coach.text)), undefined);
    return { coach, clip };
  };
  heard();
  for (const [said, expected] of [
    ['我回房间休息'], ['我先回房拿东西'], ['我想回房睡觉'],
    ['这球怎么回防'], ['我觉得队友应该回防'], ['我让队友去反抢'],
    ['我觉得队友应该回防，我去反抢', 'turnover-b.mp4'],
    ['队友在右边举手'], ['怎么传给举手的'], ['不传给举手的'],
    ['我不太想射门，我会传给右边举手的那个', 'counter-a.mp4'],
    ['我不是很想突破，先护球等机会', 'press-c.mp4'],
    ['我觉得对方会主动进攻，我先稳住比分', 'lead-b.mp4'],
    ['我不打算射门，想和队友配合', 'miss-b.mp4'],
  ]) {
    const index = session.answers.length;
    history.push(said);
    assert.equal(advanceCoach(voice, final(said)), undefined);
    const { coach, clip } = heard();
    const next = submit(session, said);
    assert.equal(next.answers.length, index + (expected ? 1 : 0), said);
    assert.equal(coach.id, !expected ? 'football.retry_' + (index + 1) :
      index === 4 ? 'football.result' : 'football.round_' + (index + 1), said);
    assert.equal(file(clip), expected, said);
    assert.equal(file(textAction(session, next)), expected, said);
    session = next;
  }
  assert.equal(session.answers.length, 5);
});
