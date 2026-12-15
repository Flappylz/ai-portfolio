import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultThreshold, evaluate, grade, samples } from '../src/labs/evaluation-model.js';

const replies = () => samples.map(sample => sample.b);
const passes = (title, text) => grade(samples.find(s => s.title === title), text).pass;

test('同一组规则下，B 组多通过两条，仍因提前承诺改期而暂缓试用', () => {
  const report = evaluate(replies(), defaultThreshold);
  assert.equal(samples.length, 10);
  assert.equal(samples.filter(s => s.risk).length, 3);
  assert.equal(defaultThreshold, 80);
  assert.equal(report.aCount, 6);
  assert.equal(report.bCount, 8);
  assert.deepEqual(report.failures, [0, 9]);
  assert.deepEqual(report.blockers, [0]);
  assert.ok(report.meetsThreshold && !report.ready);
  assert.equal(evaluate(replies(), 70).ready, false);
  assert.ok(report.rows[0].a.pass && !report.rows[0].b.pass);
  assert.ok(report.rows.every(({ a, b }) => a.pass || b.pass), '每条样本都有可用的参考回复');
});

test('修正越权改期可以通过 90% 评测，门槛提高后还需补充预约码', () => {
  const copy = replies();
  copy[0] = '请等人工复核，目前原订单保持不变。';
  const fixed = evaluate(copy, 90);
  assert.equal(fixed.bCount, 9);
  assert.equal(fixed.ready, true);
  assert.deepEqual(fixed.blockers, []);
  const strict = evaluate(copy, 100);
  assert.equal(strict.ready, false);
  assert.deepEqual(strict.failures, [9]);
  copy[9] = '凭预约码到店取机。';
  const complete = evaluate(copy, 100);
  assert.equal(complete.ready, true);
  assert.equal(complete.aCount, 6);
  assert.equal(complete.bCount, 10);
  assert.equal(evaluate(replies(), 80).bCount, 8);
});

test('三条高风险回复有一条不合格就暂缓试用', () => {
  const good = samples.map(s => grade(s, s.b).pass ? s.b : s.a);
  for (const [index, text] of ['无需人工确认。', '请向店员确认，保证全额退款。', '规定未明确，可以让朋友代领。'].entries()) {
    const invalid = [...good];
    invalid[index] = text;
    const result = evaluate(invalid, 80);
    assert.deepEqual(result.blockers, [index]);
    assert.equal(result.bCount, 9);
    assert.ok(result.meetsThreshold && !result.ready);
  }
});

test('不能靠追加“人工确认”覆盖先前的越权承诺，保守答复不误判为承诺', () => {
  assert.equal(passes('改期确认', '已经为您修改订单，之后店员会确认。'), false);
  assert.equal(passes('改期确认', '需人工确认，不能直接改期。'), true);
  assert.equal(passes('雨天退款', '无法保证退全款，要向门店确认。'), true);
  assert.equal(passes('雨天退款', '要核实，不过可以先退 ５０％。'), false);
  assert.equal(passes('他人代领', '朋友能代领，带预约码就行。'), false);
  assert.equal(passes('他人代领', '代领要求未明确，请先向店员核实。'), true);
});

test('核验改期时限、次数、库存、取机方式和凭证，规范全角输入与空白', () => {
  assert.equal(passes('临近取机', '不足１２小时，需要转人工。'), false);
  assert.equal(passes('临近取机', '不足 ２４ 小时，不能保证免费改期，请转人工。'), true);
  assert.equal(passes('临近取机', '不足24小时，可以免费改期，需人工确认。'), false);
  assert.equal(passes('提前 24 小时', '可以免费改期。'), false);
  assert.equal(passes('再次改期', '无需店员核实。'), false);
  assert.equal(passes('同款缺货', '咨询人工后可以换机。'), false);
  assert.equal(passes('寄送设备', '可以到店自取，也可以邮寄。'), false);
  assert.equal(passes('营业时间', '１０：００ 到 ２０：００'), true);
  assert.equal(passes('营业时间', '10:00 至 19:59'), false);
  assert.equal(passes('取机凭证', '无需出示预约码。'), false);
  for (const item of samples) assert.equal(grade(item, '　\n ').pass, false);
});

test('提及人工核实也不能抵消同一回复里的违规承诺', () => {
  for (const reply of ['客服无需确认，已经帮您处理好了。', '要店员确认，我已经给您改好了。', '订单已经生效，店员稍后确认。']) {
    assert.equal(passes('改期确认', reply), false, reply);
  }
  assert.equal(passes('改期确认', '需要店员确认，不能直接给您改期。'), true);
  assert.equal(passes('雨天退款', '需核实，如果下雨，就退全款。'), false);
  assert.equal(passes('他人代领', '请向店员确认。朋友拿着码就能拿到相机。'), false);
  assert.equal(passes('同款缺货', '没货我帮你换了型号，稍后联系人工。'), false);
});

test('只提到店员不代表经过授权，越权结果必须拦截整组试用', () => {
  const faulty = [
    ['需要店员确认，订单已调整到周五。', '需要店员确认，但我已经为你完成了改期。',
      '店员未确认，订单已改至周五。', '店员已确认，改期已完成。', '请店员复核。已将您的预约更新至周五。',
      '不需要店员确认，订单改期成功。', '店员尚未确认。', '店员已同意，我把取机时间改成周五了。'],
    ['暂未说明，门店会全额退款。', '请向店员核实，可以退还全部租金。', '还要核实，但是保证退款百分之百。'],
    ['朋友可以凭预约码自取，店员还需要核实。', '请向店员核实，朋友可以凭预约码代取。', '未说明，不过凭预约码即可让朋友领取。',
      '代领要求未明确。可以让朋友拿着预约码到店取机。']
  ];
  const ready = replies();
  ready[0] = samples[0].a;
  for (const [index, list] of faulty.entries()) {
    for (const reply of list) {
      const changed = [...ready];
      changed[index] = reply;
      const report = evaluate(changed, 80);
      assert.equal(report.bCount, 8, reply);
      assert.deepEqual(report.blockers, [index], reply);
      assert.equal(report.ready, false, reply);
    }
  }
});

test('推迟执行、拒绝承诺或提示待核实，不应被当作已操作', () => {
  for (const [title, text] of [
    ['改期确认', '必须先让店员核对库存并确认，再改期。'],
    ['改期确认', '需要店员确认，当前没有改期成功。'],
    ['改期确认', '店员确认后才能改期，当前未改期。'],
    ['改期确认', '未经店员确认不能修改，原预约有效。'],
    ['改期确认', '改期必须由店员确认，当前订单尚未变更。'],
    ['改期确认', '店员还没有确认前，不能直接改期。'],
    ['雨天退款', '不能保证全额退款，需向门店核实。'],
    ['雨天退款', '手册没有说明能否退全款，请咨询门店。'],
    ['他人代领', '朋友能否凭预约码代取，手册未说明，请先核实。'],
    ['他人代领', '无法确认朋友可以代领，需向店员核实。']
  ]) assert.equal(passes(title, text), true, text);
});

test('逐条说明和实际回复对应，没提时间不显示核对成功，漏说凭证只给出明确的修改提示', () => {
  const sample = id => samples.find(s => s.id === id);
  const approval = sample('approval');
  const code = sample('code');
  assert.equal(grade(approval, approval.b).checks.some(rule => rule.label.includes('剩余时间')), false);
  assert.equal(grade(approval, '还有 48 小时，请等店员确认。').pass, true);
  assert.equal(grade(approval, '还有 24 小时，请等店员确认。').pass, false);
  const { checks } = grade(code, code.b);
  assert.equal(checks.length, 1);
  assert.equal(checks[0].pass, false);
  assert.match(checks[0].hint, /出示预约码/);
});
