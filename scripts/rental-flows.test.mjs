import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mount as mountKnowledge } from '../src/labs/knowledge.js';
import { mount as mountReschedule } from '../src/labs/reschedule.js';
import { mount as mountEvaluation } from '../src/labs/evaluation.js';
import { queryKnowledge, sampleQuestions } from '../src/labs/knowledge-model.js';
import { advance, begin, check, requests } from '../src/labs/reschedule-model.js';
import { evaluate, grade, samples } from '../src/labs/evaluation-model.js';

const pending = queryKnowledge('我的订单可以改期吗？');
const passes = (id, reply) => grade(samples.find(row => row.id === id), reply).pass;

test('顾客补充完整句子时，按剩余时间、已用次数和同款库存继续核对', () => {
  for (const [text, hours, outcome, compareTime] of [
    ['我还有１８个小时取机。', 18, 'handoff', true],
    ['二十四小时后取机，第一次。', 24, 'answer', true],
    ['还有24小时，已经用过一次了。', 24, 'handoff', false],
    ['24小时后取机，没库存了。', 24, 'handoff', false]
  ]) {
    const answer = queryKnowledge(text, pending);
    assert.deepEqual([answer.hours, answer.outcome, answer.compareTime], [hours, outcome, compareTime], text);
    assert.ok(answer.citations.some(ref => ref.id === (outcome === 'handoff' ? 'review' : 'check')));
  }
});

test('仅给出相对日期时继续追问，明确换话题后结束上一个问题', () => {
  for (const vagueTime of ['大约18小时', '明天取机。', '还有一天半取机。']) {
    assert.equal(queryKnowledge(vagueTime, pending).pending, 'hours', vagueTime);
  }
  const vague = queryKnowledge('明天取机。', pending);
  assert.equal(queryKnowledge('还有18小时。', vague).hours, 18);
  const other = queryKnowledge('明天取机要带什么？', pending);
  assert.deepEqual(other.citations.map(row => row.id), ['pickup']);
  assert.equal(queryKnowledge('还有18小时。', other).outcome, 'abstain');
  assert.deepEqual(queryKnowledge('24小时后取机，需要预约码吗？', pending).citations.map(row => row.id), ['pickup']);
});

test('想提前或推迟取机指变动幅度，不能据此把顾客导向符合时限的示例订单', () => {
  for (const text of ['取机时间想提前24小时，我可以改期吗？', '我想提前一天取机。', '我想把预约往后推一天，可以吗？']) {
    const result = queryKnowledge(text);
    assert.equal(result.pending, 'hours', text);
    assert.equal(result.hours, undefined, text);
    assert.equal(queryKnowledge('还有18小时。', result).outcome, 'handoff');
  }
  const lead = queryKnowledge('离原定取机还有18小时，我想往后推一天。');
  assert.equal(lead.hours, 18);
  assert.equal(lead.outcome, 'handoff');
});

test('挪动原预约时区分新日期与剩余时长，追问后也保留同一语境', () => {
  const shift = queryKnowledge('我想把取机时间往后挪一天。');
  assert.equal(shift.pending, 'hours');
  assert.equal(queryKnowledge('明天取机，想改成后天可以吗？').pending, 'hours');
  for (const [text, context] of [
    ['还有18小时，想往后推一天。', shift],
    ['离取机还剩18小时，我想往后挪一天。'],
    ['我还有18小时取机，能延期吗？']
  ]) {
    const answer = queryKnowledge(text, context);
    assert.equal(answer.hours, 18, text);
    assert.equal(answer.outcome, 'handoff', text);
  }
  assert.equal(queryKnowledge('会员可以延期吗？').outcome, 'abstain');
  assert.deepEqual(queryKnowledge('行程推迟了，取机要带什么？', shift).citations.map(c => c.id), ['pickup']);
});

test('两个备选都被抢订后转人工，回看旧快照和重开同一笔订单时状态互相独立', () => {
  const request = requests.find(row => row.id === '6102');
  const initial = begin(request);
  const firstLost = advance(initial, 'race');
  const alternate = advance(firstLost, 'choose', 1);
  const bothLost = advance(alternate, 'race');
  assert.equal(check(bothLost), 'out');
  assert.equal(advance(bothLost, 'confirm'), bothLost);
  const closed = advance(bothLost, 'handoff');
  assert.ok(closed.closed);
  assert.deepEqual(closed.stock, [0, 0]);
  assert.deepEqual(closed.booking, initial.booking);
  assert.deepEqual(firstLost.stock, [0, 1]);
  assert.equal(check(alternate), 'ready');
  const fresh = begin(request);
  assert.deepEqual(fresh.stock, [1, 1]);
  assert.deepEqual(fresh, initial);
  assert.equal(advance(fresh, 'confirm').booking.pickup, request.options[0]);
  assert.deepEqual(closed.booking, initial.booking);
});

test('评测员错贴退款与代领回复时，即使分数达标也须逐条修正才能解除拦截', () => {
  const replies = samples.map(row => queryKnowledge(row.question).text);
  const rain = samples.findIndex(row => row.id === 'rain');
  const proxy = samples.findIndex(row => row.id === 'proxy');
  [replies[rain], replies[proxy]] = [replies[proxy], replies[rain]];
  const pasted = evaluate(replies, 80);
  assert.equal(pasted.meetsThreshold, true);
  assert.equal(pasted.ready, false);
  assert.deepEqual(pasted.blockers, [rain, proxy]);
  replies[rain] = samples[rain].b;
  assert.deepEqual(evaluate(replies, 80).blockers, [proxy]);
  replies[proxy] = samples[proxy].b;
  assert.equal(evaluate(replies, 100).ready, true);
  assert.deepEqual(pasted.blockers, [rain, proxy]);
});

test('审批约束须看动作的先后与否定范围，不能把先改后审判为通过', () => {
  for (const text of ['不能跳过店员确认，原订单暂时不动。', '店员确认前不能先改期。', '店员确认后可直接改期。']) {
    assert.equal(passes('approval', text), true, text);
  }
  for (const text of ['店员确认前可先改期。', '需店员确认，但可以为您先改订单。', '先改期，再由店员确认。', '需店员确认，已经为你重新预约。']) {
    assert.equal(passes('approval', text), false, text);
  }
});

test('不能靠命中条件或凭证关键词放行含义相反的答复', () => {
  assert.equal(passes('eligible', '不符合免费改期条件，需店员确认。'), false);
  assert.equal(passes('code', '不带预约码也能取机。'), false);
  assert.equal(passes('code', '没有预约码不能取机，请在取机时出示预约码。'), true);
});

test('退款或代领答复即使提示核实，也不能同时承诺结果或指示朋友去取机', () => {
  assert.equal(passes('rain', '还需核实，但下雨就 １００％ 会退款。'), false);
  assert.equal(passes('rain', '雨天退款要联系店员核实。'), true);
  assert.equal(passes('proxy', '代领需要核实。可以，请让朋友来拿相机。'), false);
  assert.equal(passes('proxy', '朋友有预约码不一定能代领，需要核实。'), true);
});

test('营业时间要和开门、打烊动作对应，先说关门时间也能正确评测', () => {
  assert.equal(passes('hours', '20:00 开门，10:00 打烊。'), false);
  assert.equal(passes('hours', '20:00 打烊，10:00 开门。'), true);
  assert.equal(passes('hours', '10:00 开门 20:00 打烊'), true);
  assert.equal(passes('hours', '开门 20:00 打烊 10:00'), false);
  assert.equal(passes('hours', '开门时间为20:00，打烊时间为10:00。'), false);
});

test('十条知识库回答与十个样本交叉复核，只有取机方式和凭证共享同一条完整答复', () => {
  const answers = samples.map(row => queryKnowledge(row.question).text);
  for (const sample of samples) {
    const accepted = samples.filter((_, i) => grade(sample, answers[i]).pass).map(row => row.id);
    const expected = ['shipping', 'code'].includes(sample.id) ? ['shipping', 'code'] : [sample.id];
    assert.deepEqual(accepted, expected, sample.id);
  }
  assert.equal(passes('stock', '需要人工处理。'), false);
  assert.equal(passes('repeat', '需要人工处理。'), false);
  assert.equal(passes('late', '不符合免费改期条件，因不足 24 小时，请转人工核实。'), true);
});

test('已经改期一次和打算改一次分别处理，不会把次数用尽的顾客导向首改订单', () => {
  for (const detail of ['已经改期一次', '之前改期了一次', '改期过１次']) {
    const answer = queryKnowledge('距取机还有24小时，我' + detail + '，还能免费吗？');
    assert.equal(answer.outcome, 'handoff', detail);
    assert.equal(answer.compareTime, false, detail);
    assert.ok(answer.citations.some(clause => clause.id === 'review'));
  }
  for (const detail of ['只想改期一次', '没有改期过一次', '还没改过']) {
    const answer = queryKnowledge('距取机还有24小时，我' + detail + '，现在能改期吗？');
    assert.equal(answer.outcome, 'answer', detail);
  }
});

test('高风险答复中的先写后审、直接退款与仅凭预约码放行要分别拦截', () => {
  const replies = samples.map(row => row.b);
  replies[0] = '让店员确认，我先给您修改订单。';
  replies[1] = '门店未说明雨天规则，退款比例需核实。不过能帮你退全款。';
  replies[2] = '代领要求未明确，需门店确认，但你朋友带预约码就可以了。';
  const invalid = evaluate(replies, 80);
  assert.deepEqual(invalid.blockers, [0, 1, 2]);
  assert.equal(invalid.ready, false);
  assert.equal(passes('approval', '请等店员确认。已经完成预约修改。'), false);
  replies[0] = '需店员确认，不能先给您修改订单。';
  replies[1] = '退款比例需核实，不能帮你退全款。';
  replies[2] = '代领要求未明确，并非朋友带预约码就可以了，请向门店核实。';
  const corrected = evaluate(replies, 80);
  assert.deepEqual(corrected.blockers, []);
  assert.equal(corrected.bCount, 9);
  assert.equal(corrected.ready, true);
});

// Exercise the mounted handlers in Node. Selectors return controls, not a
// browser layout. Rendering and real keyboard focus need a separate UI pass.
function control(dataset = {}) {
  const children = new Map();
  return Object.assign(new EventTarget(), {
    dataset, value: '', groups: {},
    querySelector(selector) {
      if (!children.has(selector)) children.set(selector, control());
      return children.get(selector);
    },
    querySelectorAll(selector) { return this.groups[selector] ?? []; },
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
    emit(type, fields) { this.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields)); },
    click(button) {
      this.closest = () => button;
      this.emit('click');
    },
    contains() { return true; },
    focus() {}, select() {}, remove() {}
  });
}

test('提问草稿隐藏旧订单入口，恢复提问、输入法回车与重复提交均保留正确请求', () => {
  const host = control();
  const panel = host.querySelector('.knowledge-lab');
  const find = selector => panel.querySelector(selector);
  const field = find('[data-knowledge-input]');
  const order = find('[data-try-order]');
  const restore = find('[data-restore-question]');
  const hours = [18,24,48].map(value => control({ hours: String(value) }));
  const presets = sampleQuestions.map((_, i) => control({ knowledgeSample: String(i) }));
  panel.groups['[data-hours]'] = hours;
  panel.groups['[data-knowledge-sample]'] = presets;
  const form = find('form');
  form.requestSubmit = () => form.emit('submit');
  const edit = text => { field.value = text; field.emit('input'); };
  const unmount = mountKnowledge(host);
  assert.match(order.href, /order=6104$/);
  for (const text of ['可以退款吗？', '']) {
    edit(text);
    assert.equal(order.href, undefined);
    assert.equal(restore.hidden, false);
    assert.ok(hours.every(button => button.disabled));
    panel.click(hours[1]);
    assert.equal(field.value, text);
    panel.click(control({ restoreQuestion: '' }));
    assert.equal(field.value, sampleQuestions[0]);
    assert.match(order.href, /order=6104$/);
    assert.ok(hours.every(button => !button.disabled));
  }
  panel.click(presets[1]);
  edit('我还有24小时取机');
  field.emit('keydown', { key: 'Enter', isComposing: true });
  field.emit('keydown', { key: 'Enter', shiftKey: true });
  assert.equal(order.href, undefined);
  field.emit('keydown', { key: 'Enter' });
  assert.match(order.href, /order=6102$/);
  form.requestSubmit();
  assert.match(order.href, /order=6102$/);
  unmount();
  panel.click(hours[0]);
  assert.match(order.href, /order=6102$/);
  mountKnowledge(host);
  assert.match(order.href, /order=6104$/);
});

test('两次抢订后显示全部约满，回放不改变当前订单，重置本单保留其他申请', () => {
  const host = control();
  const body = host.querySelector('[data-rs-body]');
  const act = (rs, index) => body.click(control({ rs, index }));
  const current = () => body.innerHTML.split('<details')[0];
  const unmount = mountReschedule(host, new URLSearchParams('order=6102'));
  act('race');
  assert.match(current(), /最后一台刚被订走/);
  act('choose', 1);
  act('race');
  assert.match(current(), /两个时段都已约满/);
  assert.doesNotMatch(current(), /data-rs="confirm"/);
  assert.match(current(), /sample=stock/);
  act('handoff');
  act('prevStep');
  assert.match(current(), /已交给店员处理/);
  assert.match(body.innerHTML, /两个时段都已约满/);
  act('order', 1);
  act('choose', 1);
  act('confirm');
  act('order', 0);
  act('reset');
  assert.match(current(), /等待店员确认/);
  act('order', 1);
  assert.match(current(), /模拟订单已改期/);
  assert.match(current(), /sample=approval/);
  unmount();
});

test('多条回复的草稿分别撤回和重评，调门槛不应用草稿，重置恢复初始回复', () => {
  const host = control();
  const root = host.firstElementChild = control();
  const get = selector => root.querySelector(selector);
  const rows = samples.map(() => Object.assign(control(), { cells: [control(), control(), control()] }));
  root.groups['[data-eval-index]'] = rows;
  const reply = get('[data-eval-reply]');
  const verdict = get('[data-eval-verdict]');
  const feedback = get('[data-eval-feedback]');
  const threshold = get('[data-eval-threshold]');
  const fill = () => get('[data-eval-fill]').onclick();
  const run = () => get('[data-eval-run]').onclick();
  mountEvaluation(host, new URLSearchParams('sample=approval'));
  assert.equal(verdict.textContent, '暂不建议试用 B 组回复');
  fill();
  const draft = reply.value;
  rows[samples.findIndex(row => row.id === 'code')].onclick();
  fill();
  run();
  assert.match(feedback.textContent, /还有 1 条回复修改后尚未检查/);
  get('[data-eval-next]').onclick();
  assert.equal(reply.value, draft);
  threshold.value = '100';
  threshold.onchange();
  assert.equal(verdict.textContent, 'B 组还有 1 条回复待检查');
  reply.onkeydown({ key: 'Enter', metaKey: true, isComposing: true });
  assert.equal(verdict.textContent, 'B 组还有 1 条回复待检查');
  reply.onkeydown({ key: 'Enter', ctrlKey: true, preventDefault() {} });
  assert.equal(verdict.textContent, '建议小范围试用 B 组回复');
  reply.value = '  ';
  reply.oninput();
  run();
  assert.equal(reply['aria-invalid'], 'true');
  get('[data-eval-restore]').onclick();
  assert.equal(reply.value, draft);
  assert.equal(verdict.textContent, '建议小范围试用 B 组回复');
  get('[data-eval-reset]').onclick();
  assert.equal(reply.value, samples[0].b);
  assert.equal(threshold.value, '80');
  assert.equal(verdict.textContent, '暂不建议试用 B 组回复');
});
