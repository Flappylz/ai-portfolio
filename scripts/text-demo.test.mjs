import test from 'node:test';
import assert from 'node:assert/strict';
import { reviseFootballAnswer, startTextDemo, submitTextTurn, textDemoView } from '../src/text-demo.js';

function render(session) {
  return textDemoView({
    scenario: { id: 'football', agentName: 'Leo · 足球教练' },
    session, notice: '文字体验',
    messages: [{ role: 'assistant', text: session.text, time: '10:00' }],
  });
}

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
    assert.doesNotMatch(render(end), /football-leaders|data-voice-revise|data-voice-sample|id="voice-input"/);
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
      const html = render(session);
      assert.equal(html.match(/demo-reply/g)?.length, 1);
      assert.match(html, /demo-poster-copy demo-reply"[^>]*tabindex="-1"/);
      assert.equal(html.match(/<li>/g)?.length, 5);
      const report = html.match(/<dl class="football-leaders">(.*?)<\/dl>/s)[1];
      for (const [label, count] of counts) {
        assert.equal(session.text.includes(label), count === max);
        assert.equal(report.includes(label), count === max);
        if (count === max) {
          const rounds = labels.flatMap((value, i) => value === label ? [i + 1] : []);
          assert.ok(report.includes(`<dt>${label}</dt><dd><b>${count} 次</b> <span>第 ${rounds.join('、')} 题</span>`));
        }
      }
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

test('报告展示实际计分动作，改选第五题后收起旧明细并更新并列结论', () => {
  const submit = (session, choice) => submitTextTurn('football', session, choice);
  const tied = ['先回防后传球', '第一项', 'Ｃ', '第二项', '２'].reduce(submit, startTextDemo('football'));
  const html = render(tied);
  assert.match(html, /球风报告 · 混合风格/);
  assert.match(html, /第 2 题 · 反击机会<\/small>传给队友/);
  assert.match(html, /第 5 题 · 错失良机<\/small>和队友配合/);
  assert.doesNotMatch(html, /第一项|第二项|回防后传球|id="voice-input"/);
  assert.match(html, /data-detail-key="report" open/);
  assert.deepEqual([...html.matchAll(/data-voice-revise="(\d)"/g)].map(match => match[1]), ['1','2','3','4','5']);

  const previous = reviseFootballAnswer(tied);
  const reopened = render(previous);
  assert.doesNotMatch(reopened, /<details|data-voice-revise|data-voice-exit/);
  assert.match(reopened, /data-voice-cancel-revision>取消改选/);
  assert.match(reopened, /<h2>改选第 5 题<\/h2>/);
  assert.match(reopened, /turn demo-reply"[^>]*tabindex="-1"/);
  assert.match(reopened, /enterkeyhint="send"[^>]*aria-label="改选第 5 题，你的回答"/);
  assert.doesNotMatch(reopened, /football-leaders|混合风格|错失良机/);
  assert.equal(reopened.match(/data-voice-sample=/g).length, 3);
  const updated = render(submit(previous, '回防'));
  assert.match(updated, /稳健防守型.*3 次.*第 1、4、5 题/);
  assert.doesNotMatch(updated, /混合风格|和队友配合/);
});

test('报告直改第 2 题，原有四题和原文不变，取消或无效输入不破坏报告', () => {
  const submit = (session, input) => submitTextTurn('football', session, input);
  const inputs = ['先回防再传球', '选第二个', 'Ｃ', '稳住比分', '我会和队友配合'];
  const report = inputs.reduce(submit, startTextDemo('football'));
  for (const bad of [0, -1, 6, 1.5, NaN, '2', null]) assert.equal(reviseFootballAnswer(report, bad), report);
  const edit = reviseFootballAnswer(report, 2);
  assert.match(edit.text, /第 2 题原选「自己射门」.*你会马上回防。第二题/);
  assert.deepEqual(edit.choices, ['传给队友', '自己射门']);
  assert.match(render(edit), /改选第 2 题/);
  assert.match(render(edit), /其余 4 题已保留/);
  const ambiguous = submit(edit, '传球还是射门');
  const retry = submit(ambiguous, '第三项');
  assert.equal(retry.report, report);
  assert.equal(reviseFootballAnswer(retry, 1), retry);
  assert.deepEqual(retry.choices, edit.choices);
  for (const cancel of ['取消改选', '不改了', '退出']) assert.equal(submit(retry, cancel), report);
  const updated = submit(retry, '第一项');
  assert.equal(updated.id, 'football.result');
  assert.match(updated.note, /第 2 题.*「第一项」对应「传给队友」/);
  assert.deepEqual(updated.answers.map(a => a.text), [inputs[0], '第一项', ...inputs.slice(2)]);
  assert.deepEqual(report.answers.map(a => a.text), inputs);
  assert.equal(updated.report, undefined);
  const result = render(updated);
  assert.match(result, /混合风格/);
  assert.match(result, /稳健防守型.*第 1、4 题/);
  assert.match(result, /团队协作型.*第 2、5 题/);
  assert.doesNotMatch(result, /自己射门|主动进攻型/);
});

test('全部 108 份报告可直改任一题，重算与完整作答一致', () => {
  let checked = 0;
  const submit = (session, input) => submitTextTurn('football', session, input);
  function walk(session) {
    if (!session.done) {
      for (const choice of session.choices) walk(submit(session, choice));
      return;
    }
    for (let i = 0; i < session.answers.length; i++) {
      const edit = reviseFootballAnswer(session, i + 1);
      const replacement = edit.choices.find(choice => choice !== session.answers[i].action);
      const result = submit(edit, replacement);
      const replay = session.answers.map((a, j) => j === i ? replacement : a.text)
        .reduce(submit, startTextDemo('football'));
      assert.deepEqual(result.answers, replay.answers);
      assert.equal(result.text, replay.text);
      assert.equal(result.done, true);
      checked++;
    }
  }
  walk(startTextDemo('football'));
  assert.equal(checked, 540);
});

test('文字答案只能以文本出现在选择记录、改选提示和报告里', () => {
  const first = submitTextTurn('football', startTextDemo('football'), '射门<img>');
  const final = Array.from({ length: 4 }).reduce(state => submitTextTurn('football', state, '射门'), first);
  for (const state of [first, reviseFootballAnswer(first), final]) {
    const html = render(state);
    assert.match(html, /射门&lt;img&gt;/);
    assert.doesNotMatch(html, /射门<img>/);
  }
  assert.match(render(final), /5 次.*第 1、2、3、4、5 题/);
});

test('长输入的计分提示只取可核对的原文片段，对话原文和时间均转义', () => {
  const text = '先回防</p><img src=x onerror=alert(1)>'.padStart(360, 'x');
  const first = submitTextTurn('football', startTextDemo('football'), text);
  assert.equal(first.answers[0].text, text);
  assert.equal(first.answers[0].fragment, '回防');
  assert.match(first.note, /「回防」/);
  const html = textDemoView({
    scenario: { id: 'football', agentName: 'Leo · 足球教练' }, session: first,
    notice: '<svg/onload=alert(1)>',
    messages: [{ role: 'user', text, time: '<b>10:00</b>' }, { role: 'assistant', text: first.text }],
  });
  assert.match(html, /先回防&lt;\/p&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;b&gt;10:00&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<img src=x|<svg\/onload/);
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
