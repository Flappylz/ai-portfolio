import test from 'node:test';
import assert from 'node:assert/strict';
import { reviseFootballAnswer, startTextDemo, submitTextTurn } from '../src/text-demo.js';
import { createCompanionSandbox } from '../src/companion/sandbox.js';

test('咨询按意图分流，追问只保留上一轮语境，转接后结束', () => {
  let session = startTextDemo('carrier');
  const replies = new Set();
  for (const [input, intent] of [
    ['宽带有什么套餐？', 'coverage'], ['北京联通', 'verify'],
    ['我的宽带一直断线', 'broadband_offline'], ['是红灯', 'signal'],
    ['本月账单怎么查？', 'bill_breakdown'], ['套餐外费用', 'detail'],
    ['流量用完了怎么办？', 'data_overage'], ['明天天气呢？', 'clarify'],
    ['请转人工', 'handoff'],
  ]) {
    session = submitTextTurn('carrier', session, input);
    assert.equal(session.id, 'carrier.' + intent);
    if (intent === 'clarify') assert.match(session.text, /超出了演示范围/);
    assert.ok(!replies.has(session.text));
    replies.add(session.text);
  }
  assert.ok(session.done);
  assert.equal(submitTextTurn('carrier', session, '账单怎么查'), session);
  assert.equal(submitTextTurn('carrier', startTextDemo('carrier'), '不要转人工').done, undefined);
});

test('足球拒答不计分，退出无报告，新会话不继承进度', () => {
  const initial = startTextDemo('football');
  for (const text of ['可以', '不知道', '   ', '你好']) {
    assert.equal(submitTextTurn('football', initial, text).answers.length, 0);
  }
  const first = submitTextTurn('football', initial, '就地反抢');
  assert.equal(first.answers[0].label, '主动进攻型');
  const retry = submitTextTurn('football', first, '不知道');
  assert.equal(retry.text, first.text);
  assert.equal(retry.answers.length, 1);
  for (const text of ['退出', '不想答']) {
    const end = submitTextTurn('football', retry, text);
    assert.equal(end.id, 'football.declined');
    assert.ok(end.done);
    assert.equal(end.choices.length, 0);
  }
  assert.equal(initial.answers.length, 0);
  assert.equal(startTextDemo('football').answers.length, 0);
});

test('否定的选择不计入，改选后只保留最新一次的归类', () => {
  let session = startTextDemo('football');
  session = submitTextTurn('football', session, '不传球，自己射门');
  assert.equal(session.answers[0].label, '主动进攻型');
  for (const answer of ['传球', '突破', '防守', '传球']) session = submitTextTurn('football', session, answer);
  assert.match(session.text, /混合风格/);
  session = reviseFootballAnswer(session);
  assert.equal(session.answers.length, 4);
  assert.match(session.text, /第五题/);
  session = submitTextTurn('football', session, '选择射门');
  assert.match(session.text, /主动进攻型/);
  assert.doesNotMatch(session.text, /混合风格/);
  assert.equal(session.answers.length, 5);
});

test('全部可选路径均为五轮，各回答只计一次，平局保留两个维度', () => {
  let results = 0;
  function walk(session) {
    if (session.done) {
      assert.equal(session.answers.length, 5);
      assert.equal(session.choices.length, 0);
      assert.equal(session.id, 'football.result');
      assert.match(session.note, /心理诊断/);
      const labels = session.answers.map(a => a.label);
      const counts = [...new Set(labels)].map(label => [label, labels.filter(item => item === label).length]);
      const max = Math.max(...counts.map(([, count]) => count));
      for (const [label, count] of counts) assert.equal(session.text.includes(label), count === max);
      results++;
      return;
    }
    assert.ok(session.answers.length < 5 && session.choices.length);
    for (const choice of session.choices) {
      const next = submitTextTurn('football', session, choice);
      assert.equal(next.answers.length, session.answers.length + 1);
      assert.equal(next.answers.at(-1).text, choice);
      walk(next);
    }
  }
  walk(startTextDemo('football'));
  assert.equal(results, 108);
});

test('小满的动作指令只执行一次，不支持的输入不虚报知识库命中', async () => {
  const events = [];
  const demo = createCompanionSandbox({ responseDelayMs: 1, actionDelayMs: 1, onEvent: e => events.push(e) });
  try {
    assert.match((await demo.chat('你会什么')).messages.at(-1).text, /挥手/);
    await demo.chat('小满，请挥手一下！');
    assert.match((await demo.chat('未来天气')).messages.at(-1).text, /还不会回答/);
    assert.deepEqual(events.filter(e => e.type === 'action_started').map(e => e.data.actionId), ['wave']);
    assert.ok(!events.some(e => ['knowledge_hit', 'tts_first_byte'].includes(e.type)));
  } finally {
    demo.destroy();
  }
});
