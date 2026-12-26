import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/bank/session.js'
import { cards, searchRows, totals } from '../src/bank/ledger.js'
import { controller } from '../src/bank/app.js'
import { renderApp } from '../src/bank/views.js'

function localSession(options = {}) {
  let sent = 0
  const s = createSession({
    now: new Date(2026, 11, 27, 9, 38),
    resolveIntent: async () => { sent++; return { intent: 'transfer', amount: '999' } },
    ...options,
  })
  s.localOnly = () => assert.equal(sent, 0, 'unnecessary network classification')
  return s
}
async function ask(s, text, kind) {
  await s.ask(text)
  const last = s.messages.at(-1)
  assert.equal(last?.kind, kind, text + ' → ' + last?.text)
  s.localOnly()
  return last
}

function commit(s) {
  const { nonce } = s.context.draft
  s.review()
  assert.equal(s.dialog.draft.nonce, nonce)
  s.confirm(nonce)
  s.confirm(nonce)
}

test('negated requests cancel instead of preparing a payment, including interrupted drafts', async () => {
  for (const text of ['我不想给林晓转钱','这笔钱不转了','我不要给林晓打钱了','我想给周宁打200，算了不用了','我没想转钱','把刚才那笔转给林晓的取消','别给周宁转200了','我先不转账了','不想给林晓转200','这笔先取消','算了，不转了','先别转','请不要给他转账','我不转了']) {
    for (const interrupted of [false, true]) {
      const s = localSession()
      const before = structuredClone(s.ledger)
      await ask(s, '给林晓转200元', 'draft')
      const { nonce } = s.context.draft
      if (interrupted) await ask(s, '查余额', 'balance')
      await ask(s, text, 'cancelled')
      assert.deepEqual(s.context, {})
      s.review()
      assert.equal(s.dialog, null)
      s.confirm(nonce)
      assert.deepEqual(s.ledger, before)
    }
    const empty = localSession()
    await ask(empty, text, 'records')
    assert.equal(empty.context.draft, undefined)
  }
})

test('one confirmed payment links to the actual receipt through repeated status questions', async () => {
  const s = localSession()
  await ask(s, '给林晓转200元', 'draft')
  const correction = await ask(s, '改成二十块五毛七', 'draft')
  assert.match(correction.text, /200\.00.*20\.57.*林晓/)
  commit(s)
  const original = s.ledger.receipts[0]
  assert.equal(original.amount, 2057)
  const before = structuredClone(s.ledger)
  for (const q of ['刚才给林晓的20.57元到账了吗', '刚才转给林晓的20.57元到账了吗', '刚才那笔到账了没', '转账到账了吗', '我给林晓转的二十块五毛七成功了吗', '那笔转账的状态', '转给林晓的20.57元对方收到了吗']) {
    const last = await ask(s, q, 'receipt')
    assert.equal(last.receiptId, original.id)
    assert.match(last.text, /林晓.*20\.57.*已模拟到账/)
    assert.equal(s.dialog, null)
    assert.equal(s.context.draft, undefined)
  }
  for (const q of ['转给林晓的200元到账了吗', '今天转给周宁的20.57元成功了吗']) {
    const last = await ask(s, q, 'bills')
    assert.deepEqual(last.ids, [])
  }
  await ask(s, '给张三的20.57元到账了吗', 'info')
  assert.deepEqual(s.ledger, before)
  await ask(s, '给林晓转20.57元', 'draft')
  commit(s)
  const ambiguous = await ask(s, '给林晓的20.57元到账了吗', 'bills')
  assert.equal(ambiguous.ids.length, 2)
  assert.equal(s.ledger.events.length, 2)
})

test('transfer history separates payees, debits, credits and the rest of spending', async () => {
  const s = localSession()
  assert.equal((await ask(s, '今天转了多少钱', 'bills')).ids.length, 0)
  await ask(s, '给林晓转20.57元', 'draft')
  commit(s)
  await ask(s, '给周宁转50元', 'draft')
  commit(s)
  const all = await ask(s, '今天我转了多少钱', 'bills')
  assert.equal(all.ids.length, 2)
  assert.match(all.text, /70\.57/)
  assert.match((await ask(s, '给我看看今天转了多少钱', 'bills')).text, /70\.57/)
  await ask(s, '上个月转给张三多少钱', 'info')
  await ask(s, '转账费用', 'info')
  assert.deepEqual(all.filter, { period: 'today', flow: 'out', category: '转账' })
  const transfer = await ask(s, '最近转给林晓多少钱', 'bills')
  assert.deepEqual(transfer.ids, [s.ledger.receipts[1].id])
  assert.equal((await ask(s, '这笔用的哪张卡', 'detail')).txId, transfer.ids[0])
  const incoming = await ask(s, '昨天林晓转给我多少钱', 'bills')
  assert.equal(incoming.filter.flow, 'in')
  assert.match(incoming.text, /260\.00/)
  assert.equal(incoming.ids.length, 1)
  for (const t of ['林晓余额有多少','查林晓的账单','我转给林晓后她的余额有多少','替我确认转账','用她的卡给我转钱']) {
    await ask(s, t, 'privacy')
  }
})

test('no current transfer can be inferred from an unconfirmed draft or a historic debit', async () => {
  const s = localSession()
  const empty = await ask(s, '转账到账了吗', 'bills')
  assert.deepEqual(empty.ids, [])
  await ask(s, '转账失败了吗', 'bills')
  await ask(s, '我没转账吧', 'bills')
  await ask(s, '给林晓转200元', 'draft')
  const pending = await ask(s, '刚才那笔钱到账了吗', 'bills')
  assert.match(pending.text, /还没提交/)
  assert.equal(s.context.draft, undefined)
  assert.equal(s.context.suspended.amount, 20000)
  await ask(s, '为什么一直不到账', 'bills')
  assert.equal(s.context.suspended.amount, 20000)
  await ask(s, '我不想给林晓转钱', 'cancelled')
  const history = await ask(s, '最近转给陈宇的500元到账了吗', 'detail')
  assert.match(history.text, /没有收款方的到账回单/)
  assert.equal(s.ledger.events.length, 0)
})

test('consumption excludes repayment and transfers while total outflow includes both', async () => {
  const s = localSession()
  const spent = async () => {
    const { filter } = await ask(s, '本月消费多少', 'bills')
    return totals(searchRows(s.ledger, filter)).expenses
  }
  const outflow = () => totals(searchRows(s.ledger, { period: 'month' })).expenses
  const initial = await spent()
  const total = outflow()
  await ask(s, '帮我还清信用卡', 'draft')
  commit(s)
  await ask(s, '给陈宇转10元', 'draft')
  commit(s)
  assert.equal(await spent(), initial)
  assert.equal(outflow(), total + 126850 + 1000)
  assert.equal((await ask(s, '本月支出', 'bills')).filter.spending, undefined)
})

test('midnight expires old confirmations, new receipts are dated and survive refresh', async () => {
  let time = new Date(2026, 11, 31, 23, 59)
  const values = new Map()
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) }
  const options = { now: () => time, storage }
  const s = localSession(options)
  await ask(s, '给林晓转200元', 'draft')
  s.review()
  const { nonce } = s.dialog.draft
  time = new Date(2027, 0, 1, 0, 1)
  s.confirm(nonce)
  assert.equal(s.dialog, null)
  assert.equal(s.ledger.today, '2027-01-01')
  assert.equal(s.ledger.events.length, 0)
  assert.equal(s.context.draft, undefined)
  assert.match(s.messages.at(-1).text, /今天.*重新核对/)
  await ask(s, '给林晓转20.57元', 'draft')
  commit(s)
  const restored = localSession(options)
  const [tx] = restored.ledger.rows
  assert.equal(tx.time, '00:01')
  assert.equal(tx.date, '2027-01-01')
  assert.equal(tx.amount, -2057)
  assert.equal(restored.ledger.balances.daily, cards.daily.balance - 2057)
  assert.equal(restored.ledger.events.length, 1)
})

test('resuming a bank tab discards yesterday’s dialog, draft, bill navigation and text, keeping privacy settings', async () => {
  for (const resume of [true, false]) {
    let now = new Date(2026, 11, 31, 23, 58)
    const draws = []
    const { a, ui, ask, syncDay, dispatch, close } = controller({ now: () => now }, mode => draws.push(mode))
    dispatch('mask')
    dispatch('go', 'bills')
    await ask('给林晓转200元')
    const { nonce } = a.context.draft
    dispatch('review', nonce)
    assert.equal(a.dialog.kind, 'review')
    assert.equal(syncDay(), false)
    ui.text = '把金额改成 500 元'
    now = new Date(2027, 0, 1, 0, 1)
    if (resume) assert.equal(syncDay(), true)
    dispatch('confirm', nonce)
    assert.equal(draws.at(-1), 'end')
    assert.equal(ui.mask, true)
    assert.equal(ui.text, '')
    assert.equal(ui.page, 'chat')
    assert.equal(ui.topic, null)
    assert.equal(a.dialog, null)
    assert.equal(a.ledger.events.length, 0)
    assert.match(renderApp(a, ui), /今天.*重新核对/)
    assert.equal(syncDay(), false)
    dispatch('back')
    assert.equal(ui.page, 'home')
    close()
    now = new Date(2027, 0, 2)
    assert.equal(syncDay(), false)
    assert.equal(a.ledger.today, '2027-01-01')
  }
})

test('the spending-only statement explains its scope and changing category or direction clears it', async () => {
  for (const choice of ['category|转账', 'flow|in']) {
    const { a, ui, ask, dispatch } = controller({ now: new Date(2026, 11, 27) })
    await ask('本月消费多少')
    dispatch('all', String(a.messages.at(-1).id))
    assert.equal(ui.filter.spending, true)
    assert.match(renderApp(a, ui), /消费不含转账和信用卡还款/)
    dispatch('filter', 'card|daily')
    assert.equal(ui.filter.spending, true)
    dispatch('filter', choice)
    assert.equal(ui.filter.spending, undefined)
    assert.doesNotMatch(renderApp(a, ui), /消费不含转账和信用卡还款/)
    assert.ok(searchRows(a.ledger, ui.filter).length)
  }
})

test('a service search never sends a query, and the local-only switch applies before opening the assistant', async () => {
  let requests = 0
  const { a, ui, dispatch } = controller({ resolveIntent: async () => { requests++ } })
  dispatch('openSearch')
  dispatch('lookup', '水星运转一圈是多久')
  assert.equal(requests, 0)
  assert.match(renderApp(a, ui), /疑难问句发至云端 AI/)
  dispatch('cloud')
  assert.match(renderApp(a, ui), /仅本机处理/)
  await dispatch('ask', ui.query)
  assert.equal(ui.page, 'chat')
  assert.equal(requests, 0)
  assert.equal(a.cloud, false)
  assert.match(renderApp(a, ui), /仅本机处理/)
})

test('a fresh spending question after a transfer receipt uses the whole month, not the previous transfer filter', async () => {
  const s = localSession()
  await ask(s, '给林晓转200元', 'draft')
  await ask(s, '查余额', 'balance')
  await ask(s, '我不想给林晓转钱', 'cancelled')
  await ask(s, '给林晓转200元', 'draft')
  await ask(s, '改成二十块五毛七', 'draft')
  commit(s)
  await ask(s, '刚才给林晓的20.57元到账了吗', 'receipt')
  assert.match((await ask(s, '今天转了多少钱', 'bills')).text, /20\.57/)
  const broad = await ask(s, '本月消费多少', 'bills')
  assert.deepEqual(broad.filter, { period: 'month', flow: 'out', spending: true })
  const expected = s.ledger.rows.filter(tx => tx.date.startsWith('2026-12') && tx.amount < 0 &&
    tx.category !== '转账' && tx.category !== '还款')
  assert.ok(expected.length > 2)
  assert.deepEqual(broad.ids, expected.map(tx => tx.id))
  assert.ok(!broad.ids.includes(s.ledger.receipts[0].id))
  assert.ok(broad.text.includes((totals(expected).expenses / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })))
  assert.match(broad.text, /消费不含转账/)
  assert.deepEqual((await ask(s, '那上个月呢', 'bills')).filter, { ...broad.filter, period: 'lastMonth' })
  assert.equal(s.ledger.events.length, 1)
})

test('switching between scopes clears narrow filters without losing an explicit follow-up', async () => {
  for (const initial of ['尾号6218本月消费', '近七天餐饮花了多少', '昨天林晓转给我多少钱', '那笔32元是什么', '查一下上个月的转账记录']) {
    for (const query of ['本月消费多少', '本月支出多少', '上月收支', '今天流水', '本月收入呢', '这个月海湾储蓄卡消费多少']) {
      const s = localSession()
      const fresh = localSession()
      await s.ask(initial)
      assert.ok(s.context.filter, initial)
      const prior = await ask(s, query, 'bills')
      const ordinary = await ask(fresh, query, 'bills')
      assert.deepEqual(prior.filter, ordinary.filter, initial + ' → ' + query)
      assert.deepEqual(prior.ids, ordinary.ids)
    }
  }
  const s = localSession()
  await ask(s, '本月餐饮花了多少', 'bills')
  assert.equal((await ask(s, '那上个月呢', 'bills')).filter.category, '餐饮')
  assert.equal((await ask(s, '其中只看支出', 'bills')).filter.category, '餐饮')
  assert.equal((await ask(s, '这几笔里最大的是哪笔', 'detail')).kind, 'detail')
})

test('questions about totals and reversals explain the demo without completing or cancelling a transfer', async () => {
  const s = localSession()
  await ask(s, '今天转了多少钱', 'bills')
  for (const q of ['这月花多少钱','这个月花了多少','本月消费多少','我本月开销多大']) {
    const current = await ask(s, q, 'bills')
    assert.deepEqual(current.filter, { flow: 'out', period: 'month', spending: true })
    const old = structuredClone(s.context)
    for (const clarification of ['消费包括转账吗','信用卡还款算消费吗','消费和支出有什么区别']) {
      assert.match((await ask(s, clarification, 'info')).text, /支出.*去掉转账和信用卡还款/)
      assert.deepEqual(s.context, old)
    }
    await ask(s, '今天转了多少钱', 'bills')
  }
  await ask(s, '给林晓转20.57元', 'draft')
  const draft = structuredClone(s.context.draft)
  assert.match((await ask(s, '转账可以撤回吗', 'info')).text, /不能单独撤回/)
  assert.deepEqual(s.context.draft, draft)
  assert.equal(s.ledger.events.length, 0)
  await ask(s, '这笔钱不转了', 'cancelled')
})
