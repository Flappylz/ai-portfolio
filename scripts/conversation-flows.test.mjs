import { strict as assert } from 'node:assert';
import test from 'node:test';
import { groundedReply } from '../runtime/agent/grounded-replies.mjs';
import { voiceDetails } from '../src/voice-details.js';
import { voiceScenarios } from '../src/data/projects.js';
import { nextVoiceStep } from '../src/voice-progress.js';
import { reviseFootballAnswer, startTextDemo, submitTextTurn } from '../src/text-demo.js';
import { COMPANION_ACTIONS, createCompanionSandbox } from '../src/companion/sandbox.js';

const carrier = (...inputs) => inputs.reduce((state, input) => submitTextTurn('carrier', state, input), startTextDemo('carrier'));
const football = (...inputs) => inputs.reduce((state, input) => submitTextTurn('football', state, input), startTextDemo('football'));

test('客服按上下文给出可以直接继续的选项，每个选项都有对应回复', () => {
  for (const path of [
    [], ['家庭宽带有什么套餐？'], ['宽带价格', '北京联通'], ['宽带价格', '北京'],
    ['宽带价格', '中国移动'], ['我家宽带总断'], ['我的宽带一直断线', '看不清'], ['这个月为什么多扣钱'],
  ]) {
    const state = carrier(...path);
    assert.notEqual(state.id, 'carrier.clarify', path.join(' → '));
    assert.ok(state.choices.length);
    for (const option of state.choices) {
      const next = submitTextTurn('carrier', state, option);
      assert.notEqual(next.id, 'carrier.clarify', [...path, option].join(' → '));
      assert.notEqual(next.text, state.text, [...path, option].join(' → '));
    }
  }
});

test('资费咨询可分次补齐地区和运营商，不报价也不索取个人资料', () => {
  for (const path of [
    ['我想查一下家用宽带套餐', '北京联通'],
    ['北京移动的家庭宽带要多少钱？'],
    ['宽带价格', '中国电信', '成都'],
    ['宽带价格', '广州', '联通'],
  ]) {
    const state = carrier(...path);
    assert.equal(state.id, 'carrier.verify', path.join(' → '));
    assert.match(state.text, /官方渠道/);
    assert.doesNotMatch(state.text, /\d+元|身份证|手机号|账号|门牌/);
    for (const yes of ['好的', '需要', '是的！', '可以']) {
      const done = submitTextTurn('carrier', state, yes);
      assert.equal(done.id, 'carrier.handoff', yes);
      assert.equal(done.done, true);
      assert.deepEqual(done.choices, []);
      assert.equal(submitTextTurn('carrier', done, '我想查账单'), done);
    }
    const self = submitTextTurn('carrier', state, '暂时不用');
    assert.match(self.text, /不转人工/);
    assert.equal(submitTextTurn('carrier', self, '好的').id, 'carrier.clarify');
  }
  assert.match(carrier('我的宽带多少钱').text, /哪个城市/);
  assert.match(carrier('我家的宽带套餐').text, /哪个城市/);
  assert.equal(carrier('宽带价格', '中国移动', '好的').id, 'carrier.clarify');
  assert.equal(carrier('宽带价格', '明天天气怎么样？').id, 'carrier.clarify');
  assert.equal(carrier('宽带价格', '北京联通', '账单怎么查', '是的').id, 'carrier.clarify');
});

test('客服只在请求明确时结束咨询，拒绝转接后仍能排障', () => {
  for (const decline of ['我不需要人工客服', '别帮我转人工', '不用找真人客服', '不要转接人工客服']) {
    const state = carrier(decline);
    assert.equal(state.id, 'carrier.declined', decline);
    assert.notEqual(state.done, true);
    assert.equal(submitTextTurn('carrier', state, '我家宽带总断').id, 'carrier.broadband_offline');
  }
  for (const question of ['人工客服什么时候上班？', '怎么转人工？', '转人工要钱吗？', '不确定要不要转人工']) {
    assert.notEqual(carrier(question).done, true, question);
  }
  for (const request of ['帮我转人工客服', '可以帮我转人工吗？', '请你帮我转人工，谢谢', '麻烦帮我转接人工', '我的宽带断网了，帮我转人工']) {
    assert.equal(carrier(request).id, 'carrier.handoff', request);
  }
  assert.equal(carrier('别转人工，我家宽带总断').id, 'carrier.broadband_offline');
});

test('客服区分光信号灯、模糊描述和无关颜色，切换话题后不带入旧状态', () => {
  for (const answer of ['红灯一直在闪', '光猫亮的是红色的', '在闪红灯！', '红']) {
    assert.match(carrier('我家宽带总断', answer).text, /报修/, answer);
  }
  for (const answer of ['是绿灯', '亮的是绿色的', '不是红灯，是绿灯', '绿']) {
    assert.match(carrier('我家宽带总断', answer).text, /手机和电脑/, answer);
  }
  for (const answer of ['一红一绿', '灯不亮', '看不清', '不是红灯', '红灯还是绿灯？', '红米手机上不了网', '绿茶好喝吗']) {
    assert.notEqual(carrier('我家宽带总断', answer).id, 'carrier.signal', answer);
  }
  assert.equal(carrier('红灯').id, 'carrier.clarify');
  assert.equal(carrier('我家宽带总断', '本月账单怎么查？', '红灯').id, 'carrier.clarify');
});

test('客服引导自查三类费用，遇到账号和多个主题时不虚构查询结果', () => {
  for (const bill of ['本月账单怎么查？', '请问怎么查账单', '这个月为什么多扣钱', '我想查一下这个月账单']) {
    const state = carrier(bill);
    assert.equal(state.id, 'carrier.bill_breakdown', bill);
    const details = ['套餐月费', '套餐外费用', '一次性扣费'].map(input => submitTextTurn('carrier', state, input));
    assert.deepEqual(details.map(reply => reply.id), Array(3).fill('carrier.detail'));
    assert.equal(new Set(details.map(reply => reply.text)).size, 3);
  }
  assert.equal(carrier('流量不够用了').id, 'carrier.data_overage');
  for (const question of ['帮我查一下我的余额', '账单怎么查？还有一个宽带故障', '现在帮我办理套餐', '我的话费多少钱']) {
    const state = carrier(question);
    assert.equal(state.id, 'carrier.clarify', question);
    assert.doesNotMatch(state.text, /\d+元|已办理|已查询|已扣费/);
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

function demoFor(t, options = {}) {
  const controller = createCompanionSandbox({ actionDelayMs: 1, responseDelayMs: 1, ...options });
  t.after(() => controller.destroy());
  return controller;
}
const actionIds = (state, type) => state.events.filter(event => event.type === type).map(event => event.data.actionId);

test('小满识别六个动作的口语，连续输入和文字转写都逐个只执行一次', { timeout: 3000 }, async t => {
  const inputs = ['帮我戴副墨镜', '请比个心', '靠近一点吧', '撩一下头发', '请挥挥手', '小满，可以帮我点点头吗？'];
  const expected = COMPANION_ACTIONS.map(action => action.id);
  let count = 0;
  const completed = Promise.withResolvers();
  const demo = demoFor(t, {
    onEvent: event => {
      if (event.type === 'action_completed' && ++count === inputs.length) completed.resolve();
    },
  });
  await Promise.all(inputs.map((input, i) => i % 2 ? demo.receiveVoiceTranscript(input) : demo.chat(input)));
  assert.deepEqual(actionIds(demo.getState(), 'action_queued'), expected);
  await completed.promise;
  const state = demo.getState();
  assert.deepEqual(actionIds(state, 'action_started'), expected);
  assert.deepEqual(actionIds(state, 'action_completed'), expected);
  assert.deepEqual(state.messages.filter(m => m.role === 'user').map(m => m.text), inputs);
  assert.deepEqual(state.messages.filter(m => m.role === 'assistant').map(m => m.text), COMPANION_ACTIONS.map(a => a.response));
  assert.ok(state.events.every(event => event.simulated && event.sessionId === state.sessionId));
  assert.equal(state.currentAction, null);
  assert.deepEqual(state.actionQueue, []);
});

test('小满不执行否定、复合或询问式动作，未支持的问题不给出虚构答案', async t => {
  const demo = demoFor(t);
  await demo.chat('  ');
  assert.equal(demo.getState().status, 'idle');
  for (const text of ['不要戴上墨镜', '别挥手', '点头是什么意思', '先比心再点头', '小满，你不能撩头发', '明天天气怎么样？']) {
    const state = await demo.chat(text);
    assert.deepEqual(actionIds(state, 'action_queued'), []);
    assert.match(state.messages.at(-1).text, /还不会回答/);
  }
  assert.match((await demo.chat('你能做什么')).messages.at(-1).text, /戴上墨镜、比心、靠近镜头、撩头发、挥手、点头/);
  assert.ok(!demo.getEvents().some(event => ['knowledge_hit', 'tts_first_byte'].includes(event.type)));
});

test('小满快照不可篡改动作队列，结束时清空未播动作并拒绝后续输入', async t => {
  const demo = demoFor(t, { actionDelayMs: 100 });
  await demo.startSession();
  demo.queueAction('wave');
  const snapshot = demo.queueAction('heart');
  snapshot.currentAction.id = 'changed';
  snapshot.actionQueue[0].label = 'changed';
  snapshot.events.at(-1).data.label = 'changed';
  assert.equal(demo.getState().currentAction.id, 'wave');
  assert.equal(demo.getState().actionQueue[0].label, '比心');
  assert.equal(demo.getEvents().at(-1).data.label, '比心');
  const canceled = demo.chat('不应该出现');
  const ended = demo.endSession();
  await canceled;
  await demo.chat('你好');
  demo.queueAction('nod');
  assert.deepEqual(demo.getState(), ended);
  assert.deepEqual(ended.actionQueue, []);
  assert.equal(ended.currentAction, null);
  assert.equal(ended.status, 'ended');
});

test('小满发送后立即重置，旧消息、麦克风事件和排队动作不能串入下一场', async t => {
  const demo = demoFor(t);
  const old = await demo.startSession();
  const stale = [demo.chat('挥手'), demo.chat('点头'), demo.startListening()];
  const fresh = demo.reset();
  await Promise.all(stale);
  assert.deepEqual(demo.getState(), fresh);
  assert.notEqual(fresh.sessionId, old.sessionId);
  assert.notEqual(fresh.traceId, old.traceId);
  const next = await demo.chat('比心');
  assert.deepEqual(actionIds(next, 'action_queued'), ['heart']);
  assert.ok(next.events.every(event => event.sessionId === fresh.sessionId && event.traceId === fresh.traceId));
});

test('小满上轮延迟回复在重开后失效，新一轮无需等待旧生成器', { timeout: 3000 }, async t => {
  const entered = Promise.withResolvers();
  const delayed = Promise.withResolvers();
  const demo = demoFor(t, {
    replyGenerator: input => {
      if (input === '上一轮') {
        entered.resolve();
        return delayed.promise;
      }
      return '新的回复';
    },
  });
  const old = [demo.chat('上一轮'), demo.chat('被取消的消息')];
  await entered.promise;
  demo.destroy();
  demo.reset();
  await demo.chat('新的一轮');
  delayed.resolve('过期的回复');
  await Promise.all(old);
  assert.deepEqual(demo.getState().messages.map(message => message.text), ['新的一轮', '新的回复']);
});

test('小满生成失败后恢复等待，后续消息仍然可用', async t => {
  const demo = demoFor(t, {
    replyGenerator: text => {
      if (text === '第一条') throw new Error('reply failed');
      return '第二条回复';
    },
  });
  await assert.rejects(demo.chat('第一条'), /reply failed/);
  assert.equal(demo.getState().status, 'listening');
  const state = await demo.chat('第二条');
  assert.equal(state.messages.at(-1).text, '第二条回复');
  assert.equal(state.events.filter(event => event.type === 'assistant_transcript').length, 1);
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

test('语音客服区分欢迎语、咨询、追问和转接，后续追问重新进入意图判断', () => {
  let step = 0;
  const emit = (type, data = {}) => step = nextVoiceStep('carrier', step, { type, ...data });
  assert.equal(emit('ended'), 0);
  assert.equal(emit('agent_joined'), 1);
  assert.equal(emit('tts_text', { text: '你好，我是小岚。' }), 1);
  assert.equal(emit('partial_transcript', { text: '我想' }), 1);
  assert.equal(emit('final_transcript', { text: '  ' }), 1);
  for (const text of ['我的宽带一直断线', '本月账单怎么查？']) {
    const reply = groundedReply({ scenario: 'carrier', language: 'zh', turns: [text] });
    assert.equal(emit('final_transcript', { role: 'user', transcript: text }), 2);
    assert.equal(emit('knowledge_hit', { code: reply.id, source: 'grounded_fast_path' }), 3);
    assert.equal(emit('agent_joined'), 3);
    assert.equal(emit('tts_text', { transcript: reply.text, role: 'assistant' }), 4);
  }
  assert.equal(nextVoiceStep('carrier', step, { type: 'ended' }), 5);
  assert.equal(emit('final_transcript', { role: 'user', text: '请转人工' }), 2);
  assert.equal(emit('handoff', { simulated: true }), 5);
  assert.equal(emit('tts_text', { text: '已记录转接请求。' }), 5);
  assert.equal(emit('ended'), 5);
});

test('两种通话均有七个传递步骤和对应核对内容，场景说明分别覆盖呼入与接听', () => {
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
