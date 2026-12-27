import { strict as assert } from 'node:assert';
import test from 'node:test';
import { groundedReply } from '../runtime/agent/grounded-replies.mjs';
import { voiceDetails } from '../src/voice-details.js';
import { voiceScenarios } from '../src/data/projects.js';
import { nextVoiceStep } from '../src/voice-progress.js';
import { captureCoachInput, footballCallLabels, footballCaptionLines } from '../src/session-labels.js';
import { reviseFootballAnswer, startTextDemo, submitTextTurn, textDemoView } from '../src/text-demo.js';
import { bindPitch } from '../src/football/controls.js';
const football = (...inputs) => inputs.reduce((state, input) => submitTextTurn('football', state, input), startTextDemo('football'));

test('旧文字入口不能恢复已下线的应用', () => {
  assert.deepEqual(voiceScenarios.map(s => s.id), ['football']);
  for (const id of ['carrier', 'knowledge', 'reschedule', 'evaluation']) {
    assert.throws(() => startTextDemo(id), RangeError);
    assert.throws(() => submitTextTurn(id, {}, '你好'), RangeError);
  }
});

test('足球只计明确动作，先后动作、拒绝项、情境和反问不抢分', () => {
  for (const [input, expected] of [
    ['我先回防，再和队友沟通', '稳健防守型'],
    ['我先回防和队友沟通', '稳健防守型'],
    ['先回防后传球', '稳健防守型'],
    ['就地反抢后回防', '主动进攻型'],
    ['冷静下来后突破', '冷静决策型'],
    ['和队友沟通后再回防', '团队协作型'],
    ['不想和队友商量，先回防', '稳健防守型'],
    ['我不想主动进攻，稳住比分', '稳健防守型'],
    ['不传给队友，自己射门', '主动进攻型'],
    ['不愿意传球，自己射门', '主动进攻型'],
    ['我不选择回防，而是就地反抢', '主动进攻型'],
    ['队友位置更好，我还是选射门', '主动进攻型'],
    ['不射门，我会给队友传球', '团队协作型'],
    ['反击的时候，我会传球', '团队协作型'],
    ['我先冷静下来，再试着突破', '冷静决策型'],
  ]) {
    const state = football(input);
    assert.equal(state.answers.length, 1, input);
    assert.equal(state.answers[0].text, input);
    assert.equal(state.answers[0].label, expected, input);
    assert.match(state.note, new RegExp(expected));
  }
  const previous = football('先回防');
  for (const unclear of ['我不知道要射门还是传球', '回防还是射门', '怎么选射门？', '传球吗', '我不会主动进攻', '我不想稳住比分', '回房睡觉', '第三个', 'C']) {
    const retry = submitTextTurn('football', previous, unclear);
    assert.equal(retry.text, previous.text, unclear);
    assert.deepEqual(retry.answers, previous.answers, unclear);
    assert.match(retry.note, /没有计分/);
  }
});

test('计分提示引用真实动作，区分序号、否定、先后顺序和向教练提问', () => {
  for (const [input, fragment, label] of [
    ['先回防', '先回防', '稳健防守型'],
    ['我不会贸然上抢，先回防再找机会传球', '先回防', '稳健防守型'],
    ['我不传球自己射门', '自己射门', '主动进攻型'],
    ['不会贸然反抢，然后先 回 防', '先 回 防', '稳健防守型'],
    ['我先冷静，然后带球突破', '我先冷静', '冷静决策型'],
    ['跟队友配合之后射门', '跟队友配合', '团队协作型'],
  ]) {
    const state = football(input);
    assert.equal(state.answers[0].text, input);
    assert.equal(state.answers[0].fragment, fragment);
    assert.ok(input.includes(fragment));
    assert.ok(state.note.includes(`「${fragment}」`));
    assert.ok(state.note.includes(label + '加 1 分'));
    assert.match(state.note, /只计最先做的动作/);
  }
  const second = football('选第二个');
  assert.match(second.note, /「选第二个」对应「就地反抢」.*主动进攻型/);
  assert.equal(second.answers[0].text, '选第二个');
  for (const input of ['传给队友还是自己射门', '射门还是传球？']) {
    const ask = submitTextTurn('football', second, input);
    assert.match(ask.note, /问我.*没有计分/);
    assert.equal(ask.answers, second.answers);
    assert.equal(ask.choices, second.choices);
  }
});

test('撤回时点评上一道有效选择，答错序号不前进，连续撤回可回到首题', () => {
  const two = football('先回防后传球', '第二项');
  assert.deepEqual(two.answers.map(a => a.action), ['先回防', '自己射门']);
  assert.equal(football('在后场回防之后传球').answers[0].action, '在后场回防');
  const second = reviseFootballAnswer(two);
  assert.match(second.text, /^已撤回第 2 题的「自己射门」。第 1 题，你会马上回防。第二题/);
  assert.doesNotMatch(second.text, /你会自己射门|主动进攻型/);
  assert.deepEqual(second.choices, ['传给队友', '自己射门']);
  assert.equal(two.answers.length, 2);
  const retry = submitTextTurn('football', second, '第三项');
  assert.deepEqual(retry.answers, second.answers);
  assert.equal(retry.text, second.text);
  const first = reviseFootballAnswer(retry);
  assert.match(first.text, /^已撤回第 1 题的「先回防」。第一题/);
  assert.deepEqual(first.choices, football().choices);
  assert.deepEqual(first.answers, []);
  assert.equal(reviseFootballAnswer(first), first);
  const replaced = submitTextTurn('football', first, 'Ｃ');
  assert.deepEqual(replaced.answers.map(a => a.action), ['和队友沟通']);
  assert.match(replaced.text, /第二题/);
  assert.doesNotMatch(replaced.text, /撤回/);
});

test('前四题改选后按新动作点评并继续，原答案的标签不带到下一题', () => {
  let state = football();
  const revisions = [
    ['先回防', '就地反抢', /把球抢回来。第二题/],
    ['自己射门', '传给队友', /传给了队友。第三题/],
    ['向前突破', '冷静控制节奏', /控制节奏。第四题/],
    ['主动进攻', '稳住比分', /守住领先优势。第五题/],
  ];
  for (const [original, replacement, expected] of revisions) {
    const old = submitTextTurn('football', state, original);
    const undo = reviseFootballAnswer(old);
    assert.ok(undo.text.endsWith(state.text));
    state = submitTextTurn('football', undo, replacement);
    assert.match(state.text, expected);
    assert.ok(!state.note.includes(old.answers.at(-1).label));
    assert.equal(state.answers.at(-1).text, replacement);
  }
});

test('夹抢场景区分动作、背景和被否定的备选，文字和语音都只计第一步', () => {
  const before = ['先回防', '传给队友'];
  const third = football(...before);
  assert.deepEqual(third.choices, ['先回传', '向前突破', '护球等机会']);
  for (const [label, phrases] of [
    ['稳健防守型', [
      '给队友回传', '回传给队友', '我把球回传给后卫', '回传给门将后再跑位',
      '先回传给身后的队友，再向前跑', '不突破，先把球传回去', '先回传再突破',
      '两名防守球员同时上抢，我会先回传', '队友在跑位，我把球传给后卫',
      '我带球的时候，俩人夹上来，我先回传', '没法突破，我先回传', '反击途中，我选择回传',
    ]],
    ['主动进攻型', [
      '不回传，我要突破', '我不想给队友回传，向前突破', '我不回传给队友，我自己突破',
      '我不会先把球回传给后卫，选择向前突破', '队友让我回传，我想突破',
      '回传的路线被封死了，我就向前突破', '我会先突破，之后再回传',
      '回传已经没空间了，试试突破', '我不愿意先回传，决定突破', '我不想选回传，想直接突破',
    ]],
    ['冷静决策型', [
      '护住球等机会', '我先护球再传', '先护住球再回传给后卫', '我把球护住，等队友先跑位',
      '我带球遇到两人夹击，先护球', '我看到队友前插，还是先护住球',
      '队友在后面接应，我先护球', '不回传给队友，先护球', '控制节奏', '先冷静控制节奏',
      '我的队友在前插，我先护球', '我带球时先护球', '防守的人逼得很紧，我护住球',
    ]],
  ]) {
    for (const input of phrases) {
      const state = submitTextTurn('football', third, input);
      const live = groundedReply({ scenario: 'football', language: 'zh', turns: ['好', ...before, input] });
      assert.equal(state.answers.length, 3, input);
      const answer = state.answers[2];
      assert.equal(answer.label, label, input);
      assert.equal(answer.text, input);
      assert.ok(answer.fragment && input.includes(answer.fragment), input);
      assert.equal(live.id, 'football.round_3', input);
      assert.equal(live.text, state.text, input);
    }
  }
  for (const input of [
    '不回传', '不想给队友回传', '我不护住球', '回传还是护球', '队友已经前插', '回传路线被封死了',
    '什么叫回传', '我没有想好要传还是突破', '我不愿意先回传', '我没法向前突破', '回船', '互助球等机会',
  ]) {
    const retry = submitTextTurn('football', third, input);
    assert.equal(retry.answers, third.answers, input);
    assert.equal(retry.retry, true, input);
  }
});

test('补时只计下一步，错过的射门和放弃的动作不写入报告', () => {
  const before = ['先回防', '自己射门', '先护球', '稳住比分'];
  const fifth = football(...before);
  assert.match(fifth.text, /第五题，补时阶段，你刚错过一次扳平的机会。你会保持冷静、找队友配合，还是继续寻找射门机会？$/);
  for (const [input, choice] of [
    ['我刚刚射门踢偏了，我先保持冷静', 0],
    ['刚错过一次射门，我会找队友配合', 1],
    ['我错过了射门的机会，这次和队友配合', 1],
    ['我不想自己带球突破，我会主动找队友接应', 1],
    ['刚才那次射门没进，继续寻找射门机会', 2],
  ]) {
    const result = submitTextTurn('football', fifth, input);
    const clicked = submitTextTurn('football', fifth, fifth.choices[choice]);
    const voice = groundedReply({ scenario: 'football', language: 'zh', turns: ['好', ...before, input] });
    assert.equal(result.answers[4].text, input);
    assert.equal(result.answers[4].label, clicked.answers[4].label, input);
    assert.ok(input.includes(result.answers[4].fragment));
    assert.equal(result.text, clicked.text, input);
    assert.equal(voice.id, 'football.result', input);
    assert.equal(voice.text, result.text, input);
  }
  const background = '我刚错过了一次射门机会';
  assert.equal(submitTextTurn('football', fifth, background).answers, fifth.answers);
  assert.equal(groundedReply({ scenario: 'football', language: 'zh', turns: ['好', ...before, background] }).id, 'football.retry_5');
});

test('反击时可以只说或只写一个“传”，提问、否定和非足球用语不计分', () => {
  const second = football('反抢');
  for (const input of ['传', '传。', '我选传', '传吧', '我先传再跑位', '我有射门的机会，我选择传球']) {
    const typed = submitTextTurn('football', second, input);
    const voice = groundedReply({ scenario: 'football', language: 'zh', turns: ['好', '反抢', input] });
    assert.equal(typed.answers[1].label, '团队协作型', input);
    assert.ok(input.includes(typed.answers[1].fragment));
    assert.match(typed.text, /传给了队友。第三题/);
    assert.equal(voice.text, typed.text);
  }
  for (const input of ['传？', '不传', '传还是射门', '传言', '宣传', '传说']) {
    assert.equal(submitTextTurn('football', second, input).answers, second.answers, input);
    const voice = groundedReply({ scenario: 'football', language: 'zh', turns: ['好', '反抢', input] });
    assert.equal(voice.id, 'football.retry_2', input);
  }
});

test('追问、撤回、改报告与退出都按有效答案展示当前球场，对话原文留在折叠区', () => {
  const messages = [
    { role: 'user', text: '我先回防然后射门', time: '10:30' },
    { role: 'assistant', text: '你会马上回防。第二题，反击时……', time: '10:31' },
  ];
  const render = session => textDemoView({ scenario: voiceScenarios[0], session, messages });
  const stage = session => render(session).split('<details')[0];
  const submit = (session, input) => submitTextTurn('football', session, input);
  const second = football(messages[0].text);
  assert.match(stage(second), /data-shot="counter"/);
  assert.doesNotMatch(stage(second), /回防|加 1 分|稳健防守型/);
  assert.match(render(second), /查看选择记录[\s\S]+先回防 · 稳健防守型 \+1/);
  assert.match(render(second), /<details class="match-log">[\s\S]+我先回防然后射门/);
  const ask = submit(second, '射门还是传球？');
  assert.match(stage(ask), /data-round="2" data-shot="counter"/);
  assert.match(stage(ask), /id="match-retry">你是在问我怎么选/);
  assert.match(stage(ask), /aria-describedby="match-retry"/);
  const third = submit(ask, '自己射门');
  assert.match(stage(third), /data-round="3" data-shot="press"/);
  assert.doesNotMatch(stage(third), /match-retry|自己射门/);
  const undo = reviseFootballAnswer(third);
  assert.match(stage(undo), /data-round="2" data-shot="counter"/);
  assert.match(stage(undo), /已撤回第 2 题的选择（自己射门）/);
  const report = ['传球', '突破', '防守', '冷静'].reduce(submit, undo);
  const edit = reviseFootballAnswer(report, 4);
  assert.match(stage(edit), /data-round="4" data-shot="lead"/);
  assert.match(stage(edit), /其余 4 题已保留/);
  assert.doesNotMatch(stage(edit), /whistle|football-leaders/);
  assert.equal(render(submit(edit, '取消改选')), render(report));
  const revised = submit(edit, '主动进攻');
  assert.match(stage(revised), /data-shot="whistle"/);
  assert.match(stage(revised), /主动进攻型.*第 3、4 题/);
  const ended = stage(submit(ask, '退出测试'));
  assert.match(ended, /测试已结束[\s\S]+data-voice-restart/);
  assert.doesNotMatch(ended, /data-voice-read|data-shot|match-tactics|data-voice-sample|football-leaders/);
  assert.match(stage(football()), /data-round="1" data-shot="turnover"/);
});

test('战术预览不会自动作答，方向键循环，快捷键只在题目或选项内有效', () => {
  const events = {};
  const choices = football('先回防').choices;
  const submitted = [];
  const buttons = choices.map((value, i) => ({
    dataset: { move: String(i) },
    closest() { return this; },
    click() { submitted.push(value); },
    focus() { events.focusin({ target: this }); },
  }));
  const pitch = {
    dataset: {},
    addEventListener: (name, handler) => { events[name] = handler; },
    querySelectorAll: selector => selector === '[data-move]' ? buttons : [],
  };
  bindPitch(pitch);
  const prompt = { closest: selector => selector.includes('.demo-reply') ? prompt : null };
  const input = { closest: () => null };
  const key = (key, target = prompt, flags = {}) => {
    let prevented = false;
    events.keydown({ key, target, preventDefault: () => { prevented = true; }, ...flags });
    return prevented;
  };
  events.pointermove({ target: buttons[0], pointerType: 'touch' });
  assert.equal(pitch.dataset.preview, undefined);
  events.pointermove({ target: buttons[1], pointerType: 'mouse' });
  assert.equal(pitch.dataset.preview, '1');
  events.pointerleave();
  assert.equal(pitch.dataset.preview, undefined);
  assert.ok(key('ArrowDown'));
  assert.equal(pitch.dataset.preview, '0');
  assert.ok(key('ArrowLeft', buttons[0]));
  assert.equal(pitch.dataset.preview, '1');
  assert.ok(key('ArrowRight', buttons[1]));
  assert.equal(pitch.dataset.preview, '0');
  events.focusout();
  assert.equal(pitch.dataset.preview, undefined);
  for (const k of ['c', '3', 'Enter', ' ', 'ab']) assert.equal(key(k), false);
  for (const k of ['a', 'b', '1', 'ArrowDown']) assert.equal(key(k, input), false);
  for (const flag of ['repeat', 'ctrlKey', 'metaKey', 'altKey', 'isComposing', 'defaultPrevented']) {
    assert.equal(key('a', buttons[1], { [flag]: true }), false);
  }
  assert.deepEqual(submitted, []);
  assert.ok(key('B', buttons[0]));
  assert.ok(key('1'));
  assert.deepEqual(submitted, ['自己射门', '传给队友']);
});

test('足球每一轮的序号与点击结果一致，改选后只保留有效票', () => {
  let paths = 0;
  function walk(byButton, byOrdinal) {
    assert.deepEqual(byOrdinal.answers.map(a => a.label), byButton.answers.map(a => a.label));
    assert.deepEqual(byOrdinal.answers.map(a => a.action), byButton.answers.map(a => a.text));
    assert.equal(byOrdinal.text, byButton.text);
    if (byButton.done) {
      paths += 1;
      const previous = reviseFootballAnswer(byOrdinal);
      assert.equal(previous.answers.length, 4);
      const replacement = submitTextTurn('football', previous, '我选第一项');
      assert.equal(replacement.answers.at(-1).label, '冷静决策型');
      assert.equal(replacement.text, submitTextTurn('football', reviseFootballAnswer(byButton), '保持冷静').text);
      assert.equal(submitTextTurn('football', replacement, '退出'), replacement);
      return;
    }
    byButton.choices.forEach((choice, i) => {
      const form = ['ＡＢＣ', '123', '一二三', 'abc', '１２３'][byButton.answers.length];
      walk(submitTextTurn('football', byButton, choice), submitTextTurn('football', byOrdinal, '我选' + form[i]));
    });
  }
  walk(football(), football());
  assert.equal(paths, 108);
  for (const exit of ['退出测试', '不想答了', '我不想答了', '我想退出', '下次再说，谢谢']) {
    const state = football('先回防', exit);
    assert.equal(state.id, 'football.declined', exit);
    assert.equal(reviseFootballAnswer(state), state);
    assert.doesNotMatch(state.text, /风格/);
  }
});

test('球风来电只显示当前步骤，就绪前禁止接听，检查和重连不遮住挂断结果', () => {
  const ringing = { voiceCallStatus: 'ringing', runtimeMode: 'ready' };
  const checking = footballCallLabels(ringing, { probing: true, ready: false, active: false });
  assert.equal(checking.headline, '正在检查语音服务');
  assert.equal(checking.canAnswer, false);
  assert.match(checking.micHint, /接听.*麦克风权限/);
  const ready = footballCallLabels(ringing, { probing: false, ready: true, active: false });
  assert.equal(ready.headline, '等待接听');
  assert.equal(ready.canAnswer, true);
  const active = { active: true, ready: true };
  const connecting = footballCallLabels({ voiceCallStatus: 'connecting' }, { ...active, progress: '正在创建通话' });
  assert.equal(connecting.headline, '正在创建通话');
  assert.equal(connecting.canAnswer, false);
  assert.equal(footballCallLabels({ voiceCallStatus: 'connecting', voiceStatus: 'reconnecting' }, active).headline, '正在重新连接');
  const live = footballCallLabels({
    voiceCallStatus: 'connected', voiceStatus: 'speaking', voiceLocalTrack: true, voiceMuted: true,
  }, active);
  assert.equal(live.headline, 'Leo 正在说话');
  assert.equal(live.micHint, '麦克风已静音');
  const ended = footballCallLabels({ voiceCallStatus: 'ended', voiceStatus: 'speaking' },
    { active: false, ready: true, progress: '正在创建通话' });
  assert.equal(ended.headline, '通话已结束');
  assert.equal(ended.canAnswer, true);
  assert.match(ended.micHint, /麦克风已关闭/);
});

test('球风实时字幕只显示真实发言，转写中、单方发言和隐藏字幕都有明确结果', () => {
  const state = { voiceSubtitleVisible: true, voiceConversation: [], voiceTtsText: ' ' };
  assert.deepEqual(footballCaptionLines(state), []);
  state.voiceTtsText = '现在方便吗？';
  assert.deepEqual(footballCaptionLines(state), [{ role: 'assistant', speaker: 'Leo', text: '现在方便吗？' }]);
  state.voiceConversation.push({ role: 'user', text: '可以' });
  state.voicePartial = '我想';
  assert.deepEqual(footballCaptionLines(state)[0], { role: 'user', speaker: '你 · 正在转写', text: '我想' });
  state.voicePartial = '';
  state.voiceTtsPartial = '第一题';
  assert.deepEqual(footballCaptionLines(state).map(item => item.text), ['可以', '第一题']);
  state.voiceSubtitleVisible = false;
  assert.deepEqual(footballCaptionLines(state), []);
});

test('语音足球按真实规则事件推进，授权不计票，五轮结算后才进入结果解释', () => {
  let step = 0;
  const emit = (type, data = {}) => step = nextVoiceStep('football', step, { type, ...data });
  assert.equal(emit('agent_joined'), 1);
  assert.equal(emit('tts_text', { text: '方便做个测试吗？' }), 1);
  const turns = [];
  for (const text of ['好的', '回防', '传球', '突破', '稳住比分', '冷静']) {
    const before = step;
    turns.push(text);
    const reply = groundedReply({ scenario: 'football', language: 'zh', turns });
    assert.equal(emit('final_transcript', { role: 'user', text }), before);
    assert.equal(emit('final_transcript', { role: 'user', text }), before);
    const expected = turns.length === 1 ? 2 : turns.length === 6 ? 4 : 3;
    const hit = { code: reply.id, source: 'grounded_fast_path', text: reply.text };
    assert.equal(emit('knowledge_hit', hit), expected, reply.id);
    assert.equal(emit('knowledge_hit', hit), expected);
    assert.equal(emit('tts_text_delta', { text: reply.text }), expected);
    assert.equal(emit('tts_text', { text: reply.text, interrupted: true }), expected);
    assert.equal(emit('tts_text', { text: reply.text, role: 'assistant' }), expected === 4 ? 5 : expected);
  }
  assert.equal(emit('ended'), 5);
});

test('语音足球拒答、泛知识检索和中断都不能虚报结算', () => {
  for (const current of [1, 2, 3]) {
    for (const event of [
      { type: 'knowledge_hit', code: 'football.declined' },
      { type: 'knowledge_hit', source: 'demo-kb' },
      { type: 'knowledge_hit', code: 'carrier.bill_breakdown' },
      { type: 'tts_text', text: '今天先到这里。' },
      { type: 'handoff' }, { type: 'ended' },
    ]) assert.equal(nextVoiceStep('football', current, event), current);
  }
  assert.equal(nextVoiceStep('football', 4, { type: 'tts_text', text: ' ' }), 4);
  assert.equal(nextVoiceStep('football', 4, { type: 'tts_text', role: 'user', text: '好的' }), 4);
});

test('教练来电有七个传递步骤和对应核对内容', () => {
  for (const scenario of voiceScenarios) {
    const html = voiceDetails({ scenario, transport: '待接通', micStatus: '麦克风未开启' });
    const steps = [...html.matchAll(/<li class="sequence-row">([\s\S]*?)<\/li>/g)];
    assert.equal(steps.length, 7);
    steps.forEach(([, row], i) => {
      assert.ok(row.includes('<b>0' + (i + 1) + '</b>'));
      assert.match(row, /class="sequence-path"/);
      assert.match(row, /class="sequence-evidence">[^<]+</);
    });
    assert.match(html, scenario.direction === 'inbound' ? /不接通真实坐席/ : /不会拨打电话/);
    assert.match(html, /尚未建立/);
    assert.doesNotMatch(html, /undefined|null/);
  }
});

test('通话架构从场景读取教练称呼，不替换模型名和会话内容', () => {
  const coach = voiceScenarios.find(s => s.id === 'football');
  const html = voiceDetails({ scenario: coach, fastModel: '语音助手', session: { traceId: '语音助手怎样' } });
  assert.match(html, /<h2>Leo 怎样听懂并回答问题<\/h2>/);
  assert.equal(html.match(/class="sequence-path">Leo<span/g)?.length, 2);
  assert.match(html, /插话后 Leo 是否停下/);
  assert.match(html, /<dd>语音助手<\/dd>/);
  assert.match(html, /<dd>语音助手怎样<\/dd>/);
  const other = voiceDetails({ scenario: { ...coach, speakerName: '<教练>' } });
  assert.match(other, /&lt;教练&gt; 怎样听懂/);
  assert.doesNotMatch(other, /<教练>|Leo/);
});

test('会话记录、模型标识和知识内容以文本显示', () => {
  const html = voiceDetails({
    scenario: { ...voiceScenarios[0], knowledge: [['<img>', '费用 & 时效']] },
    fastModel: '<a>', session: { traceId: '<id>' }
  });
  assert.match(html, /&lt;id&gt;/);
  assert.match(html, /&lt;a&gt;/);
  assert.match(html, /&lt;img&gt;/);
  assert.match(html, /费用 &amp; 时效/);
  assert.doesNotMatch(html, /<a>|<img>|<id>/);
});

test('五个镜头的 108 种选项顺序在按键、语音动作、口述序号下给出同一份报告', async () => {
  const { plays } = await import('../src/football/scenes.js');
  const { rounds } = await import('../runtime/agent/football-rounds.mjs');
  const { nextCoachRound } = await import('../src/coach-match.js');
  const { startTextDemo, submitTextTurn } = await import('../src/text-demo.js');
  assert.equal(plays.length, 5);
  assert.equal(new Set(plays.map(p => p.shot)).size, 5);
  const expected = [
    ['稳健防守型', '主动进攻型', '团队协作型'],
    ['团队协作型', '主动进攻型'],
    ['稳健防守型', '主动进攻型', '冷静决策型'],
    ['主动进攻型', '稳健防守型'],
    ['冷静决策型', '团队协作型', '主动进攻型'],
  ];
  let count = 0;
  function run(state, words, numbers, shown) {
    if (shown === 6) { count++; return; }
    const i = shown - 1;
    assert.deepEqual(state.choices, rounds[i].choices);
    for (const [index, { action }] of plays[i].moves.entries()) {
      const typed = submitTextTurn('football', state, action);
      assert.equal(typed.answers[i].label, expected[i][index], action);
      const said = [...words, action];
      const ordinal = [...numbers, '我选第' + '一二三'[index] + '个。'];
      for (const turns of [said, ordinal]) {
        const event = groundedReply({ scenario: 'football', language: 'zh', turns });
        assert.equal(event.text, typed.text, turns.join('/'));
        const next = nextCoachRound(shown, { type: 'knowledge_hit', code: event.id });
        assert.equal(next, shown + 1);
        if (next < 6) assert.ok(event.text.endsWith(rounds[next - 1].question));
      }
      run(typed, said, ordinal, shown + 1);
    }
  }
  run(startTextDemo('football'), ['没有问题。'], ['好。'], 1);
  assert.equal(count, 108);
});

test('语音字幕拼接同一发言的片段，追问后原回合的回答不残留', () => {
  const state = { coachRound: 2, voiceConversation: [], voiceSubtitleVisible: true };
  const final = transcript => captureCoachInput(state, { type: 'final_transcript', transcript, role: 'user' });
  const words = () => footballCaptionLines(state)[0]?.text;
  final('我把球传给右');
  state.voicePartial = '无人盯防';
  assert.equal(words(), '我把球传给右无人盯防');
  state.voicePartial = '';
  captureCoachInput(state, { type: 'tts_text', interrupted: true });
  final('无人盯防的队友,');
  assert.equal(words(), '我把球传给右侧无人盯防的队友,');
  captureCoachInput(state, { type: 'knowledge_hit', code: 'football.round_2' });
  state.coachRound = 3;
  assert.equal(words(), '我把球传给右侧无人盯防的队友,');
  final('两名后卫同时上抢,');
  captureCoachInput(state, { type: 'knowledge_hit', code: 'football.retry_3' });
  final('我会');
  final('我会先呼求。');
  assert.equal(words(), '我会先护球。');
  state.voiceSubtitleVisible = false;
  assert.deepEqual(footballCaptionLines(state), []);
});
