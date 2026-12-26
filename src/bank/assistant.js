import { actions, cards, cash, cycleNames, has, offers, periods, searchRows } from './ledger.js'
import { button, esc } from './controls.js'
import { icon } from './art.js'
import { symbol } from './symbols.js'

export const initialDock = () => ({ side: 'right', position: 1, folded: false, moved: false })

// Match the visible order, including credit-cycle and directory drill-downs.
export function statementScope(s, ui) {
  let filter
  if (ui?.page === 'bills') filter = { ...ui.filter }
  else if (ui?.page === 'more' && ui.query) filter = { period: 'all', keyword: ui.query }
  else if ((ui?.page === 'credit' || ui?.page === 'card' && ui.key === 'credit') && has(cycleNames, ui.panel)) {
    filter = { period: 'all', card: 'credit', cycle: ui.panel }
  }
  if (filter) return { filter, ids: searchRows(s, filter).map(r => r.id) }
}

// Only an explicit quick question or typed follow-up consumes a page reference.
// Opening the assistant alone must not replace a conversation or a pending form.
export function pageTopic(a, ui, origin) {
  const s = a.ledger
  const { page, key } = ui
  const statement = statementScope(s, ui)
  if (statement) {
    const { ids, filter } = statement
    const flow = { in: '收入', out: '支出' }[filter.flow]
    const scope = [cycleNames[filter.cycle] || periods[filter.period], filter.category, filter.keyword, flow,
      filter.amount && cash(filter.amount), cards[filter.card]?.number].filter(Boolean).join(' · ')
    if (ids.length) return {
      name: scope + ' · ' + ids.length + ' 笔',
      question: '分析这 ' + ids.length + ' 笔交易',
      result: { ...filter, intent: 'stats' },
      seed: { intent: 'bills', ids, filter, card: filter.card },
    }
    return { name: '没有匹配的交易', question: '查看最近的交易', result: { intent: 'bills', period: 'recent' } }
  }
  if (page === 'detail' || page === 'receipt') {
    const tx = s.rows.find(r => r.id === key)
    if (tx) {
      const list = statementScope(s, origin)
      const ids = list?.ids.includes(key) ? list.ids : [key]
      const index = ids.indexOf(key) + 1
      return {
        name: tx.title + ' · ' + tx.time, question: '这笔交易是怎么回事？',
        result: { intent: 'detail', index },
        seed: { intent: 'detail', ids, index, filter: list?.filter, card: tx.card,
          contact: tx.category === '转账' ? tx.title : undefined },
      }
    }
    const receipt = s.receipts.find(row => row.id === key)
    if (receipt && has(offers, receipt.item)) return pageTopic(a, { page: 'offer', key: receipt.item })
  }
  if (page === 'scan' && ui.panel === 'scanned') {
    if (ui.sample === 'coffee') return pageTopic(a, { page: 'offer', key: ui.sample })
    if (ui.sample === 'power') {
      const result = { intent: 'utilities', item: 'power' }
      return { name: '海湾供电 · 电费单', question: '这笔电费交过了吗？', result, seed: result }
    }
    return { name: '林晓 · 模拟收款码', question: '行内转账收手续费吗？', result: { intent: 'info', item: 'fees' } }
  }
  if (page === 'offer' && offers[key]) {
    const result = { intent: 'offers', item: key }
    return { name: offers[key].title, question: '这项优惠怎么用？', result, seed: result }
  }
  if (page === 'card' && cards[key]) {
    const result = { intent: key === 'credit' ? 'credit' : 'balance', card: key }
    return { name: cards[key].title + ' · ' + cards[key].number, question: '查看这张卡的情况', result, seed: result }
  }
  const choices = {
    credit: ['云帆信用卡 · 8172', '本期还需要还多少？', 'credit'],
    cards: ['我的账户', '各张卡还有多少余额？', 'balance'],
    utilities: ['生活缴费', '还有哪些费用待缴？', 'utilities'],
    offers: ['惠生活', '最近有哪些可领的优惠？', 'offers'],
    coupons: ['我的券包', '查看优惠券使用条件', 'coupons'],
    points: ['积分商城', '我的积分能换什么？', 'points'],
    notices: ['消息中心', '最近有什么新消息？', 'notices'],
    receipts: ['业务回执', '看最近的办理记录', 'receipts'],
    receipt: ['业务回执', '看最近的办理记录', 'receipts'],
    safety: ['安全中心', '我的卡片都正常吗？', 'cards'],
  }
  if (!choices[page]) return null
  const [name, question, intent] = choices[page]
  return { name, question, result: { intent }, seed: page === 'credit' ? { intent, card: 'credit' } : undefined }
}

export function contextPrompt(topic) {
  if (!topic) return ''
  return `<div class="lw-cue">
    ${button('askTopic', symbol('spark', 19) + '<span><small>来自 · ' + esc(topic.name) + '</small><b>' + esc(topic.question) + '</b></span>' + icon('arrow', 18), 'lw-cue-question')}
    ${button('dropTopic', icon('close', 16), 'lw-cue-close', '', 'aria-label="移除本页提问"')}
  </div>`
}

export function assistant(a, ui) {
  const dock = ui.dock
  const topic = pageTopic(a, ui)
  const draft = a.context.draft || a.context.suspended
  const greeting = topic?.question || (draft ? '继续办理' + actions[draft.intent] : '查账、转账，问小岚')
  const style = 'style="--dock-y:' + dock.position + '"'
  const guide = !dock.moved && ['home','bills','detail','offer','credit','utilities','offers'].includes(ui.page)
  const compact = '问问小岚'
  const handle = dock.folded
    ? button('fold', icon('next', 14) + '<i class="lw-bird"></i>', 'lw-tab-handle', '', 'aria-label="展开小岚"')
    : `${button('go', '<i class="lw-bird"></i><b>AI 客服</b>', 'lw-fab', 'chat', 'aria-label="问小岚，打开 AI 客服" aria-description="可拖动或用方向键靠边移动，按 Esc 收起"')}
        ${button('fold', icon('close', 13), 'lw-fold', '', 'aria-label="收起小岚"')}
        ${guide ? button('go', '<span>' + esc(greeting) + '</span><b>' + compact + '</b>', 'lw-guide', 'chat') : ''}`
  return `<aside class="lw-floating" aria-label="悬浮助手" data-side="${dock.side}" data-folded="${dock.folded}" data-moved="${dock.moved}" ${style}>${handle}</aside>`
}

// Search from the bottom up, leaving room for the close button and its shadow.
// Only a complete gap fits. A null result keeps the default edge position.
export function restPosition(room, intervals) {
  let bottom = room.height - 6
  for (const [start, end] of intervals.sort((a, b) => b[1] - a[1])) {
    if (end <= bottom - room.size - 6) break
    bottom = Math.min(bottom, start - 4)
  }
  return bottom >= room.size + 6 ? bottom - room.size : null
}

function freeEdge(scroll, dock, base) {
  const doc = scroll.ownerDocument
  const width = dock.offsetWidth
  const edge = base.right - width - 9
  const occupied = []
  const reserve = box => {
    if (box.right > edge && box.top < base.bottom && box.bottom > base.top) {
      occupied.push([box.top - base.top, box.bottom - base.top])
    }
  }
  // A row may span the screen with a completely free trailing half. Measure
  // its actual text and actions, including multi-line amounts and footnotes.
  const walker = doc.createTreeWalker(scroll, NodeFilter.SHOW_TEXT)
  const range = doc.createRange()
  while (walker.nextNode()) {
    if (!walker.currentNode.data.trim()) continue
    range.selectNodeContents(walker.currentNode)
    for (const box of range.getClientRects()) reserve(box)
  }
  for (const el of scroll.querySelectorAll('button, input, select, svg:not(.lw-card-art)')) {
    const box = el.getBoundingClientRect()
    if (box.width < base.width / 2 || el.matches('.lw-primary, .lw-secondary, input, select')) reserve(box)
  }
  return restPosition({ height: base.height, size: dock.offsetHeight }, occupied)
}

// Prefer the free end of a section heading. Only resolve a fallback at rest,
// never on each scroll event or after a user has deliberately placed the dock.
export function watchDock(scroll) {
  const region = scroll.parentElement
  const dock = region?.querySelector('.lw-floating')
  if (!dock) return () => {}
  const anchor = scroll.querySelector('.lw-dock-place')
  const search = scroll.querySelector('.lw-search-slot')
  const remember = () => {
    region.toggleAttribute('data-scrolled', scroll.scrollTop > 8)
    region.toggleAttribute('data-scrolling', scroll.scrollTop > 8)
  }
  function position() {
    if (dock.dataset.moved === 'true' || dock.dataset.folded === 'true' || dock.dataset.dragging) return
    if (!dock.offsetHeight) return
    const base = region.getBoundingClientRect()
    const slot = anchor?.getBoundingClientRect()
    const room = base.height - dock.offsetHeight
    const offset = slot && slot.top - base.top + (slot.height - dock.offsetHeight) / 2
    // A dense breakdown can fill the whole right edge. Reserve space beside
    // search instead. Base this decision on unreserved geometry so expanding
    // the breakdown and scrolling its rows do not cause a layout feedback loop.
    const fits = slot && offset >= 0 && offset <= room + 10
    let rest
    if (search) {
      const reserved = search.offsetHeight - search.firstElementChild.offsetHeight
      const atTop = offset + scroll.scrollTop - reserved
      const besideSearch = (!slot || atTop > room + 10) && scroll.scrollHeight > scroll.clientHeight + 1
      search.toggleAttribute('data-reserved', besideSearch)
      if (besideSearch && scroll.scrollTop <= 8) rest = Math.max(5, search.getBoundingClientRect().top - base.top)
    }
    rest ??= fits ? Math.min(offset, room - 3) : freeEdge(scroll, dock, base)
    if (rest != null) dock.style.setProperty('--rest-y', rest + 'px')
    else dock.style.removeProperty('--rest-y')
    dock.toggleAttribute('data-busy', !fits && (rest == null || rest < room - 8 || scroll.scrollHeight > scroll.clientHeight + 1))
    region.removeAttribute('data-scrolling')
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(position) : null
  observer?.observe(region)
  if (anchor) observer?.observe(anchor)
  scroll.addEventListener('scroll', remember, { passive: true })
  scroll.addEventListener('scrollend', position)
  globalThis.addEventListener?.('resize', position)
  remember()
  position()
  return () => {
    observer?.disconnect()
    scroll.removeEventListener('scroll', remember)
    scroll.removeEventListener('scrollend', position)
    globalThis.removeEventListener?.('resize', position)
  }
}

const clamp = (v, max = 1) => Math.max(0, Math.min(v, max))

// Percentages keep the dock in the same relative place across rotation, zoom,
// keyboard resize and shell changes. Only pointer travel uses pixel coordinates.
export function dockPoint(box, width, height, x, y) {
  const inset = 8
  const left = clamp(x - box.left - inset, Math.max(0, box.width - width - inset * 2)) + inset
  const position = clamp((y - box.top - inset) / Math.max(1, box.height - height - inset * 2))
  return { side: left + width / 2 < box.width / 2 ? 'left' : 'right', position, left }
}

export function pointerControls(root, ui, dispatch) {
  let drag, preventTap
  function down(e) {
    preventTap = null
    if (drag || e.isPrimary === false || e.button !== 0) return
    const fab = e.target.closest('.lw-fab')
    const promo = e.target.closest('.lw-slide .lw-story')
    const node = fab || promo
    if (!node) return
    const dock = fab?.closest('.lw-floating')
    const box = (dock || node).getBoundingClientRect()
    drag = { node, dock, startX: e.clientX, startY: e.clientY, x: box.x, y: box.y,
      id: e.pointerId, box, moved: false }
    // Only hardware pointers have an active capture id in the browser.
    if (e.isTrusted !== false) node.setPointerCapture?.(e.pointerId)
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return
    const d = drag
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 6) return
    d.moved = true
    if (!d.dock) return
    const { width, height } = d.box
    d.point = dockPoint(d.dock.parentElement.getBoundingClientRect(), width, height, d.x + dx, d.y + dy)
    d.dock.dataset.dragging = 'true'
    d.dock.style.left = d.point.left + 'px'
    d.dock.style.setProperty('--dock-y', d.point.position)
  }
  function finish(e) {
    if (!drag || drag.id !== e.pointerId) return
    const d = drag
    drag = null
    if (!d.moved) return
    preventTap = d.node
    const cancelled = e.type !== 'pointerup'
    if (!d.dock) {
      const dx = e.clientX - d.startX
      if (!cancelled && Math.abs(dx) > Math.max(25, d.box.width * .1) && Math.abs(dx) > Math.abs(e.clientY - d.startY)) {
        const keys = Object.keys(offers)
        const next = (keys.indexOf(ui.promo) + (dx < 0 ? 1 : -1) + keys.length) % keys.length
        dispatch('slide', keys[next])
      }
      return
    }
    if (!cancelled && d.point) Object.assign(ui.dock, { side: d.point.side, position: d.point.position, moved: true })
    d.dock.dataset.side = ui.dock.side
    d.dock.dataset.moved = String(ui.dock.moved)
    d.dock.style.setProperty('--dock-y', ui.dock.position)
    d.dock.style.removeProperty('left')
    delete d.dock.dataset.dragging
    if (ui.dock.moved) d.dock.querySelector('.lw-guide')?.remove()
  }
  function consumeClick(e) {
    const ignore = preventTap && preventTap.contains(e.target) && e.detail !== 0
    preventTap = null
    if (ignore) e.preventDefault()
    return ignore
  }
  function keyboard(e) {
    const node = e.target.closest('.lw-fab')
    if (!node || e.altKey || e.ctrlKey || e.metaKey) return false
    const dock = node.closest('.lw-floating')
    const range = Math.max(1, dock.parentElement.clientHeight - dock.offsetHeight - 16)
    const step = 36 / range
    if (!ui.dock.moved && Number.isFinite(dock.offsetTop)) ui.dock.position = clamp((dock.offsetTop - 8) / range)
    switch (e.key) {
      case 'Escape': e.preventDefault(); dispatch('fold'); return true
      case 'ArrowLeft': ui.dock.side = 'left'; break
      case 'ArrowRight': ui.dock.side = 'right'; break
      case 'ArrowUp': ui.dock.position = clamp(ui.dock.position - step); break
      case 'ArrowDown': ui.dock.position = clamp(ui.dock.position + step); break
      case 'Home': ui.dock.position = 0; break
      case 'End': ui.dock.position = 1; break
      default: return false
    }
    e.preventDefault()
    ui.dock.moved = true
    dock.querySelector('.lw-guide')?.remove()
    dock.dataset.side = ui.dock.side
    dock.dataset.moved = 'true'
    dock.style.setProperty('--dock-y', ui.dock.position)
    return true
  }
  return { keyboard, consumeClick, handlers: { pointerdown: down, pointermove: move, pointerup: finish, pointercancel: finish, lostpointercapture: finish } }
}
