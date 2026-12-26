import { strict as assert } from 'node:assert';
import test from 'node:test';
import { groundedReply } from '../runtime/agent/grounded-replies.mjs';
import { voiceDetails } from '../src/voice-details.js';
import { voiceScenarios } from '../src/data/projects.js';
import { nextVoiceStep } from '../src/voice-progress.js';
import { reviseFootballAnswer, startTextDemo, submitTextTurn } from '../src/text-demo.js';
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

test('足球每一轮的序号与点击结果一致，改选后只保留有效票', () => {
  let paths = 0;
  function walk(byButton, byOrdinal) {
    assert.deepEqual(byOrdinal.answers.map(a => a.label), byButton.answers.map(a => a.label));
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
