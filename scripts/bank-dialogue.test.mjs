import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/bank/session.js'
import { cents, classify, isPrivate, modelIntent, parseIntent } from '../src/bank/intent.js'
import { cards, problem, searchRows } from '../src/bank/ledger.js'

const make = options => createSession({now:new Date(2026,11,26,12),...options})
async function say(s, text, kind) {
  await s.ask(text)
  if (kind) assert.equal(s.messages.at(-1).kind,kind,text)
  return s.context.draft
}
function finish(s) {
  assert.equal(problem(s.ledger,s.context.draft),'')
  s.review()
  return s.confirm(s.dialog.draft.nonce)
}
test('local Chinese routing distinguishes queries from business instructions', () => {
  const phrases = {
    balance:['查一下余额','我的存款还有多少','你好，帮我看下卡里还有多少钱','总资产','查海湾储蓄卡余额'],
    limits:['今天最多能转多少','转账限额是多少','我可以转多少钱'],
    credit:['信用卡还欠多少','最低还款多少','几号还款','信用卡还有多少额度','信用卡账单'],
    transfer:['给林晓转账','我想转一笔钱','帮我打钱给周宁','给陈宇打300块','转账','汇款'],
    bills:['查账单','昨天花了多少','查一下上个月的转账记录','本月工资收入','消费明细','那笔32元是什么'],
    stats:['分析一下收支','本月钱花在哪了','上月支出分类'],
    cards:['看看我的银行卡','我有几张卡','查一下绑定的卡','这张卡冻结了吗'],
    repay:['提前还信用卡','还清信用卡','全额还款','帮我还最低','还信用卡300'],
    freeze:['冻结信用卡','帮我锁卡','先把这张卡锁起来'],
    unfreeze:['取消冻结','帮我解冻一下','恢复使用'],
    setLimit:['把转账限额调成500','设置每日限额','主卡限额改为一万'],
    pay:['交电费','帮我缴费','手机充值','给我交一下水费'],
    utilities:['我还欠多少电费','还有什么费用没交','查一下水电费','话费多少'],
    points:['我的积分能换什么','有多少积分'], redeem:['兑换电影券','用积分换一张饮品券'],
    offers:['近期有什么活动','能领什么券'], join:['报名咖啡活动','参加第一个'],
    claim:['帮我领券','领取出行券'], coupons:['我的券包','已领取的券'],
    receipts:['看回执','查看工单'], notices:['有什么未读消息'], human:['转人工','我想找真人','这笔有问题'],
    info:['附近的网点','转账多久到账','转账有手续费吗'], cancel:['不转了','取消','算了'], review:['好','确认转账','确定'],
  }
  for (const [expected,inputs] of Object.entries(phrases)) for (const text of inputs) assert.equal(parseIntent(text).intent,expected,text)
})

test('slot extraction accepts exact decimals, colloquial numbers, units, full-width digits and no false amount from ordinals', () => {
  const samples = {
    '１２．３０':1230, '三百二十一点零五':32105, '一百五':15000, '两千三':230000, '一万零六':1000600, '一块五':150,
    '三十块五':3050, '1,000.01元':100001, '0.5万':500000, '2千':200000, '0.01元':1, '6218元':621800,
  }
  for (const [text,expected] of Object.entries(samples)) assert.equal(parseIntent('给林晓转'+text).amount,expected,text)
  assert.equal(parseIntent('用尾号6218的卡给林晓转一笔').amount,undefined)
  for (const text of ['-1','1.23.4','0.001','2e3']) assert.equal(parseIntent('转账给陈宇'+text).amount,null,text)
  for (const text of ['','1e3','+1','15.001','-20','0x1','NaN','1,000']) assert.equal(cents(text),null)
  assert.equal(cents('20.9'),2090)
})

test('a partial transfer is refined through speech and only the current modal can post it', async () => {
  const s = make()
  await say(s,'我要转账','draft')
  await say(s,'林晓','draft')
  const old = await say(s,'两百元','draft')
  await say(s,'不对，改成三百五','draft')
  await say(s,'还是用另一张卡','draft')
  const d = await say(s,'改给周宁','draft')
  assert.equal(d.amount,35000)
  assert.equal(d.contact,'周宁')
  assert.equal(d.card,'save')
  s.confirm(d.nonce)
  assert.equal(s.ledger.events.length,0)
  await s.ask('确认')
  assert.equal(s.dialog.kind,'review')
  s.confirm(old.nonce)
  assert.equal(s.ledger.events.length,0)
  const r = s.confirm(d.nonce)
  assert.equal(r.intent,'transfer')
  assert.equal(s.ledger.balances.save,cards.save.balance-35000)
  assert.equal(s.ledger.events.length,1)
  await say(s,'再给她转50','draft')
  assert.equal(s.context.draft.contact,'周宁')
  await say(s,'算了','cancelled')
  assert.equal(s.ledger.events.length,1)
  assert.equal(s.context.draft,undefined)
})

test('unsupported recipient edits, invalid amount and stale confirmations cannot charge the prior recipient', async () => {
  const s = make()
  const first = await say(s,'给林晓转80元')
  const revised = await say(s,'改给陌生人')
  assert.match(problem(s.ledger,revised),/收款人/)
  s.review()
  assert.equal(s.dialog,null)
  s.confirm(first.nonce)
  await say(s,'陈宇')
  const bad = await say(s,'改成-2')
  assert.match(problem(s.ledger,bad),/金额/)
  assert.equal(s.ledger.receipts.length,0)
})

test('filter context survives month and ordinal follow-ups, including empty, out-of-range and largest', async () => {
  const s = make()
  await say(s,'本月餐饮花了多少','bills')
  assert.deepEqual(s.context.filter,{period:'month',category:'餐饮',flow:'out'})
  await say(s,'那上个月呢','bills')
  const ids = searchRows(s.ledger,{period:'lastMonth',category:'餐饮',flow:'out'}).map(r=>r.id)
  assert.deepEqual(s.context.ids,ids)
  await say(s,'第一笔呢','detail')
  assert.equal(s.messages.at(-1).txId,ids[0])
  await say(s,'下一笔','detail')
  assert.equal(s.messages.at(-1).txId,ids[1])
  await say(s,'这笔用哪张卡','detail')
  assert.equal(s.messages.at(-1).txId,ids[1])
  await say(s,'第99笔呢')
  assert.match(s.messages.at(-1).text,/只有/)
  await say(s,'最大的一笔','detail')
  assert.equal(s.messages.at(-1).txId,searchRows(s.ledger,{...s.context.filter,sort:'largest'})[0].id)
  await say(s,'交通呢','bills')
  assert.equal(s.context.filter.category,'交通')
  assert.equal(s.context.filter.period,'lastMonth')
  await say(s,'今天工资到账了吗','bills')
  assert.equal(s.context.ids.length,0)
  await say(s,'全部账单','bills')
  assert.equal(s.context.ids.length,s.ledger.rows.length)
})

test('card and item pronouns work across normal queries, business drafts and receipts', async () => {
  const s = make()
  await say(s,'远帆卡余额','balance')
  assert.equal((await say(s,'把它冻结','draft')).card,'save')
  finish(s)
  assert.equal((await say(s,'解冻这张卡','draft')).card,'save')
  finish(s)
  await say(s,'我的电费多少','utilities')
  assert.equal((await say(s,'把它交了吧','draft')).item,'power')
  finish(s)
  await say(s,'有什么活动','offers')
  await say(s,'第二个呢','offers')
  assert.equal((await say(s,'帮我报名','draft')).item,'travel')
  finish(s)
  assert.equal((await say(s,'帮我领券','draft')).item,'travel')
  finish(s)
  assert.deepEqual(s.ledger.claimed,['travel'])
  await say(s,'用积分兑换电影券','draft')
  finish(s)
  assert.equal(s.ledger.points,430)
})

test('repayment, limit, draft correction and cancellation negative paths', async () => {
  const s = make()
  await say(s,'还信用卡','draft')
  await say(s,'先还最低','draft')
  assert.equal(s.context.draft.amount,'minimum')
  await say(s,'全额','draft')
  finish(s)
  await say(s,'再还一百','credit')
  await say(s,'把转账限额改为两千','draft')
  await say(s,'改成50元','draft')
  s.review()
  assert.equal(s.dialog,null)
  await say(s,'一千','draft')
  finish(s)
  assert.equal(s.ledger.limits.daily,100000)
  await say(s,'给陈宇转2000元','draft')
  s.review()
  assert.equal(s.dialog,null)
  await say(s,'不转了','cancelled')
  assert.equal(s.ledger.receipts.length,2)
})

test('sensitive text never appears in chat, persisted business data or classifier input', async () => {
  let calls = 0
  const s = make({resolveIntent:()=>{ calls++ }})
  for (const text of ['我的验证码是123456','密码','请转给１３８１２３４５６７８','卡密','身份证','CVV123','a@example.com','一二三四五六七','1234-5678-9012']) {
    assert.equal(isPrivate(text),true)
    await say(s,text,'privacy')
    assert.ok(!s.messages.some(m=>m.user))
  }
  await say(s,'余额','balance')
  assert.equal(calls,0)
})

test('classifier only projects allowlisted intent fields and never confirms, cancels or commits', async () => {
  for (const intent of ['confirm','commit','cancel','review','reset','clear','ticket','constructor','__proto__']) {
    assert.deepEqual(modelIntent({intent}),{intent:'unknown'})
  }
  assert.deepEqual(modelIntent({intent:'transfer',contact:'林晓',amount:'2.01',nonce:'hack',revision:7,confirm:true}),{intent:'transfer',contact:'林晓',amount:201})
  for (const data of [null,{},[],{intent:'transfer',contact:'陌生人'},{intent:'pay',item:'__proto__'},{intent:'balance',card:'invalid'},{intent:'repay',amount:0}]) {
    assert.deepEqual(modelIntent(data),{intent:'unknown'})
  }
  const s = make({resolveIntent:({text,context,signal}) => {
    assert.equal(text,'办点业务')
    assert.ok(!signal.aborted)
    assert.ok(!('ids' in context || 'ledger' in context || 'messages' in context))
    return {intent:'transfer',contact:'陈宇',amount:12,execute:true}
  }})
  await say(s,'我的余额','balance')
  await say(s,'办点业务','draft')
  assert.equal(s.ledger.events.length,0)
  assert.equal(s.dialog,null)
  await s.ask('确认')
  assert.equal(s.dialog.kind,'review')
  s.cancel()
  assert.equal(s.ledger.events.length,0)
})

test('timeout, abort, rejected adapters and reset ignore in-flight work', async () => {
  const never = () => new Promise(()=>{})
  const s = make({resolveIntent:never,timeout:8})
  await say(s,'未知请求','help')
  assert.equal(s.pending,null)
  const rejected = make({resolveIntent:async()=>{throw Error('offline')}})
  await say(rejected,'未知请求','help')
  const ctrl = new AbortController()
  ctrl.abort()
  assert.deepEqual(await classify(never,'问题',{},ctrl.signal),{intent:'unknown'})
  let complete
  const delayed = make({resolveIntent:()=>new Promise(resolve=>{complete=resolve})})
  const pending = delayed.ask('那个事情')
  delayed.reset()
  complete({intent:'freeze',card:'save'})
  await pending
  assert.equal(delayed.messages.length,0)
  assert.deepEqual(delayed.context,{})
})

test('spoken cents and bank card references do not silently change the amount or funding source', async () => {
  for (const [phrase, amount] of [['一毛五',15],['5毛',50],['二块五分',205],['1块2毛5',125],['五千三百元五角',530050]]) {
    assert.equal(parseIntent('转给林晓'+phrase).amount,amount)
  }
  const s = make()
  await say(s,'用9036还信用卡500','draft')
  assert.equal(s.context.draft.card,'save')
  finish(s)
  assert.equal(s.ledger.balances.save,cards.save.balance-50000)
  assert.equal(s.ledger.balances.daily,cards.daily.balance)
})

test('balance check during transfer keeps a resumable, unconfirmed draft and invalidates old nonce', async () => {
  const s = make()
  const first = await say(s,'给林晓转50','draft')
  await say(s,'先查余额','balance')
  assert.equal(s.context.draft,undefined)
  assert.equal(s.context.suspended.contact,'林晓')
  await s.ask('确定')
  assert.equal(s.dialog,null)
  const resumed = await say(s,'继续转账','draft')
  assert.notEqual(resumed.nonce,first.nonce)
  assert.equal(resumed.amount,5000)
  s.review()
  s.confirm(first.nonce)
  assert.equal(s.ledger.events.length,0)
  s.confirm(resumed.nonce)
  assert.equal(s.ledger.events.length,1)
})


test('an ordinal referring to the funding card changes neither the recipient nor the utility', async () => {
  const s = make()
  await say(s,'给周宁转300','draft')
  await say(s,'换成第二张卡','draft')
  assert.equal(s.context.draft.contact,'周宁')
  assert.equal(s.context.draft.card,'save')
  await say(s,'给陌生人转300','draft')
  assert.match(problem(s.ledger,s.context.draft),/收款人/)
  await say(s,'取消')
  await say(s,'缴电费','draft')
  const d = await say(s,'用第二张卡','draft')
  assert.equal(d.item,'power')
  assert.equal(d.card,'save')
})
test('free-text service type, calendar weeks and repayment history are understood locally',async()=>{
  assert.equal(parseIntent('上周消费').period,'lastWeek')
  assert.equal(parseIntent('本周收入').period,'thisWeek')
  const s = make()
  s.show({intent:'ticket'})
  assert.equal((await say(s,'卡片问题','draft')).item,'card')
  finish(s)
  await say(s,'帮我还信用卡500元')
  const r = finish(s)
  await say(s,'信用卡还款记录','bills')
  assert.deepEqual(s.context.ids,[r.id])
})
