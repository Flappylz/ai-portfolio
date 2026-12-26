import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import postcss from 'postcss'
import { nearestDockTop, watchDock } from '../src/bank/assistant.js'
import { resizeChat, trackScroll } from '../src/bank/app.js'

test('manual docking fits the entire assistant between the first row and the offer action', () => {
  // 390px screen. The services end at 84 and the CTA starts at 171 in the scroll region.
  const booked = [[171, 198], [0, 84], [224, 360]]
  assert.ok(Math.abs(nearestDockTop(688, 66.16, 163, booked) - 100.84) < .001)
  assert.equal(nearestDockTop(688, 66.16, 8, booked), 93)
  assert.equal(nearestDockTop(688, 66.16, 370, booked), 370)
  assert.deepEqual(booked, [[171, 198], [0, 84], [224, 360]])
})

test('docking clips to the usable edge and excludes partially visible and nested controls', () => {
  assert.equal(nearestDockTop(240, 50, -100, [[-100, -1], [256, 290]]), 8)
  assert.equal(nearestDockTop(240, 50, 240, [[215, 260]]), 161)
  assert.equal(nearestDockTop(240, 50, 0, [[-70, 20], [0, 60], [3, 20]]), 69)
  assert.equal(nearestDockTop(240, 50, 72, [[30, 190]]), null)
  assert.equal(nearestDockTop(65, 50, 8, []), null)
  assert.equal(nearestDockTop(66, 50, 8, []), 8)
  assert.equal(nearestDockTop(300, 54, 120, [[13, 102], [160, 202]]), 211)
})

test('a left-side dock makes text room once and removes it after crossing the screen', () => {
  const state = { moved: true, folded: false, side: 'left', position: .15 }
  const listeners = new Map()
  const dock = { style: {}, dataset: {}, offsetHeight: 58, getBoundingClientRect: () => ({width:48, height:58}) }
  const box = (left, top, width, height) => ({left, top, width, height, right:left + width, bottom:top + height})
  const region = {
    querySelector: () => dock, getBoundingClientRect: () => box(10, 80, 320, 420),
    toggleAttribute() {}, removeAttribute() {},
  }
  const copy = {
    style: {}, getBoundingClientRect: () => box(28 + (parseFloat(copy.style.marginLeft) || 0), 140, 120, 105),
    querySelector: () => ({getBoundingClientRect: () => box(copy.getBoundingClientRect().left, 220, 81, 28)}),
  }
  const scroll = {
    parentElement: region, scrollTop: 0, onscrollend: null,
    addEventListener: (k, fn) => listeners.set(k, fn),
    removeEventListener(k, fn) { assert.equal(listeners.get(k), fn); listeners.delete(k) },
    querySelector: () => null, querySelectorAll: s => s.includes('.lw-story') ? [copy] : [],
  }
  const watcher = watchDock(scroll, state)
  assert.equal(copy.style.marginLeft, '48px')
  const top = dock.style.top
  listeners.get('scroll')()
  listeners.get('scrollend')()
  assert.equal(copy.style.marginLeft, '48px')
  assert.equal(dock.style.top, top)
  state.folded = true
  watcher.position()
  assert.equal(copy.style.marginLeft, '40px')
  state.side = 'right'
  watcher.position()
  assert.equal(copy.style.marginLeft, '')
  watcher.disconnect()
  assert.equal(listeners.size, 0)
  assert.equal(watchDock({parentElement:null}), null)
})

function chatBox() {
  let value = 600
  return {
    clientWidth: 390, clientHeight: 400, scrollHeight: 1000,
    get scrollTop() { return value },
    set scrollTop(v) { value = Math.max(0, Math.min(this.scrollHeight - this.clientHeight, v)) },
    getBoundingClientRect() { return {top:48, bottom:48+this.clientHeight, height:this.clientHeight} },
    querySelector: () => ({children:[]}), contains: () => false,
  }
}

test('the review action is at the tail immediately after expand and restore, before any observer', () => {
  const scroll = chatBox()
  for (const [width, height, length] of [[680, 680, 884], [304, 498, 1330], [660, 700, 620], [360, 483, 1221]]) {
    resizeChat(scroll, () => {
      scroll.clientWidth = width
      scroll.clientHeight = height
      scroll.scrollHeight = length
    })
    assert.equal(scroll.scrollTop, Math.max(0, length - height))
  }
  let changed = 0
  resizeChat({querySelector: () => null}, () => changed++)
  assert.equal(changed, 1)
})

test('changing the shell while reading preserves the first visible message and its offset', () => {
  const scroll = chatBox()
  scroll.scrollTop = 315
  let starts = [0, 180, 300, 480]
  const children = starts.map((_, i) => ({
    getBoundingClientRect: () => ({top:48 + starts[i] - scroll.scrollTop, bottom:48 + (starts[i+1] || 820) - scroll.scrollTop}),
  }))
  scroll.querySelector = () => ({children})
  const before = children[2].getBoundingClientRect().top
  resizeChat(scroll, () => { starts = [0, 135, 220, 365] })
  assert.equal(scroll.scrollTop, 235)
  assert.equal(children[2].getBoundingClientRect().top, before)
})

for (const observed of [true,false]) {
  test('keyboard relayout handles scroll-before-resize and cleans up with ' + (observed ? 'ResizeObserver' : 'the resize fallback'), () => {
    const globals = ['document', 'ResizeObserver', 'visualViewport', 'addEventListener', 'removeEventListener']
    const originals = globals.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
    const listeners = new Map()
    const events = prefix => ({
      addEventListener(name, fn) { listeners.set(prefix + name, fn) },
      removeEventListener(name, fn) {
        assert.equal(listeners.get(prefix + name), fn)
        listeners.delete(prefix + name)
      },
    })
    const scroll = Object.assign(chatBox(), events('box/'))
    try {
      globalThis.document = {activeElement:null}
      globalThis.visualViewport = events('keyboard/')
      Object.assign(globalThis, events('window/'))
      globalThis.ResizeObserver = observed ? class {
        constructor(fn) { listeners.set('observer', fn) }
        observe() {}
        disconnect() { listeners.delete('observer') }
      } : undefined
      const stop = trackScroll(scroll, true)
      scroll.clientHeight = 129
      scroll.scrollHeight = 1100
      listeners.get('box/scroll')()
      listeners.get('keyboard/resize')()
      assert.equal(scroll.scrollTop, 971)
      scroll.clientHeight = 500
      scroll.scrollTop = 600 // browser clamps to its new maximum
      listeners.get('box/scroll')()
      listeners.get('window/resize')()
      scroll.clientHeight = 149
      listeners.get(observed ? 'observer' : 'window/resize')()
      assert.equal(scroll.scrollTop, 951)
      scroll.scrollTop = 61
      listeners.get('box/scroll')()
      scroll.clientHeight = 136
      listeners.get('keyboard/resize')()
      assert.equal(scroll.scrollTop, 61)
      stop()
      assert.equal(listeners.size, 0)
    } finally {
      for (const [name, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor)
        else delete globalThis[name]
      }
    }
  })
}

test('dense service rows reserve a gutter only on the occupied side, including a folded handle', () => {
  const state = { moved:true, side:'left', position:.4, folded:false }
  const bounds = (top, height) => ({left:0, right:320, top, height, width:320, bottom:top+height})
  const grid = {
    dataset: {}, top: 80, matches: s => s.includes('.lw-service-grid'),
    getBoundingClientRect() { return bounds(this.top, 134) },
  }
  const dock = {style:{},dataset:{},offsetHeight:56, getBoundingClientRect: () => ({width:46,height:56})}
  const region = {
    querySelector: () => dock, getBoundingClientRect: () => bounds(94, 170),
    toggleAttribute() {}, removeAttribute() {},
  }
  const scroll = {
    parentElement:region,scrollTop:225,querySelector:()=>null,
    querySelectorAll: s => s.includes('.lw-service-grid') ? [grid] : [],
    addEventListener() {}, removeEventListener() {},
  }
  const watcher = watchDock(scroll, state)
  assert.equal(grid.dataset.dockSide, 'left')
  state.side = 'right'
  state.folded = true
  watcher.position()
  assert.equal(grid.dataset.dockSide, 'right')
  grid.top = -150
  watcher.position()
  assert.equal(grid.dataset.dockSide, undefined)
  watcher.disconnect()
})

test('the carousel reserves its full indicator hit area beneath the visible action on narrow screens', async () => {
  const css = postcss.parse(await readFile(new URL('../src/bank/mobile.css', import.meta.url), 'utf8'))
  const pads = []
  const heights = []
  css.walkRules(rule => {
    if (rule.selectors.includes('.lw-bank .lw-slide .lw-story')) {
      rule.walkDecls(/^padding(-block|-block-end|-bottom)?$/, d => pads.push(d.value))
    }
    if (rule.selectors.includes('.lw-bank .lw-indicators button')) {
      rule.walkDecls('min-height', d => heights.push(d.value))
    }
  })
  assert.deepEqual(heights, ['var(--lw-indicator-height)'])
  assert.ok(pads.length)
  for (const value of pads) assert.ok(value.endsWith(heights[0]), 'Indicator row overlaps the story at padding ' + value)
})
