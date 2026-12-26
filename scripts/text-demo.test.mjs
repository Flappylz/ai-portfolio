import test from 'node:test';
import assert from 'node:assert/strict';
import { reviseFootballAnswer, startTextDemo, submitTextTurn } from '../src/text-demo.js';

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
      assert.match(session.note, /仅供娱乐，不能用来判断你的性格/);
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

test('教练先说出球员的具体选择，五道题答完才解释整体球风和并列次数', () => {
  const answer = (state, text) => submitTextTurn('football', state, text);
  const first = answer(startTextDemo('football'), '就地反抢');
  assert.match(first.text, /把球抢回来.*第二题/);
  assert.doesNotMatch(first.text, /你的球风|你倾向/);
  const pass = answer(first, '我不自己射门，传给队友');
  assert.match(pass.text, /传给了队友.*第三题/);
  const tied = ['先稳住防线', '稳住比分', '和队友配合'].reduce(answer, pass);
  assert.match(tied.text, /五道题.*2 次选择和队友配合.*2 次选择优先防守/);
  assert.match(tied.text, /团队协作型.*稳健防守型.*混合风格/);
  const result = ['自己射门', '向前突破', '主动进攻', '和队友配合'].reduce(answer, first);
  assert.match(result.text, /五道题.*4 次选择主动出击.*主动进攻型/);
});
