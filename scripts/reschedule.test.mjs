import test from 'node:test';
import assert from 'node:assert/strict';
import { policy } from '../src/labs/policy.js';
import { advance, begin, check, clock, dateLabel, hourLabel, requests } from '../src/labs/reschedule-model.js';

test('四笔申请使用同一门店时钟，取机时间均在营业时段', () => {
  assert.equal(dateLabel(clock), '6 月 12 日 18:00');
  assert.equal(new Set(requests.map(order => order.id)).size, 4);
  assert.deepEqual(requests.map(order => check(begin(order))), ['ready', 'out', 'tooLate', 'used']);
  for (const order of requests) {
    assert.equal(order.options.length, order.stock.length);
    assert.ok(order.pickup > clock && order.options.every(time => time > order.pickup));
    for (const time of [order.pickup, ...order.options]) {
      const hour = hourLabel(time);
      assert.ok(hour >= policy.opensAt && hour < policy.closesAt);
    }
  }
});

test('提前整 24 小时仅取得复核资格，人工确认才扣库存且只写一次', () => {
  const initial = begin(requests[0]);
  assert.equal(initial.request.pickup - clock, 24);
  assert.equal(check(initial), 'ready');
  assert.equal(check(begin({ ...requests[0], pickup: clock + 23 })), 'tooLate');
  const edited = advance(initial, 'choose', 1);
  assert.deepEqual(edited.booking, { pickup: initial.request.pickup, changes: 0 });
  assert.deepEqual(edited.stock, [1, 1]);
  const approved = advance(edited, 'confirm');
  assert.deepEqual(approved.booking, { pickup: initial.request.options[1], changes: 1 });
  assert.deepEqual(approved.stock, [1, 0]);
  assert.equal(approved.closed, true);
  assert.deepEqual(initial, begin(requests[0]));
  assert.deepEqual(edited.stock, [1, 1]);
  for (const event of ['confirm', 'decline', 'handoff', 'race', 'choose']) {
    assert.equal(advance(approved, event, 0), approved);
  }
});

test('18 小时和用完次数的订单即使改选较晚时间也只允许转人工', () => {
  for (const request of requests.slice(2)) {
    const first = begin(request);
    const second = advance(first, 'choose', 1);
    assert.equal(check(second), check(first));
    for (const event of ['confirm', 'decline', 'race']) assert.equal(advance(second, event), second);
    const desk = advance(second, 'handoff');
    assert.ok(desk.closed);
    assert.deepEqual(desk.booking, first.booking);
    assert.deepEqual(desk.stock, first.stock);
    assert.equal(advance(desk, 'confirm'), desk);
  }
});

test('客户首选约满时可以转交或改选有货时段，退回不会扣减次数', () => {
  const first = begin(requests[1]);
  assert.equal(advance(first, 'confirm'), first);
  assert.equal(advance(first, 'handoff').closed, true);
  const revised = advance(first, 'choose', 1);
  assert.equal(check(revised), 'ready');
  assert.equal(advance(revised, 'handoff'), revised);
  const declined = advance(revised, 'decline');
  assert.ok(declined.closed);
  assert.deepEqual(declined.booking, first.booking);
  assert.deepEqual(declined.stock, first.stock);
  assert.equal(advance(declined, 'confirm'), declined);
});

test('确认时库存被订走，原取机时间不动，改选后重新核验', () => {
  const start = begin(requests[0]);
  const blocked = advance(start, 'race');
  assert.equal(check(blocked), 'out');
  assert.deepEqual(blocked.booking, start.booking);
  assert.deepEqual(blocked.stock, [0, 1]);
  assert.equal(advance(blocked, 'confirm'), blocked);
  const fallback = advance(blocked, 'choose', 1);
  assert.equal(check(fallback), 'ready');
  const saved = advance(fallback, 'confirm');
  assert.equal(saved.booking.pickup, start.request.options[1]);
  assert.deepEqual(saved.stock, [0, 0]);
  assert.deepEqual(begin(start.request), start);
});

test('未授权时段和未知操作不能改变订单', () => {
  const state = begin(requests[0]);
  for (const id of [0, -1, 0.5, '1', 2, undefined]) assert.equal(advance(state, 'choose', id), state);
  assert.equal(advance(state, 'direct-write'), state);
});

test('遍历所有可达快照，只有复核通过后的人工确认能改变预约', () => {
  const seen = new Set();
  const pending = requests.map(begin);
  while (pending.length) {
    const state = pending.pop();
    const key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const [action, choice] of [['choose', 0], ['choose', 1], ['confirm'], ['race'], ['handoff'], ['decline']]) {
      const next = advance(state, action, choice);
      assert.equal(JSON.stringify(state), key, '回放用的旧快照必须保持原样');
      if (state.closed) assert.equal(next, state);
      if (!state.closed && check(state) === 'ready' && action === 'confirm') {
        assert.ok(next.closed);
        assert.equal(next.booking.pickup, state.request.options[state.choice]);
        assert.equal(next.booking.changes, state.booking.changes + 1);
        assert.equal(next.stock[state.choice], state.stock[state.choice] - 1);
      } else {
        assert.deepEqual(next.booking, state.booking);
      }
      assert.ok(next.stock.every(count => count >= 0));
      pending.push(next);
    }
  }
});
