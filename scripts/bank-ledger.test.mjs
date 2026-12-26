import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createLedger, commit, problem, searchRows, totals, assets, available, minimum, unread,
  cards, utilities, offers, rewards, persist, restore, storageKey, outstanding, dateKey,
} from '../src/bank/ledger.js'

const now = new Date(2026, 11, 26, 12)
const newLedger = () => createLedger(now)
const transfer = { intent: 'transfer', card: 'daily', contact: '林晓', amount: 2345 }
const command = (s, value) => ({ ...value, revision: s.events.length, nonce: 'test-' + s.events.length })
function apply(s, value) {
  const result = commit(s, command(s, value), '10:45')
  assert.equal(result.error, undefined)
  assert.equal(s.receipts[0], result.receipt)
  return result.receipt
}
function reject(s, value, message) {
  const before = JSON.stringify(s)
  assert.match(commit(s, command(s, value)).error, message)
  assert.equal(JSON.stringify(s), before, 'rejection must be atomic')
}

test('credit ledger reconciles against posted and unbilled amounts, stored in integer fen', () => {
  const s = newLedger()
  const credit = searchRows(s, {card:'credit'})
  assert.equal(totals(credit).expenses, s.due + s.pending)
  assert.equal(cards.credit.total, available(s) + s.due + s.pending)
  assert.equal(assets(s), 8064386)
  assert.equal(s.dueDate, '01/03')
  assert.equal(new Set(s.rows.map(r => r.id)).size, s.rows.length)
  assert.ok(s.rows.every(row => Number.isSafeInteger(row.amount)))
  const { breakdown, expenses } = totals(s.rows)
  assert.equal(Object.values(breakdown).reduce((a, b) => a + b), expenses)
})

test('date and category filters include the seven day boundary, leap day and year rollover', () => {
  for (const day of [new Date(2027, 0, 1), new Date(2028, 2, 1), new Date(2026, 10, 30)]) {
    const s = createLedger(day)
    const week = searchRows(s, {period:'week'})
    assert.equal(week.at(-1).date, dateKey(day, -6))
    assert.ok(week.every(row => row.date <= s.today && row.date >= dateKey(day, -6)))
    const last = searchRows(s, {period:'lastMonth'})
    assert.ok(last.length && last.every(row => row.date.slice(0,7) === dateKey(new Date(day.getFullYear(),day.getMonth(),0)).slice(0,7)))
    assert.equal(searchRows(s, {period:'yesterday'})[0].date, dateKey(day,-1))
    if (day.getDate() === 1) assert.equal(searchRows(s, {period:'today'}).length, searchRows(s,{period:'month'}).length)
  }
  assert.equal(searchRows(createLedger(new Date(2028, 2, 1)), {period:'yesterday'})[0].date, '2028-02-29')
})

test('keywords, card suffix, category, amount and flow compose without reordering the ledger', () => {
  const s = newLedger()
  const ids = s.rows.map(row => row.id)
  const top = searchRows(s, {sort:'largest', card:'credit', category:'餐饮', flow:'out'})
  assert.equal(top[0].amount,-23600)
  assert.deepEqual(s.rows.map(row => row.id), ids)
  for (const keyword of ['32.00','lw83060','咖啡','6218','餐饮']) {
    assert.equal(searchRows(s,{keyword,period:'today',amount:3200})[0].id, ids[0])
  }
  assert.deepEqual(searchRows(s,{category:'餐饮',flow:'in'}),[])
})

test('single-use revision, fee-free settlement, duplicate and stale confirmations', () => {
  const s = newLedger()
  const before = assets(s)
  const d = command(s, transfer)
  const n = unread(s)
  const r = commit(s, d).receipt
  assert.equal(assets(s), before - transfer.amount)
  assert.equal(s.used.daily, transfer.amount)
  assert.equal(s.rows[0].id, r.id)
  assert.equal(s.notices[0].id, r.id)
  assert.equal(unread(s), n + 1)
  assert.match(commit(s,d).error, /已处理/)
  assert.match(commit(s,{...d,nonce:'new'}).error, /重新核对/)
  assert.match(commit(s,{...d,revision:1}).error, /已处理/)
  assert.equal(s.receipts.length,1)
  assert.equal(assets(s),before - transfer.amount)
})

test('reject invalid amounts, unknown cards and contacts, unsupported commands and overdraw', () => {
  const s = newLedger()
  for (const amount of [0,-1,1.01,NaN,Infinity,'11',null,undefined,Number.MAX_SAFE_INTEGER + 5]) {
    reject(s, {...transfer,amount},/金额/)
  }
  for (const card of ['__proto__','toString','unknown',null,'credit']) reject(s,{...transfer,card},/卡/)
  reject(s,{...transfer,contact:'没有此人'},/收款人/)
  reject(s,{intent:'confirm'},/未开放/)
  reject(s,{intent:'ticket',item:'toString'},/咨询/)
  reject(s,{intent:'pay',card:'daily',item:'constructor'},/项目/)
  reject(s,{...transfer,amount:1000001},/额度/)
  apply(s,{intent:'setLimit',card:'daily',amount:5000000})
  reject(s,{...transfer,amount:s.balances.daily + 1},/余额不足/)
  apply(s,{...transfer,amount:s.balances.daily})
  assert.equal(s.balances.daily,0)
  reject(s,{intent:'repay',card:'daily',amount:'full'},/余额不足/)
})

test('daily quota is cumulative and isolated from utilities, payments and other cards', () => {
  const s = newLedger()
  const change = {intent:'setLimit',card:'daily'}
  for (const amount of [9999,10001,5000001]) reject(s,{...change,amount},/整数/)
  apply(s,{...change,amount:20000})
  apply(s,{...transfer,amount:19999})
  apply(s,{...transfer,amount:1})
  reject(s,{...transfer,amount:1},/额度/)
  reject(s,{...change,amount:10000},/低于/)
  apply(s,{...transfer,card:'save'})
  apply(s,{intent:'pay',item:'water',card:'daily'})
  assert.equal(s.used.daily,20000)
  assert.equal(s.used.save,2345)
})

test('freeze gates new payments, rechecks status at commit, unfreeze restores spending', () => {
  const s = newLedger()
  for (const card of Object.keys(cards)) {
    const freeze = {intent:'freeze',card}
    const thaw = {intent:'unfreeze',card}
    reject(s,thaw,/正常/)
    apply(s,freeze)
    reject(s,freeze,/已经冻结/)
    if (card !== 'credit') {
      reject(s,{...transfer,card},/已冻结/)
      reject(s,{intent:'pay',item:'phone',card},/已冻结/)
      reject(s,{intent:'setLimit',card,amount:50000},/已冻结/)
    }
    apply(s,thaw)
    if (card !== 'credit') assert.equal(problem(s,{...transfer,card}),'')
  }
})

test('utility payments use simulated amount regardless of free text and cannot be duplicated', () => {
  const s = newLedger()
  for (const item of Object.keys(utilities)) {
    const d = {intent:'pay',card:'daily',item,amount:1}
    const before = assets(s)
    apply(s,d)
    assert.equal(assets(s), before - utilities[item].amount)
    reject(s,d,/已缴清/)
  }
  assert.deepEqual(outstanding(s),[])
  assert.equal(s.used.daily,0)
})

test('partial, minimum and full credit payment preserve available credit arithmetic', () => {
  const s = newLedger()
  const pay = {intent:'repay',card:'save'}
  const before = assets(s)
  const due = s.due
  const credit = available(s)
  reject(s,{...pay,amount:due+1},/超过/)
  apply(s,{...pay,amount:100})
  assert.equal(minimum(s),12585)
  apply(s,{...pay,amount:'minimum'})
  assert.equal(minimum(s),0)
  reject(s,{...pay,amount:'minimum'},/最低/)
  apply(s,{...pay,amount:'full'})
  assert.equal(assets(s),before-due)
  assert.equal(s.due,0)
  assert.equal(available(s),credit+due)
  reject(s,{...pay,amount:'full'},/还清/)
})

test('coupons require registration, registration credits exactly once and redemption is bounded', () => {
  const s = newLedger()
  const before = s.points
  for (const item of Object.keys(offers)) {
    reject(s,{intent:'claim',item},/先报名/)
    apply(s,{intent:'join',item})
    reject(s,{intent:'join',item},/已经报名/)
    apply(s,{intent:'claim',item})
    reject(s,{intent:'claim',item},/券包/)
  }
  assert.equal(s.points,before+150)
  for (const item of Object.keys(rewards)) {
    apply(s,{intent:'redeem',item})
    reject(s,{intent:'redeem',item},/一次/)
  }
  assert.equal(s.points,30)
  const second = newLedger()
  apply(second,{intent:'redeem',item:'film'})
  reject(second,{intent:'redeem',item:'tea'},/积分不足/)
})

test('session replay persists business state and read receipts, rejects tampering and expires on a new day', () => {
  const s = newLedger()
  apply(s,transfer)
  apply(s,{intent:'join',item:'coffee'})
  apply(s,{intent:'ticket',item:'payment'})
  s.notices[1].read = true
  let data
  const store = { setItem(key,value) { assert.equal(key, storageKey); data = value }, getItem: () => data }
  persist(s,store)
  const copy = restore(store,now)
  assert.deepEqual(copy.receipts,s.receipts)
  assert.deepEqual(copy.balances,s.balances)
  assert.equal(unread(copy),unread(s))
  assert.equal(restore(store,new Date(2026,11,27)).events.length,0)
  const corrupt = JSON.parse(data)
  corrupt.events[1].intent = 'commit'
  data = JSON.stringify(corrupt)
  assert.deepEqual(restore(store,now),newLedger())
  for (data of ['{', '[]', 'null', '1']) assert.deepEqual(restore(store,now),newLedger())
  const blocked = {getItem(){throw Error()},setItem(){throw Error()}}
  assert.doesNotThrow(() => persist(s,blocked))
  assert.deepEqual(restore(blocked,now),newLedger())
})

test('calendar weeks start on Monday and differ from the trailing seven days',()=>{
  const s = createLedger(new Date(2026,11,28,12))
  const last = searchRows(s,{period:'lastWeek'})
  assert.equal(last[0].date,'2026-12-27')
  assert.equal(last.at(-1).date,'2026-12-21')
  assert.equal(searchRows(s,{period:'thisWeek'}).length,searchRows(s,{period:'today'}).length)
  assert.equal(searchRows(s,{period:'week'}).at(-1).date,'2026-12-22')
  assert.equal(totals(s.rows.filter(tx=>tx.card==='credit' && tx.date<=s.statement)).expenses,s.due)
  assert.equal(totals(s.rows.filter(tx=>tx.card==='credit' && tx.date>s.statement)).expenses,s.pending)
})

test('morning transactions never display a future time or move after a new payment on refresh', () => {
  const noon = newLedger()
  for (const [hours, minutes] of [[0, 0], [0, 1], [1, 26], [8, 43], [8, 45], [12, 0]]) {
    const early = new Date(2026, 11, 26, hours, minutes)
    const time = early.toTimeString().slice(0, 5)
    const s = createLedger(early)
    assert.ok(s.rows[0].time <= time && s.rows[1].time <= s.rows[0].time)
    if (time >= '08:45') assert.equal(s.rows[0].time, '08:42')
    assert.deepEqual(totals(s.rows), totals(noon.rows))
    assert.equal(commit(s, command(s, transfer), time).error, undefined)
    let state
    const storage = { setItem: (_, data) => { state = data }, getItem: () => state }
    persist(s, storage)
    assert.deepEqual(restore(storage, now).rows, s.rows)
    const legacy = JSON.parse(state)
    delete legacy.openedAt
    state = JSON.stringify(legacy)
    assert.deepEqual(restore(storage, now).rows, s.rows)
  }
})
