import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import postcss from 'postcss'
import { controller } from '../src/bank/app.js'
import { renderApp, displayAmount } from '../src/bank/views.js'
import { initialDock, pageTopic, dockPoint, restPosition, pointerControls } from '../src/bank/assistant.js'
import { assets, cards, searchRows, creditCycle, offers, utilities } from '../src/bank/ledger.js'

const start = (opts = {}) => controller({ now: new Date(2026, 11, 27, 12), ...opts })
const page = c => renderApp(c.a, c.ui)
function hit(c, action, value = '', tab = false) {
  const html = page(c)
  assert.ok(html.includes('data-lw="' + action + '" data-v="' + value + '"'), 'missing ' + action + ' ' + value + ' in ' + c.ui.page)
  c.dispatch(action, value, tab)
  const next = page(c)
  assert.doesNotMatch(next, /undefined|NaN|\[object Object\]|<script|<a\s|href=|src=/)
  return next
}
function submit(c) {
  const { nonce } = c.a.context.draft
  const count = c.a.ledger.events.length
  assert.match(hit(c, 'review', nonce), /role="dialog"/)
  assert.equal(c.a.ledger.events.length, count)
  hit(c, 'confirm', nonce)
  c.dispatch('confirm', nonce)
  assert.equal(c.a.ledger.events.length, count + 1)
  return c.a.ledger.receipts[0]
}

test('brand assets are local WebP, scoped CSS never scales the handset or duplicates a viewport threshold', async () => {
  const src = new URL('../src/bank/', import.meta.url)
  const files = await Promise.all(['mobile','assistant'].map(n => readFile(new URL(n+'.css',src),'utf8')))
  const pictures = new Set()
  for (const css of files) {
    assert.doesNotMatch(css, /@import|:root|https?:|transform:\s*scale|font-size:\s*(?:[1-9]|1[01])px|@media[^\{]*(?:width|height)/)
    postcss.parse(css).walkRules(rule => assert.match(rule.selector, /^\.lw-bank/))
    for (const [,path] of css.matchAll(/url\('([^']+)'\)/g)) {
      assert.match(path, /^\/assets\/bank\/[a-z]+\.webp$/)
      pictures.add(path.split('/').at(-1))
    }
  }
  assert.deepEqual([...pictures].sort(), ['coffee.webp', 'dining.webp', 'travel.webp', 'xiaolan.webp'])
  let bytes = 0
  for (const name of pictures) {
    const asset = await readFile(new URL('../public/assets/bank/'+name,import.meta.url))
    assert.equal(asset.toString('ascii',8,12),'WEBP')
    bytes += asset.length
  }
  assert.ok(bytes < 280 * 1024, 'initial and lazy artwork budget')
  for (const name of ['controls', 'mobile', 'assistant', 'symbols']) {
    assert.doesNotMatch(await readFile(new URL(name+'.js',src),'utf8'), /getUserMedia|mediaDevices|https?:|<iframe|window\.open|localStorage|\bfetch\(/)
  }
})

test('every first-screen service opens its labelled destination; no entry posts a business operation', () => {
  const c = start()
  const html = page(c)
  const entries = [...html.matchAll(/class="lw-btn lw-service lw-service-(\w+)" data-lw="(\w+)" data-v="([^"]+)"/g)]
  assert.equal(entries.length, 14)
  assert.equal(new Set(entries.map(([,name])=>name)).size,14)
  assert.match(html,/lw-tools[\s\S]*扫一扫[\s\S]*搜索服务和账单[\s\S]*消息中心/)
  assert.match(html,/lw-primary-grid[\s\S]*lw-promo[\s\S]*lw-service-grid[\s\S]*lw-news[\s\S]*lw-due-card/)
  for (const [,name,action,value] of entries) {
    const fresh = start()
    hit(fresh,action,value)
    assert.equal(fresh.ui.page, action==='go' ? value : 'chat', name)
    assert.equal(fresh.a.ledger.events.length,0,name)
    assert.equal(fresh.a.dialog,null)
    assert.ok(action==='go'||fresh.a.messages.length)
    if (name==='phone') assert.equal(fresh.a.context.draft.item,'phone')
    if (name==='human') assert.equal(fresh.a.messages.at(-1).kind,'human')
    hit(fresh,'back')
    assert.equal(fresh.ui.page,'home')
  }
  for (const k of ['__proto__','constructor','none']) {
    c.dispatch('offer',k)
    c.dispatch('slide',k)
    assert.equal(c.ui.page,'home')
    assert.equal(c.ui.promo,'coffee')
  }
})

test('scan previews are inert, stale selectors are ignored, completed utilities route to the same receipt', async () => {
  const c = start()
  const before = assets(c.a.ledger)
  await c.ask('转给林晓300元')
  hit(c,'back')
  hit(c,'go','scan')
  c.dispatch('useSample','friend')
  assert.equal(c.ui.page,'scan')
  hit(c,'panel','scanned')
  assert.match(page(c), /林晓[\s\S]*3057/)
  hit(c,'sample','coffee')
  c.dispatch('useSample','friend')
  assert.equal(c.ui.page,'scan')
  assert.doesNotMatch(page(c), /识别结果/)
  hit(c,'panel','scanned')
  hit(c,'useSample','coffee')
  assert.equal(c.ui.key, 'coffee')
  hit(c,'back')
  assert.equal(c.ui.sample,'coffee')
  assert.equal(c.ui.panel,'scanned')
  hit(c,'sample','friend')
  hit(c,'panel','scanned')
  hit(c,'useSample','friend')
  assert.equal(c.a.context.draft.contact,'林晓')
  assert.equal(c.a.context.draft.amount,undefined)
  hit(c,'cancel')
  hit(c,'back')
  hit(c,'sample','power')
  hit(c,'panel','scanned')
  hit(c,'useSample','power')
  assert.equal(c.a.context.draft.item,'power')
  assert.equal(assets(c.a.ledger),before)
  const {id} = submit(c)
  hit(c,'back')
  assert.match(page(c), /查看缴费回单/)
  hit(c,'useSample','power')
  assert.equal(c.ui.key,id)
  assert.equal(assets(c.a.ledger),before-utilities.power.amount)
  assert.equal(c.a.ledger.events.length,1)
  hit(c,'go','home',true)
  hit(c,'talk','pay|phone')
  const receipt = submit(c)
  hit(c,'back')
  assert.match(page(c), /话费回单/)
  hit(c,'record',receipt.id)
  assert.equal(c.ui.key,receipt.id)
})

test('floating assistant opens above the current filter, retains draft and typed text, back restores page and scroll', async () => {
  const c=start()
  await c.ask('给陈宇转88.16元')
  c.ui.text='还未发出的改口'
  const draft = c.a.context.draft
  hit(c,'back')
  hit(c,'go','bills')
  c.dispatch('filter','period|lastMonth')
  c.dispatch('filter','category|餐饮')
  c.ui.searchDraft='等下查咖啡'
  c.ui.scroll=143
  const filter = {...c.ui.filter}
  const ids = searchRows(c.a.ledger,filter).map(t=>t.id)
  const before = c.a.messages.length
  const opened=hit(c,'go','chat')
  assert.match(opened,/来自 · 上月 · 餐饮/)
  assert.match(opened,/还未发出的改口/)
  assert.doesNotMatch(opened,/lw-floating/)
  assert.equal(c.a.messages.length,before)
  assert.equal(c.a.context.draft,draft)
  hit(c,'askTopic')
  assert.equal(c.a.context.suspended,draft)
  assert.deepEqual(c.a.context.ids,ids)
  assert.equal(c.ui.text,'还未发出的改口')
  assert.equal(c.ui.topic,null)
  await c.ask('最大的是哪笔')
  assert.ok(ids.includes(c.a.messages.at(-1).txId))
  await c.ask('继续转账')
  assert.equal(c.a.context.draft.amount,8816)
  assert.equal(c.a.context.draft.contact,'陈宇')
  assert.equal(c.a.ledger.events.length,0)
  hit(c,'back')
  assert.equal(c.ui.scroll,143)
  assert.deepEqual(c.ui.filter, filter)
  assert.match(page(c),/value="等下查咖啡"/)
  hit(c,'go','chat')
  hit(c,'dropTopic')
  assert.doesNotMatch(page(c),/lw-cue-question/)
  await c.ask('改成79元')
  assert.equal(c.a.context.draft.amount,7900)
  assert.equal(c.a.context.draft.contact,'陈宇')
  hit(c,'back')
  hit(c,'go','chat')
  await c.ask('改成66元')
  assert.equal(c.a.context.draft.amount,6600)
})

test('recent transaction, filter and card pronouns refer to the originating page, not an older result', async () => {
  const c = start()
  await c.ask('这个月花了多少')
  const oldId=c.a.context.ids[0]
  hit(c,'back')
  hit(c,'go','bills')
  const selected=c.a.ledger.rows[2]
  assert.notEqual(selected.id,oldId)
  hit(c,'tx',selected.id+'|')
  hit(c,'go','chat')
  await c.ask('这笔用的哪张卡？')
  assert.equal(c.a.messages.at(-1).txId,selected.id)
  assert.equal(c.a.context.card,selected.card)
  hit(c,'back')
  assert.equal(c.ui.key,selected.id)
  hit(c,'go','cards',true)
  hit(c,'card','save')
  hit(c,'go','chat')
  await c.ask('这张卡余额多少')
  assert.equal(c.a.context.card,'save')
  assert.match(page(c),new RegExp(cards.save.number))
  hit(c,'back')
  c.dispatch('go','more')
  c.dispatch('lookup','咖啡')
  const topic=pageTopic(c.a,c.ui)
  assert.deepEqual(topic.seed.ids,searchRows(c.a.ledger,{period:'all',keyword:'咖啡'}).map(t=>t.id))
})

test('each promotion has its own rule, registration and claim, and revisiting does not duplicate benefits', async () => {
  for (const [key,event] of Object.entries(offers)){
    const c=start()
    const initial=c.a.ledger.points
    hit(c,'slide',key)
    hit(c,'offer',key)
    const src=page(c)
    assert.ok(src.includes(event.rule))
    hit(c,'go','chat')
    await c.ask('这个优惠怎么用')
    assert.equal(c.a.messages.at(-1).kind,'offers')
    assert.equal(c.a.messages.at(-1).item,key)
    assert.ok(page(c).includes(event.rule))
    await c.ask('什么时候截止')
    assert.equal(c.a.messages.at(-1).item,key)
    await c.ask('帮我报名')
    assert.equal(c.a.context.draft.item,key)
    submit(c)
    assert.equal(c.a.ledger.points,initial+50)
    hit(c,'back')
    assert.equal(c.ui.page,'offer')
    hit(c,'talk','claim|'+key)
    submit(c)
    assert.deepEqual(c.a.ledger.claimed,[key])
    hit(c,'back')
    assert.match(page(c),/查看我的券包/)
    hit(c,'go','coupons')
    assert.ok(page(c).includes(event.rule))
    assert.equal(c.a.ledger.events.length,2)
  }
})


function dockHarness() {
  const ui={dock:initialDock(), promo:'coffee'}
  const actions=[]
  const controls=pointerControls({},ui,(...args)=>actions.push(args))
  const container = {left:24,top:120,width:380,height:590}
  const vars = {}
  const dock = {
    parentElement:{clientHeight:container.height,getBoundingClientRect:()=>container},
    offsetHeight:62, dataset:{side:'right'},
    getBoundingClientRect:()=>({x:338,y:640,width:58,height:62}),
    style:{setProperty:(key,value)=>{vars[key]=value},removeProperty(key){delete this[key]}},
    querySelector:()=>null,
  }
  const fab={
    getBoundingClientRect:()=>dock.getBoundingClientRect(), closest:q=>q==='.lw-floating'?dock:q==='.lw-fab'?fab:null,
    contains:e=>e===fab,setPointerCapture:id=>{fab.capture=id},
  }
  const banner={
    getBoundingClientRect:()=>({x:24,y:100,width:380,height:130}),
    closest:q=>q==='.lw-slide .lw-story'?banner:null,contains:e=>e===banner,
  }
  const send = (type,x,y,opts={})=>controls.handlers[type]({
    type,button:0,pointerId:21,clientX:x,clientY:y,target:fab,...opts,
  })
  const press = key => controls.keyboard({key,target:fab,preventDefault(){}})
  return {ui,actions,controls,dock,vars,fab,banner,send,press}
}

test('floating dock clamps at both edges, ignores other pointers, suppresses the drag click and keeps true taps',()=>{
  const {controls,ui,actions,dock,vars,fab,send}=dockHarness()
  const tap={target:fab,detail:1,preventDefault(){}}
  send('pointerdown',360,660)
  assert.equal(fab.capture,21)
  send('pointermove',362,661)
  send('pointerup',362,661)
  assert.equal(!!controls.consumeClick(tap),false)
  send('pointerdown',360,660)
  send('pointermove',-300,-300,{pointerId:5})
  assert.equal(dock.dataset.dragging,undefined)
  send('pointermove',-300,-300)
  assert.equal(dock.dataset.dragging,'true')
  assert.equal(vars['--dock-y'],0)
  send('pointerup',-300,-300)
  assert.deepEqual(ui.dock,{folded:false,moved:true,position:0,side:'left'})
  assert.equal(dock.style.left,undefined)
  assert.equal(dock.dataset.dragging,undefined)
  assert.equal(!!controls.consumeClick(tap),true)
  assert.equal(!!controls.consumeClick(tap),false)
  send('pointerdown',360,660)
  send('pointermove',999,990)
  send('pointercancel',999,990)
  assert.equal(ui.dock.position,0)
  assert.equal(dock.dataset.side,'left')
  assert.equal(!!controls.consumeClick({...tap,detail:0}),false)
  assert.deepEqual(actions,[])
  for (const [w,h] of [[252,312],[320,492],[390,720],[844,200],[1024,12]]) {
    for (const [x,y] of [[-20,-20],[60,60],[w*4,h*4]]){
      const p=dockPoint({left:20,top:70,width:w,height:h},46,55,x,y)
      assert.ok(p.left>=8 && p.left<=w-46-8)
      assert.ok(Number.isFinite(p.position)&&p.position>=0&&p.position<=1)
    }
  }
})

test('dock uses directional keys, Escape, fold/reopen and resets with the bank',()=>{
  const {press,ui,actions}=dockHarness()
  assert.equal(press('Enter'),false)
  assert.equal(press('ArrowLeft'),true)
  assert.equal(ui.dock.side,'left')
  press('Home')
  press('ArrowDown')
  assert.ok(ui.dock.position>0&&ui.dock.position<1)
  press('ArrowUp')
  assert.equal(ui.dock.position,0)
  press('End')
  press('ArrowRight')
  assert.equal(ui.dock.side,'right')
  assert.equal(ui.dock.position,1)
  press('Escape')
  assert.deepEqual(actions,[['fold']])
  const c=start()
  c.ui.dock={...ui.dock,position:.25,side:'left'}
  const folded=hit(c,'fold')
  assert.doesNotMatch(folded,/class="lw-btn lw-fab"/)
  assert.match(folded,/展开小岚/)
  hit(c,'go','bills',true)
  assert.match(hit(c,'fold'),/data-side="left" data-folded="false" data-moved="true" style="--dock-y:0.25"/)
  hit(c,'go','me',true)
  hit(c,'reset')
  hit(c,'confirm')
  assert.deepEqual(c.ui.dock,initialDock())
})

test('only a deliberate horizontal swipe changes campaigns, in either direction',()=>{
  const {actions,controls,banner,send}=dockHarness()
  const gesture=(x,y,type='pointerup')=>{
    send('pointerdown',200,140,{target:banner})
    send('pointermove',x,y,{target:banner})
    send(type,x,y,{target:banner})
  }
  gesture(160,300)
  gesture(180,142)
  gesture(270,155,'pointercancel')
  assert.deepEqual(actions,[])
  gesture(135,155)
  assert.equal(!!controls.consumeClick({target:banner,detail:1,preventDefault(){}}),true)
  gesture(280,150)
  assert.deepEqual(actions,[['slide','travel'],['slide','dining']])
})


test('the credit cycle shown on screen also scopes floating questions, drill-down, typed follow-ups and filters', async () => {
  for (const [cycle, title] of [['issued', '已出账'], ['pending', '未出账']]) {
    const c = start()
    hit(c, 'go', 'credit')
    hit(c, 'panel', cycle)
    const ids = creditCycle(c.a.ledger, cycle).map(r => r.id)
    assert.ok(ids.length >= 2)
    assert.match(hit(c, 'go', 'chat'), new RegExp('来自 · ' + title))
    hit(c, 'askTopic')
    assert.deepEqual(c.a.context.ids, ids)
    await c.ask('第2笔详情')
    assert.equal(c.a.messages.at(-1).txId, ids[1])
    hit(c, 'back')
    hit(c, 'tx', ids[0] + '|')
    hit(c, 'go', 'chat')
    hit(c, 'askTopic')
    assert.equal(c.a.messages.at(-1).txId, ids[0])
    await c.ask('下一笔')
    assert.equal(c.a.messages.at(-1).txId, ids[1])
    for (const phrase of ['交易时间', '是谁扣的', '在哪里消费的']) {
      await c.ask(phrase)
      assert.equal(c.a.messages.at(-1).txId, ids[1])
    }
    await c.ask(title + '都有哪些')
    assert.deepEqual(c.a.context.ids, ids)
    hit(c, 'all', c.a.messages.at(-1).id)
    assert.equal(c.ui.filter.cycle, cycle)
    c.dispatch('filter', 'period|lastMonth')
    assert.equal(c.ui.filter.cycle, undefined)
    hit(c, 'back')
    await c.ask('上个月呢')
    assert.deepEqual(c.a.context.filter, { period: 'lastMonth', card: 'credit' })
  }
})

test('asking about a fee or card status never prepares a payment or a lock, even after payment', async () => {
  const c = start()
  await c.ask('这笔电费交过了吗？')
  assert.equal(c.a.context.intent, 'utilities')
  assert.match(c.a.messages.at(-1).text, /待缴 ¥168\.40/)
  await c.ask('那交没交呢')
  assert.equal(c.a.context.item, 'power')
  assert.equal(c.a.context.draft, undefined)
  await c.ask('帮我交电费')
  const slip = submit(c)
  await c.ask('电费有没有交')
  assert.equal(c.a.context.draft, undefined)
  assert.match(c.a.messages.at(-1).text, /本期电费已缴清/)
  hit(c, 'record', slip.id)
  assert.equal(c.ui.page, 'receipt')
  hit(c, 'back')
  for (const phrase of ['我有多少张银行卡', '尾号6218有没有被冻结', '这张卡解冻了吗？']) {
    await c.ask(phrase)
    assert.equal(c.a.context.intent, 'cards', phrase)
    assert.equal(c.a.context.draft, undefined)
  }
  assert.equal(c.a.context.card, 'daily')
  assert.equal(c.a.ledger.events.length, 1)
  await c.ask('查账')
  assert.equal(c.a.context.intent, 'bills')
  await c.ask('上个月餐饮支出')
  assert.equal(c.a.context.filter.category, '餐饮')
})

test('the twelve welcome questions and offer rule follow-ups return actionable local answers', async () => {
  const c = start()
  hit(c, 'go', 'chat')
  const questions = () => [...page(c).matchAll(/data-lw="ask" data-v="([^"]+)"/g)].slice(0, 6).map(m => m[1])
  const first = questions()
  hit(c, 'panel', 'ideas')
  const all = [...first, ...questions()]
  assert.equal(new Set(all).size, 12)
  const kinds = ['balance','stats','credit','draft','offers','human','cards','limits','receipts','points','coupons','info']
  for (const [i, text] of all.entries()) {
    const fresh = start()
    await fresh.ask(text)
    assert.equal(fresh.a.messages.at(-1).kind, kinds[i], text)
    assert.equal(fresh.a.ledger.events.length, 0)
    assert.equal(fresh.a.dialog, null)
  }
  hit(c, 'back')
  hit(c, 'offer', 'coffee')
  hit(c, 'go', 'chat')
  for (const phrase of ['这项活动我能参加吗？', '在哪里用', '这张券什么时候到期？', '可以领吗？']) {
    await c.ask(phrase)
    assert.equal(c.a.messages.at(-1).item, 'coffee', phrase)
    assert.equal(c.a.context.draft, undefined)
  }
})

test('money fields round-trip the exact decimal, preserve invalid input and reject a stale review', async () => {
  const c = start()
  await c.ask('给林晓转账')
  const s = c.a.ledger
  c.a.inputAmount('1098.5')
  assert.equal(displayAmount(s, c.a.context.draft), '1,098.50')
  assert.equal(displayAmount(s, c.a.context.draft, true), '1098.5')
  const first = c.a.context.draft.nonce
  hit(c, 'review', first)
  hit(c, 'dismiss')
  c.a.inputAmount('1098.501')
  assert.equal(displayAmount(s, c.a.context.draft), '1098.501')
  assert.equal(c.a.context.draft.amount, null)
  c.a.inputAmount('0.01')
  const last = c.a.context.draft.nonce
  hit(c, 'review', last)
  assert.match(page(c), /0\.01/)
  c.dispatch('confirm', first)
  assert.equal(s.events.length, 0)
  hit(c, 'confirm', last)
  assert.equal(assets(s), cards.daily.balance + cards.save.balance - 1)
})

test('automatic docking chooses a full gap above protected actions, including overlapping text', () => {
  const box = {height: 426, size: 58}
  assert.equal(restPosition(box, []), 362)
  assert.equal(restPosition(box, [[308, 340], [354, 394], [310, 403]]), 246)
  assert.equal(restPosition(box, [[160, 219], [308, 340], [354, 394], [310, 403]]), 246)
  assert.equal(restPosition(box, [[0, 79], [80, 155], [156, 204], [212, 360], [415, 459]]), null)
  assert.equal(restPosition({height: 40, size: 58}, []), null)
})

test('search only hands a question to chat on request and keeps unsent text and the result list', async () => {
  let calls = 0
  const c = start({resolveIntent: async () => { calls++ }})
  const term = '这个月餐饮花了多少'
  hit(c, 'openSearch')
  c.dispatch('lookup', term)
  assert.equal(c.a.messages.length, 0)
  assert.match(page(c), /问小岚「这个月餐饮花了多少」/)
  c.ui.searchDraft = '还没搜的第二个问题'
  c.ui.scroll = 83
  await c.dispatch('ask', term)
  assert.equal(c.a.context.filter.category, '餐饮')
  assert.equal(c.a.context.filter.period, 'month')
  assert.equal(c.a.ledger.events.length, 0)
  assert.equal(calls, 0)
  hit(c, 'back')
  assert.equal(c.ui.page, 'more')
  assert.equal(c.ui.query, term)
  assert.equal(c.ui.searchDraft, '还没搜的第二个问题')
  assert.equal(c.ui.scroll, 83)
  c.dispatch('lookup', '验证码 123456')
  assert.equal(c.a.messages.at(-1).kind, 'privacy')
  assert.doesNotMatch(page(c), /123456/)
  assert.equal(calls, 0)
})

test('a submitted form collapses, duplicate payment requests locate the slip and suggestions skip settled bills', async () => {
  const c = start()
  await c.ask('交电费')
  const receipt = submit(c)
  assert.match(page(c), /生活缴费信息已确认/)
  assert.doesNotMatch(page(c), /此表单已关闭|data-lw="review"/)
  await c.ask('再帮我交电费')
  assert.match(page(c), /无需重复缴费/)
  assert.equal(c.a.context.draft, undefined)
  const compose = page(c).split('<div class="lw-compose">').at(-1)
  assert.doesNotMatch(compose, /交电费/)
  assert.match(compose, /交水费/)
  assert.equal(c.a.ledger.events.length, 1)
  hit(c, 'record', receipt.id)
  assert.match(page(c), /已确认|模拟回执/)
  const d = start()
  await d.ask('信用卡全额还款')
  submit(d)
  await d.ask('信用卡还欠多少')
  assert.match(d.a.messages.at(-1).text, /已还清/)
  assert.doesNotMatch(page(d).split('<div class="lw-compose">').at(-1), /还信用卡/)
})

test('unframed landscape fills the host even with a desktop pointer, only deliberate expansion limits width', async () => {
  const css = postcss.parse(await readFile(new URL('../src/bank/style.css', import.meta.url), 'utf8'))
  const constrained = []
  css.walkRules(rule => {
    if (rule.selectors.some(s => s.endsWith(' .lw-device')) && rule.nodes.some(n => n.prop === 'max-width')) {
      constrained.push(rule.selector)
    }
  })
  assert.deepEqual(constrained, ['.lw-bank[data-expanded] .lw-device'])
})
