import test from 'node:test'
import assert from 'node:assert/strict'
import { controller } from '../src/bank/app.js'
import { renderApp } from '../src/bank/views.js'
import {
  createLedger, balanceAfter, capitalAmount, commit, cash, searchRows, totals, utilities, contactTail,
} from '../src/bank/ledger.js'

const now = new Date(2026, 11, 26, 12)
const bank = options => controller({ now, ...options })
function view(c) {
  const html = renderApp(c.a, c.ui)
  assert.doesNotMatch(html, /undefined|NaN|<script|href=|src=|\[object Object\]/)
  return html
}
function submit(c) {
  const { nonce } = c.a.context.draft
  c.dispatch('review', nonce)
  assert.match(view(c), /role="dialog"/)
  c.dispatch('confirm', nonce)
  assert.equal(c.a.dialog, null)
  assert.match(view(c), /模拟回执/)
  return c.a.ledger.receipts[0].id
}

test('capital amounts keep every fen without floating point rounding', () => {
  for (const [fen, words] of [
    [0, '零元整'], [1, '壹分'], [10, '壹角整'], [101, '壹元零壹分'], [110, '壹元壹角整'],
    [1050, '壹拾元伍角整'], [5603, '伍拾陆元零叁分'], [126850, '壹仟贰佰陆拾捌元伍角整'],
    [100100, '壹仟零壹元整'], [1000101, '壹万零壹元零壹分'], [2100112, '贰万壹仟零壹元壹角贰分'],
    [5000000, '伍万元整'],
  ]) assert.equal(capitalAmount(fen), '人民币' + words)
  for (const invalid of [0.1, NaN, -1, '100', 1e10]) assert.equal(capitalAmount(invalid), '')
})

test('journal balances are isolated by debit card, independent of display order and later same-minute entries', () => {
  const s = createLedger(now)
  const trips = searchRows(s, { keyword: '地铁', sort: 'largest' })
  assert.equal(balanceAfter(s, trips[0].id), 1102746)
  assert.equal(balanceAfter(s, trips.find(t => t.date === s.today).id), s.balances.daily + 3200)
  for (const t of s.rows.filter(t => t.card !== 'credit')) {
    const balance = balanceAfter(s, t.id)
    assert.ok(balance >= 0 && balance - t.amount >= 0, 'unfunded debit entry ' + t.id)
  }
  assert.equal(balanceAfter(s, s.rows.find(t => t.card === 'credit').id), null)
  assert.equal(balanceAfter(s, 'unknown'), null)
  const amounts = new Map(s.rows.map(t => [t.id, balanceAfter(s, t.id)]))
  for (const card of ['save', 'daily', 'daily']) {
    const revision = s.events.length
    const { receipt } = commit(s, { intent: 'transfer', card, contact: '林晓', amount: 501,
      nonce: 't' + revision, revision }, '21:31')
    amounts.set(receipt.id, s.balances[card])
    for (const [id, value] of amounts) assert.equal(balanceAfter(s, id), value, id)
  }
})

test('transfer details, receipt and repeat link use the same recipient, with a fresh empty amount and review', async () => {
  const c = bank()
  await c.ask('给林晓转56.03元')
  c.dispatch('choose', 'card|save')
  const nonce = c.a.context.draft.nonce
  c.dispatch('review', nonce)
  const review = view(c).split('role="dialog"')[1]
  assert.ok(review.includes('林晓 · 岚湾银行 ' + contactTail.林晓))
  assert.match(review, /人民币伍拾陆元零叁分/)
  assert.match(review, /行内实时到账/)
  c.dispatch('confirm', nonce)
  const { id } = c.a.ledger.receipts[0]
  const slip = view(c)
  assert.match(slip, /lw-slip[\s\S]*¥56.03[\s\S]*查看电子回单/)
  assert.match(slip, /今日转账限额/)
  assert.doesNotMatch(slip, /上个月呢|对比上月/)
  c.dispatch('tx', id)
  assert.match(view(c), /交易后余额[\s\S]*51,943.97/)
  assert.ok(view(c).includes('data-lw="record" data-v="' + id + '"'))
  c.dispatch('record', id)
  const saved = view(c)
  assert.match(saved, /模拟电子回单/)
  assert.match(saved, /再转一笔/)
  c.dispatch('repeat', id)
  const draft = c.a.context.draft
  assert.notEqual(draft.nonce, nonce)
  assert.equal(draft.card, 'save')
  assert.equal(draft.contact, '林晓')
  assert.equal(draft.amount, undefined)
  c.dispatch('review', draft.nonce)
  c.dispatch('confirm', nonce)
  assert.equal(c.a.dialog, null)
  assert.equal(c.a.ledger.events.length, 1)
  c.a.inputAmount('6.70')
  submit(c)
  c.dispatch('record', id)
  assert.equal(view(c), saved)
  for (const other of ['LW83060', 'LW83057', 'none']) {
    c.dispatch('repeat', other)
    assert.equal(c.ui.page, 'receipt')
  }
})

test('the two credit cycles reconcile, including after the last payment, and return to the expanded list', () => {
  const c = bank()
  c.dispatch('go', 'credit')
  const s = c.a.ledger
  for (const key of ['pending', 'issued']) {
    c.dispatch('panel', key)
    const expected = s.rows.filter(t => t.card === 'credit' && (t.date > s.statement) === (key === 'pending'))
    assert.equal(totals(expected).expenses, key === 'pending' ? s.pending : s.due)
    const html = view(c)
    assert.deepEqual(Array.from(html.matchAll(/data-lw="tx" data-v="(\w+)\|"/g), m => m[1]), expected.map(t => t.id))
    c.dispatch('tx', expected[0].id)
    assert.match(view(c), key === 'pending' ? /未出账/ : /已出账/)
    assert.doesNotMatch(view(c), /交易后余额/)
    c.dispatch('follow', expected[0].id)
    assert.deepEqual(c.a.context.ids, expected.map(t => t.id))
    c.dispatch('back')
    c.dispatch('back')
    assert.equal(c.ui.panel, key)
  }
  c.dispatch('talk', 'repay|')
  c.dispatch('choose', 'amount|full')
  const id = submit(c)
  c.dispatch('back')
  assert.match(view(c), /本期已还清/)
  assert.match(view(c), /本期已还[\s\S]*¥1,268.50/)
  c.dispatch('go', 'home', true)
  assert.match(view(c), /信用卡[\s\S]*本期已还清/)
  c.dispatch('record', id)
  assert.match(view(c), /¥1,268.50/)
  assert.doesNotMatch(view(c), /再转一笔/)
})

test('home privacy removes the amounts and computed distribution, paid utilities disappear from outstanding totals', () => {
  const c = bank()
  assert.match(view(c), /4 项待缴费[\s\S]*¥366.10/)
  assert.match(view(c), /lw-distribution/)
  c.dispatch('mask')
  assert.doesNotMatch(view(c), /80,643|1,268|366\.10|lw-distribution|19,746|2,582/)
  c.dispatch('mask')
  for (const [index, key] of Object.keys(utilities).entries()) {
    c.dispatch('go', 'utilities')
    c.dispatch('talk', 'pay|' + key)
    const id = submit(c)
    c.dispatch('back')
    assert.ok(view(c).includes('data-lw="record" data-v="' + id + '"'))
    c.dispatch('record', id)
    assert.ok(view(c).includes(utilities[key].account))
    assert.ok(view(c).includes(cash(utilities[key].amount)))
    c.dispatch('go', 'home', true)
    const left = Object.values(utilities).slice(index+1).reduce((sum,u) => sum + u.amount, 0)
    if (left) assert.ok(view(c).includes(cash(left)))
    else assert.match(view(c), /本期已缴清/)
  }
})

test('search spans services and ledger records and restores filters, while private queries stay local', async () => {
  let calls = 0
  const c = bank({ resolveIntent: async () => { calls++ } })
  assert.match(view(c), /data-lw="openSearch"/)
  c.dispatch('openSearch')
  assert.equal(c.ui.page, 'more')
  c.dispatch('lookup', '限额')
  assert.match(view(c), /data-lw="talk" data-v="setLimit"/)
  c.dispatch('lookup', '咖啡')
  assert.match(view(c), /活动中心[\s\S]*相关交易/)
  c.dispatch('matches')
  assert.deepEqual(c.ui.filter, { period: 'all', keyword: '咖啡' })
  c.dispatch('back')
  assert.equal(c.ui.query, '咖啡')
  c.dispatch('tx', 'LW83060')
  c.dispatch('follow', 'LW83060')
  assert.deepEqual(c.a.context.ids, searchRows(c.a.ledger, { keyword: '咖啡' }).map(t => t.id))
  c.dispatch('back')
  c.dispatch('back')
  c.dispatch('lookup', '"><svg onload=oops>')
  assert.match(view(c), /&lt;svg onload=oops&gt;/)
  c.dispatch('lookup', '1234567890123456')
  assert.equal(c.a.messages.at(-1).kind, 'privacy')
  assert.doesNotMatch(view(c), /1234567890123456/)
  assert.equal(calls, 0)
})

test('expense category drilldown retains period and excludes incoming transfers', () => {
  const c = bank()
  c.dispatch('go','bills')
  c.dispatch('filter', 'period|all')
  c.dispatch('panel', 'spending')
  assert.match(view(c), /data-lw="spend" data-v="转账"/)
  c.dispatch('spend', '转账')
  assert.deepEqual(c.ui.filter, { period: 'all', flow: 'out', category: '转账' })
  assert.match(view(c), /陈宇/)
  assert.doesNotMatch(view(c), /林晓/)
  assert.match(view(c), /lw-day/)
  c.dispatch('sort')
  assert.doesNotMatch(view(c), /lw-day/)
})

test('resuming from home keeps the amount and payee before and after an intervening balance query', async () => {
  const c = bank()
  await c.ask('给林晓转20元')
  c.a.inputAmount('6.70')
  for(const suspended of [false, true]) {
    if (suspended) await c.ask('查余额')
    c.dispatch('back')
    assert.equal(c.ui.page, 'home')
    assert.match(view(c), /继续办理转账/)
    c.dispatch('talk', 'transfer|')
    assert.equal(c.a.context.draft.contact, '林晓')
    assert.equal(c.a.context.draft.amount, 670)
    assert.equal(c.a.ledger.events.length, 0)
    assert.equal(c.a.dialog, null)
  }
})

test('repayment receipt amounts survive replay and subsequent settlement without resolving "minimum" again', () => {
  const data = new Map()
  const storage = { setItem: (k, v) => data.set(k, v), getItem: k => data.get(k) }
  const c = bank({storage})
  const ids = []
  for (const kind of ['minimum', 'full']) {
    c.dispatch('go','credit')
    c.dispatch('talk','repay|')
    c.dispatch('choose','amount|' + kind)
    ids.push(submit(c))
  }
  const reopened = bank({storage})
  assert.equal(reopened.a.ledger.due, 0)
  reopened.dispatch('record', ids[0])
  assert.match(view(reopened), /¥126\.85/)
  reopened.dispatch('record', ids[1])
  assert.match(view(reopened), /¥1,141\.65/)
  assert.equal(reopened.a.ledger.events.length,2)
})

test('the amount available to transfer respects the actual card balance and frozen status', () => {
  const c = bank()
  c.dispatch('talk','setLimit|daily')
  c.a.inputAmount('50000')
  submit(c)
  c.dispatch('talk','transfer|daily')
  assert.match(view(c),/今日可转 <b>¥28,643\.86/)
  c.dispatch('cancel')
  c.dispatch('talk','freeze|daily')
  submit(c)
  c.dispatch('talk','transfer|daily')
  assert.match(view(c),/今日可转 <b>¥0\.00/)
  assert.match(view(c),/已冻结/)
})
