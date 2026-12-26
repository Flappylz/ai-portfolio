import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import postcss from 'postcss'
import { controller, mount, trackScroll, watchFrame } from '../src/bank/app.js'
import { bay } from '../src/bank/art.js'
import { frame, renderApp } from '../src/bank/views.js'

const stylesheet = await readFile(new URL('../src/bank/style.css', import.meta.url), 'utf8')
const css = postcss.parse(stylesheet)
const rules = []
css.walkRules(rule => rules.push(rule))
function declaration(selector, property) {
  const found = rules.find(rule => rule.selectors.includes(selector) && rule.nodes.some(n => n.prop === property))
  assert.ok(found, selector + ' must define ' + property)
  return found.nodes.find(n => n.prop === property).value
}
function numbers(value) {
  return value.match(/\d+(?:\.\d+)?/g).map(Number)
}

// Offline geometry check. Feed the actual CSS expressions virtual host sizes,
// including the two navigation heights from the December 26 measurement grid.
test('the desktop frame has a single scale and a constant, uniform bezel', () => {
  const frame = '.lw-bank:not([data-expanded]) .lw-device'
  const screen = '.lw-bank:not([data-expanded]) .lw-screen'
  const outer = declaration(frame, 'width')
  assert.match(outer, /^min\(\d+px, calc\(\d+cqh \/ [\d.]+\)\)$/)
  const [cap, percent, divisor] = numbers(outer)
  const [boxW, boxH] = numbers(declaration(frame,'aspect-ratio'))
  const [screenW, screenH] = numbers(declaration(screen,'aspect-ratio'))
  const [unit, numerator, denominator] = numbers(declaration(screen,'width'))
  assert.equal(boxH / boxW, 2.06)
  assert.equal(screenH / screenW, 2.17)
  assert.equal(divisor, boxH / boxW)
  assert.equal(unit,100)
  assert.equal(declaration(frame,'height'), 'auto')
  assert.equal(declaration(screen,'height'), 'auto')
  assert.equal(declaration('.lw-bank','container'), 'bank / size')
  assert.equal(declaration('.lw-bank .lw-screen','container'), 'bank-screen / size')
  assert.doesNotMatch(stylesheet, /\b435px\b|(?:d|s|l)?vh\b|transform:\s*scale/)
  const shell = rules.find(r => r.selector === frame)
  assert.equal(shell.parent.name,'container')
  assert.match(shell.parent.parent.params,/not all and \(pointer: coarse\)/)
  const [minWidth, minHeight] = numbers(shell.parent.params)
  for (const [w,h,top] of [
    [1024,768,48],[1280,720,48],[1280,800,48],[1280,900,122],[1366,768,48],
    [1440,900,122],[1536,864,122],[1920,1080,122],[1440,650,48],[2560,1600,126],
  ]) {
    const available = h - top
    assert.ok(w >= minWidth && available >= minHeight)
    const width = Math.min(cap, available * percent / 100 / divisor)
    const height = width * boxH / boxW
    const innerWidth = width * numerator / denominator
    const innerHeight = innerWidth * screenH / screenW
    assert.ok(Math.abs((height - innerHeight) - (width - innerWidth)) < .001)
    assert.ok(innerWidth > 250, 'the smallest framed device must fit active controls')
    assert.ok(height <= available && width < w)
    assert.ok((available - height) / 2 >= 11, 'the frame needs visible margins')
  }
  for (const [w,h] of [
    [320,568],[320,622],[360,740],[390,844],[430,932],[600,740],[768,1024],
    [844,390],[1024,550],[390,344],[844,210],
  ]) {
    assert.ok(w < minWidth || h - 48 < minHeight, 'use bare app at '+w+'×'+h)
  }
})

test('narrow and short windows use a flat app with no status bar or home indicator', () => {
  for (const className of ['lw-bank','lw-layout','lw-device','lw-screen']) {
    const selector = className === 'lw-bank' ? '.lw-bank' : '.lw-bank .' + className
    assert.equal(declaration(selector,'height'),'100%')
    assert.equal(declaration(selector,'width'),'100%')
  }
  for (const name of ['lw-status','lw-handle','lw-intro','lw-coast']) {
    assert.equal(declaration('.lw-bank .'+name,'display'),'none')
  }
  assert.equal(declaration('.lw-bank .lw-scroll','overscroll-behavior'),'contain')
  assert.equal(declaration('.lw-bank .lw-cover','position'),'absolute')
  assert.equal(declaration('.lw-bank .lw-modal','max-height'),'100%')
  assert.equal(declaration('.lw-bank .lw-modal-content','overflow-y'),'auto')
  assert.equal(declaration('.lw-bank .lw-modal-actions','flex'),'none')
  assert.match(stylesheet,/env\(safe-area-inset-bottom/)
  assert.doesNotMatch(stylesheet,/font-size:\s*(?:[0-9]|1[01])px/)
  assert.equal(declaration('.lw-bank .lw-funds','font-size'),'13px')
  assert.match(declaration('.lw-bank [data-options="contact"]','grid-template-columns'),/repeat\(3,/)
})

test('a wide or shallow canvas reveals more of the coastline without distorting the sun', () => {
  const [, x, y, width, height] = bay.match(/viewBox="([-\d]+) ([-\d]+) (\d+) (\d+)"/).map(Number)
  assert.equal(y,0)
  assert.equal(x + width,400)
  assert.match(bay,/preserveAspectRatio="xMaxYMax slice"/)
  const [,cx,cy,r] = bay.match(/<circle cx="(\d+)" cy="(\d+)" r="(\d+)"/).map(Number)
  for (const [w,h] of [[844,136],[580,214],[390,187],[320,154],[254,130]]) {
    const scale = Math.max(w / width,h / height)
    const right = (x + width - cx) * scale
    const bottom = (y + height - cy) * scale
    assert.ok(Math.min(right, bottom, w-right, h-bottom) > r * scale)
  }
  for (const rule of rules.filter(r=>r.selectors.includes('.lw-bank .lw-tabs'))) {
    assert.ok(!rule.nodes.some(n=>n.prop==='max-width'), 'keep a full width tab background')
  }
  assert.equal(declaration('.lw-bank .lw-assets','max-width'), declaration('.lw-bank .lw-top','max-width'))
  assert.match(declaration('.lw-bank .lw-assets','padding'),/var\(--lw-gap\)/)
  assert.equal(declaration('.lw-bank [data-page="home"] .lw-top','padding-left'),'var(--lw-gap)')
})

test('the active transfer form and review sheet each expose a single, specific discard action', async () => {
  const c = controller({resolveIntent:async()=>null})
  await c.ask('给林晓转200')
  await c.ask('改成20元')
  const nonce = c.a.context.draft.nonce
  const page = () => renderApp(c.a,c.ui)
  for (const stage of ['form','review']) {
    if (stage === 'review') c.dispatch('review',nonce)
    const html = page()
    assert.equal((html.match(/data-lw="cancel"/g)||[]).length,1)
    assert.equal((html.match(/放弃转账/g)||[]).length,1)
    assert.doesNotMatch(html,/>取消<|取消办理/)
    assert.match(html,/疑难问句发至云端 AI/)
    assert.match(html,/请勿输入个人信息/)
    assert.match(html,/lw-funds.*余额.*今日可转/)
    assert.match(html,/此表单已关闭/)
  }
  assert.match(page(),/lw-modal-content[\s\S]*lw-modal-actions[\s\S]*返回修改[\s\S]*确认办理/)
  c.dispatch('dismiss')
  assert.equal(c.a.context.draft.amount,2000)
  c.dispatch('cancel')
  assert.equal(c.a.ledger.receipts.length,0)
  assert.equal(c.a.context.draft,undefined)
})

test('resizing follows a pinned chat tail, preserves history and reveals a focused amount field internally', () => {
  const previous = {document:globalThis.document, ResizeObserver:globalThis.ResizeObserver}
  let resize, onScroll, disconnected = false
  const field = {
    matches:()=>true,
    getBoundingClientRect:()=>({top:220,bottom:262,height:42}),
  }
  const scroll = {
    scrollTop:600, clientHeight:400, scrollHeight:1000,
    getBoundingClientRect:()=>({top:60,bottom:180,height:120}),
    addEventListener(type, fn) { assert.equal(type,'scroll'); onScroll = fn },
    removeEventListener(type, fn) { assert.equal(fn,onScroll); onScroll=null },
    querySelector:()=>null, contains:node=>node===field,
  }
  try {
    globalThis.document = {activeElement:null}
    globalThis.ResizeObserver = class {
      constructor(fn) { resize=fn }
      observe(el) { assert.equal(el,scroll) }
      disconnect() { disconnected=true }
    }
    const stop = trackScroll(scroll,true)
    scroll.clientHeight=120
    resize()
    assert.ok(scroll.scrollTop>=880)
    scroll.scrollTop=180
    onScroll()
    resize()
    assert.equal(scroll.scrollTop,180)
    document.activeElement=field
    resize()
    assert.equal(scroll.scrollTop,274)
    stop()
    assert.ok(disconnected)
    assert.equal(onScroll,null)
  } finally { Object.assign(globalThis,previous) }
})

test('desktop view switch preserves active page, edited draft and confirmation state without remounting', () => {
  const previous = globalThis.document
  let renders=0, html='', expanded=false, pressed, dispose
  const listeners = {}
  const scroll = {scrollTop:0,scrollHeight:480}
  const app = {
    querySelector:key=>key==='.lw-scroll'?scroll:null,
    set innerHTML(value) {renders++; html=value},
  }
  const device = {dataset:{}}
  const expand = {closest:()=>expand,setAttribute:(_,value)=>{pressed=value}}
  const root = {
    querySelector:key=>({'.lw-app':app,'.lw-device':device,'.lw-expand':expand})[key]||{},
    contains:()=>true,
    addEventListener:(key,fn)=>{listeners[key]=fn},
    removeEventListener:key=>{delete listeners[key]},
    toggleAttribute:name=>{assert.equal(name,'data-expanded');return expanded=!expanded},
    hasAttribute:()=>expanded, remove(){},
  }
  try {
    assert.match(frame(),/放大界面[\s\S]*恢复机身/)
    globalThis.document = {activeElement:null}
    dispose = mount({querySelector:()=>root},{scenario:'transfer'})
    const input = {closest:key=>key==='[data-chat]'?null:{
      querySelector:()=>({dataset:{}}),querySelectorAll:()=>[],
    },matches:()=>true,value:'28.47'}
    listeners.input({target:input})
    const before = renders
    listeners.click({target:expand})
    assert.equal(pressed,'true')
    assert.equal(device.dataset.page,'chat')
    listeners.keydown({key:'Escape',preventDefault(){}})
    assert.equal(pressed,'false')
    assert.equal(renders,before)
    assert.ok(html.includes('核对信息'))
    const choice = {dataset:{lw:'choose',v:'card|save'},closest:key=>key==='[data-lw]'?choice:null}
    listeners.click({target:choice})
    assert.match(html,/value="28.47"/)
    const nonce = html.match(/data-lw="review" data-v="([^"]+)"/)[1]
    choice.dataset={lw:'review',v:nonce}
    listeners.click({target:choice})
    assert.match(html,/role="dialog"/)
    listeners.click({target:expand})
    assert.equal(pressed,'false')
    assert.match(html,/¥28.47/)
  } finally {
    dispose?.()
    globalThis.document=previous
  }
})


for (const observed of [true, false]) {
  test('the frame clock follows only the handle via ' + (observed ? 'ResizeObserver' : 'resize fallback'), () => {
    assert.doesNotMatch(frame(), /lw-status|<time>/)
    const originals = new Map(['ResizeObserver', 'addEventListener', 'removeEventListener', 'setTimeout', 'clearTimeout']
      .map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]))
    const handle = { offsetHeight: 0 }
    const timers = new Map()
    let next = 0, resize, detached = false, disconnected = false, bar, listener
    const root = {querySelector: selector => selector === '.lw-handle' ? handle : screen}
    const screen = {
      insertAdjacentHTML(where, html) {
        assert.equal(where, 'afterbegin')
        assert.match(html, /class="lw-status"[\s\S]*<time>/)
        assert.ok(!bar)
        const time = {}
        bar = { querySelector: () => time, remove() { bar = null } }
      },
      querySelector: selector => selector === '.lw-status' ? bar : null,
    }
    try {
      globalThis.ResizeObserver = observed ? class {
        constructor(fn) { resize = fn }
        observe(el) { assert.ok(el === handle || el === root) }
        disconnect() { disconnected = true }
      } : undefined
      globalThis.addEventListener = (name, fn) => { assert.equal(name, 'resize'); listener = fn }
      globalThis.removeEventListener = (name, fn) => {
        assert.equal(name, 'resize')
        assert.equal(fn, listener)
        detached = true
      }
      globalThis.setTimeout = (fn, ms) => {
        assert.ok(ms > 0 && ms <= 60000)
        timers.set(++next, fn)
        return next
      }
      globalThis.clearTimeout = id => timers.delete(id)
      const phone = watchFrame(root)
      assert.equal(typeof listener, 'function')
      if (observed) assert.equal(typeof resize, 'function')
      assert.equal(timers.size, 0)
      assert.ok(!bar)
      for (let i=0; i<3; i++) {
        handle.offsetHeight = 14
        // Desktop shell appears before the observer delivers its first notification.
        listener()
        assert.ok(bar)
        assert.equal(timers.size, 1)
        resize?.()
        phone.sync()
        assert.equal(timers.size, 1)
        assert.match(bar.querySelector('time').textContent, /^\d{2}:\d{2}$/)
        const tick = timers.get(next)
        timers.delete(next)
        tick()
        assert.equal(timers.size, 1)
        handle.offsetHeight = 0
        if (observed) resize()
        else listener()
        assert.ok(!bar)
        phone.sync()
        assert.ok(!bar)
        assert.equal(timers.size, 0)
      }
      handle.offsetHeight = 12
      listener()
      const queued = timers.get(next)
      phone.dispose()
      queued()
      resize?.()
      listener()
      assert.ok(detached)
      assert.equal(disconnected, observed)
      assert.ok(!bar)
      assert.equal(timers.size, 0)
    } finally {
      for (const [k,d] of originals) {
        if (d) Object.defineProperty(globalThis,k,d)
        else delete globalThis[k]
      }
    }
  })
}
