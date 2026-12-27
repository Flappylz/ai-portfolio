import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { controller, mount } from '../src/bank/app.js'
import { frame, renderApp } from '../src/bank/views.js'
import { assets, cards, unread, utilities, searchRows, cash } from '../src/bank/ledger.js'

const now = new Date(2026,11,26,12)
const make = options => controller({now,...options})
function view(c) {
  const html = renderApp(c.a,c.ui)
  assert.doesNotMatch(html,/undefined|NaN|\[object Object\]|<a\s|<script|<img\s|href=|src=|"(?:\s+)on\w+=/)
  assert.equal((html.match(/<button /g) || []).length,(html.match(/<\/button>/g) || []).length)
  return html
}
function click(c,key,value = '',tab = false) {
  const before = view(c)
  assert.ok(before.includes('data-lw="' + key + '" data-v="' + value + '"'), 'missing ' + key + ' / ' + value + ' on ' + c.ui.page)
  c.dispatch(key,value,tab)
  return view(c)
}
function submit(c) {
  const nonce = c.a.context.draft.nonce
  const dialog = click(c,'review',nonce)
  assert.match(dialog,/role="dialog"/)
  const receipt = click(c,'confirm',nonce)
  assert.match(receipt,/模拟回执/)
  assert.doesNotMatch(receipt,/role="dialog"/)
  return c.a.ledger.receipts[0]
}

test('independent entry, original SVG frame, scoped styles and no third-party requests',async () => {
  assert.match(frame(),/岚湾银行/)
  assert.match(frame(),/iPhone 18 Pro Max/)
  assert.match(frame(),/data-v="给林晓转 200 元"/)
  const source = await readFile(new URL('../src/bank/index.js',import.meta.url),'utf8')
  assert.match(source,/export function mountBank\(host/)
  assert.match(source,/import '.\/style.css'/)
  const css = await readFile(new URL('../src/bank/style.css',import.meta.url),'utf8')
  assert.equal(css.match(/{/g).length,css.match(/}/g).length)
  assert.doesNotMatch(css,/url\(|@import|:root|^body/m)
  assert.match(css,/max-width: 374px/)
  assert.match(css,/prefers-reduced-motion/)
  for (const path of ['app','views','session','ledger','intent','art']) {
    const js = await readFile(new URL('../src/bank/'+path+'.js',import.meta.url),'utf8')
    assert.doesNotMatch(js,/\bfetch\(|https?:\/\/|window\.open\(|localStorage|eval\(/)
  }
})

test('dashboard → transfer form → revise → review → receipt → bill and notification update together', () => {
  const c = make()
  const s = c.a.ledger
  assert.match(view(c),/80,643.86/)
  assert.doesNotMatch(click(c,'mask'),/80,643.86/)
  click(c,'mask')
  click(c,'talk','transfer')
  click(c,'choose','contact|陈宇')
  click(c,'choose','card|save')
  c.a.inputAmount('0.001')
  assert.match(view(c),/最多两位小数/)
  c.a.inputAmount('56.30')
  const initial = assets(s)
  const nonce = c.a.context.draft.nonce
  const modal = click(c,'review',nonce)
  assert.match(modal,/陈宇 · 岚湾银行/)
  assert.match(modal,/¥56.30/)
  assert.equal(assets(s),initial)
  c.dispatch('go','home')
  assert.equal(c.ui.page,'chat','outside navigation is blocked while reviewing')
  click(c,'dismiss')
  click(c,'choose','contact|林晓')
  c.a.inputAmount('12.34')
  assert.notEqual(c.a.context.draft.nonce,nonce)
  click(c,'review',c.a.context.draft.nonce)
  c.dispatch('confirm',nonce)
  assert.equal(assets(s),initial)
  click(c,'dismiss')
  const r = submit(c)
  c.dispatch('confirm',nonce)
  assert.equal(assets(s),initial-1234)
  assert.equal(s.receipts.length,1)
  assert.match(click(c,'tx',r.id),/林晓/)
  click(c,'back')
  assert.equal(c.ui.page,'chat')
  click(c,'back')
  assert.equal(c.ui.page,'home')
  assert.match(view(c),/80,631.52/)
  assert.match(click(c,'go','notices'),/转账成功/)
  const count = unread(s)
  assert.match(click(c,'notice','0'),/12.34/)
  assert.equal(unread(s),count-1)
  click(c,'back')
  click(c,'read')
  assert.equal(unread(s),0)
  click(c,'go','me',true)
  click(c,'go','receipts')
  assert.match(click(c,'record',r.id),/远帆储蓄卡/)
})

test('bills combine searchable filters and sorting, detail follow-ups, analysis, and nested return', () => {
  const c = make()
  click(c,'go','bills',true)
  c.dispatch('search','咖啡')
  c.dispatch('filter','period|all')
  c.dispatch('filter','category|餐饮')
  c.dispatch('filter','flow|out')
  c.dispatch('filter','card|daily')
  click(c,'sort')
  const rows = searchRows(c.a.ledger,c.ui.filter)
  assert.ok(rows.length>2)
  click(c,'tx',rows[0].id+'|')
  click(c,'follow',rows[0].id)
  assert.deepEqual(c.a.context.ids,rows.map(r=>r.id))
  click(c,'back')
  click(c,'back')
  assert.equal(c.ui.filter.keyword,'咖啡')
  click(c,'analyse')
  assert.match(view(c),/<meter/)
  const m = c.a.messages.at(-1)
  click(c,'largest',m.id)
  assert.equal(c.a.messages.at(-1).txId,rows[0].id)
  click(c,'chatTx',rows[1].id+'|'+m.id)
  assert.equal(c.a.messages.at(-1).txId,rows[1].id)
  click(c,'all',m.id)
  assert.equal(c.ui.page,'bills')
  assert.equal(c.ui.filter.card,'daily')
  click(c,'resetFilter')
  assert.deepEqual(c.ui.filter,{period:'all'})
  c.dispatch('search','"><img onerror=oops>')
  assert.match(view(c),/value="&quot;&gt;&lt;img onerror=oops&gt;"/)
  assert.match(view(c),/没有符合条件/)
})

test('all services and every main tab render, credit, utility and card management share a ledger', () => {
  const c = make()
  const s = c.a.ledger
  for (const page of ['bills','offers','me','home']) {
    click(c,'go',page,true)
    assert.equal(c.ui.page,page)
  }
  click(c,'go','more')
  click(c,'go','utilities')
  click(c,'talk','pay|water')
  submit(c)
  click(c,'back')
  assert.equal(c.ui.page,'utilities')
  assert.match(view(c),/已缴清/)
  assert.equal(s.balances.daily,cards.daily.balance-utilities.water.amount)
  click(c,'go','home',true)
  click(c,'go','credit')
  click(c,'talk','repay|')
  click(c,'choose','amount|minimum')
  submit(c)
  click(c,'back')
  assert.equal(s.due,114165)
  click(c,'go','cards')
  click(c,'card','save')
  click(c,'talk','freeze|save')
  submit(c)
  assert.match(click(c,'back'),/已冻结/)
  click(c,'talk','unfreeze|save')
  submit(c)
  click(c,'back')
  click(c,'talk','setLimit|save')
  c.a.inputAmount('600')
  submit(c)
  assert.ok(click(c,'back').includes(cash(60000)))
  click(c,'cardBills','save')
  assert.equal(c.ui.filter.card,'save')
})

test('activity registration, claim, points, coupon wallet and simulated support tickets are reachable by buttons', () => {
  const c = make()
  click(c,'go','offers',true)
  click(c,'talk','join|coffee')
  submit(c)
  assert.equal(c.a.ledger.points,2230)
  click(c,'talk','claim|coffee')
  submit(c)
  assert.match(click(c,'go','coupons'),/咖啡券/)
  click(c,'go','offers',true)
  click(c,'go','points')
  click(c,'talk','redeem|tea')
  submit(c)
  assert.match(click(c,'go','coupons'),/山茶饮品券/)
  click(c,'go','me',true)
  click(c,'talk','human|')
  click(c,'talk','ticket|')
  click(c,'choose','item|payment')
  assert.equal(submit(c).intent,'ticket')
  assert.match(view(c),/不会联系本人/)
})

test('draft and dialog cancellation, clearing chat, reset and same-tab restoration are distinct', async () => {
  let data
  const storage = {getItem:()=>data,setItem:(_,v)=>{ data=v },removeItem:()=>{ data=null }}
  const c = make({storage})
  await c.ask('给林晓转9元')
  click(c,'review',c.a.context.draft.nonce)
  click(c,'cancel')
  assert.equal(c.a.ledger.events.length,0)
  await c.ask('给周宁转八十元')
  submit(c)
  assert.ok(!data.includes('给周宁转八十元'))
  click(c,'clear')
  click(c,'confirm')
  assert.equal(c.a.messages.length,0)
  assert.equal(c.a.ledger.events.length,1)
  const next = make({storage})
  assert.equal(next.a.ledger.events.length,1)
  click(next,'go','me',true)
  click(next,'reset')
  click(next,'dismiss')
  assert.equal(next.a.ledger.events.length,1)
  click(next,'reset')
  click(next,'confirm')
  assert.equal(next.ui.page,'home')
  assert.equal(next.a.ledger.events.length,0)
  assert.equal(data,null)
})

test('legacy messages do not revive old forms, markup is escaped and feed length is bounded', async () => {
  const c = make()
  await c.ask('给林晓转80元')
  const first = c.a.context.draft.nonce
  await c.ask('改成30')
  c.dispatch('review',first)
  assert.equal(c.a.dialog,null)
  assert.equal(view(c).match(/data-amount/g).length,1)
  await c.ask('<script>x</script>')
  assert.match(view(c),/&lt;script&gt;/)
  for(let i=0;i<41;i++) await c.ask('查余额')
  assert.equal(c.a.messages.length,60)
  assert.doesNotMatch(view(c),/data-amount/)
})

test('pending suggestions are abandoned on back, navigation and disposal',async()=>{
  for(const action of ['back','close','ask']) {
    let received
    const c = make({resolveIntent:({signal})=>{ received=signal;return new Promise(()=>{}) }})
    const pending = c.ask('请提供建议')
    assert.match(view(c),/正在理解/)
    if(action==='close') c.close()
    else if(action==='back') c.dispatch('back')
    else await c.ask('查余额')
    await pending
    assert.equal(received.aborted,true)
    assert.equal(c.a.pending,null)
    assert.equal(c.a.ledger.events.length,0)
    if(action==='ask') assert.equal(c.a.messages.at(-1).kind,'balance')
  }
})

test('mount and repeated dispose release exactly the bound listeners without a bare-mode clock', () => {
  const original = { document: globalThis.document, setTimeout:globalThis.setTimeout }
  const listeners = new Map()
  const scroll = {scrollTop:0}
  const app = {querySelector:key=>key==='.lw-scroll'?scroll:null,contains:()=>false}
  const device = {dataset:{}}
  let removed=0, timers=0
  const root = {
    querySelector:key=>key==='.lw-app'?app:key==='.lw-device'?device:{},
    addEventListener:(key,fn)=>listeners.set(key,fn),
    removeEventListener:(key,fn)=>{assert.equal(fn,listeners.get(key)); listeners.delete(key)},
    remove:()=>{removed++},
  }
  const pageListeners = { addEventListener:root.addEventListener, removeEventListener:root.removeEventListener }
  root.ownerDocument = { ...pageListeners, defaultView:pageListeners }
  try {
    globalThis.document = {activeElement:null}
    globalThis.setTimeout = () => { timers++ }
    const dispose = mount({querySelector:()=>root},{now})
    assert.match(app.innerHTML,/储蓄总额/)
    assert.equal(device.dataset.page,'home')
    assert.ok(listeners.has('submit'))
    assert.ok(listeners.has('pageshow'))
    assert.ok(listeners.has('visibilitychange'))
    listeners.get('visibilitychange')()
    listeners.get('pageshow')()
    dispose()
    dispose()
    assert.equal(listeners.size,0)
    assert.equal(removed,1)
    assert.equal(timers,0)
  } finally {
    Object.assign(globalThis,original)
  }
})

test('monthly comparison keeps the original category and drill-down returns the right period',async()=>{
  const c = make()
  await c.ask('本月餐饮花了多少')
  await c.ask('对比上月')
  const m = c.a.messages.at(-1)
  assert.equal(m.kind,'compare')
  assert.equal(m.filter.category,'餐饮')
  assert.equal(m.current,56100)
  assert.equal(m.previous,24700)
  assert.match(view(c),/多 ¥314.00/)
  click(c,'compareBills',m.id+'|lastMonth')
  assert.equal(c.ui.filter.period,'lastMonth')
  assert.equal(c.ui.filter.category,'餐饮')
  click(c,'back')
  click(c,'compareBills',m.id+'|month')
  assert.equal(c.ui.filter.period,'month')
})
test('a historical detail button always refers to the original transaction card',async()=>{
  const c = make()
  await c.ask('本月信用卡账单')
  await c.ask('第一笔')
  const tx = c.a.messages.at(-1).txId
  await c.ask('日用卡余额')
  click(c,'txCard',tx)
  assert.equal(c.a.messages.at(-1).kind,'credit')
})


test('关闭云端辅助后刷新仍只在本机处理，重新开启后可识别口语问法', async () => {
  let requests = 0
  const prefs = new Map()
  const opts = {
    resolveIntent: async () => { requests++; return { intent: 'stats' } },
    storage: { getItem: k => prefs.get(k), setItem: (k,v) => prefs.set(k,v) },
  }
  const c = make(opts)
  await c.ask('查余额')
  assert.match(click(c,'cloud'), /仅本机处理/)
  const d = make(opts)
  await d.ask('钱都跑哪儿去了呀')
  assert.equal(requests,0)
  assert.match(click(d,'cloud'), /疑难问句发至云端/)
  await d.ask('钱都跑哪儿去了呀')
  assert.equal(requests,1)
})

test('从方法页直达活动或转人工卡片，只展示信息，不报名、不提交、不请求模型', () => {
  const original = globalThis.document
  globalThis.document = {activeElement:null}
  try {
    for (const [scenario, wanted] of [['coffee', /海风咖啡日[\s\S]*先报名得 50 积分/], ['handoff', /模拟提交服务工单[\s\S]*模拟转人工/]]) {
      let calls = 0
      const device = {dataset:{}}
      const scroll = {scrollTop:0,scrollHeight:460}
      const view = {querySelector:key=>key==='.lw-scroll'?scroll:null,contains:()=>false}
      const root = {
        querySelector:key=>key==='.lw-app'?view:key==='.lw-device'?device:{},
        addEventListener(){},removeEventListener(){},remove(){},
      }
      const stop = mount({querySelector:()=>root},{scenario, now, resolveIntent:()=>{calls++}})
      try {
        assert.equal(device.dataset.page, 'chat')
        assert.ok(wanted.test(view.innerHTML), scenario)
        assert.doesNotMatch(view.innerHTML, /已领券，可以|已报名成功|工单编号/)
        assert.equal(calls,0)
      } finally { stop() }
    }
  } finally { globalThis.document = original }
})
