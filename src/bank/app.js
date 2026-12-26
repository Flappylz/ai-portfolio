import { createSession } from './session.js'
import { clock, cards, actions, categories, contacts, utilities, offers, rewards, services, problem, has, searchRows, creditCycle } from './ledger.js'
import { isPrivate } from './intent.js'
import { status } from './art.js'
import { frame, renderApp, issueText } from './views.js'

export const initialUI = () => ({ page: 'home', key: '', query: '', panel: '', filter: { period: 'month' }, text: '', mask: false })
const destinations = ['home', 'bills', 'chat', 'offers', 'me', 'more', 'notices', 'receipts', 'points', 'coupons', 'utilities', 'credit', 'cards']

// The controller also runs headlessly in the Node interaction tests.
export function controller(options = {}, paint = () => {}) {
  const a = createSession(options)
  const ui = initialUI()
  const stack = []
  let closed = false

  function navigate(page, key = '', tab = false) {
    if (page === 'chat' && ui.page === page) return
    if (ui.page === 'chat') a.interrupt()
    if (tab) stack.length = 0
    else if (ui.page !== page || key !== ui.key) {
      if (stack.length >= 25) stack.shift()
      stack.push({ page: ui.page, key: ui.key, query: ui.query, panel: ui.panel, filter: { ...ui.filter }, scroll: ui.scroll || 0, atEnd: ui.atEnd })
    }
    ui.key = key
    ui.page = page
    ui.panel = ''
    ui.query = ''
    ui.scroll = 0
    ui.atEnd = false
    if (page === 'bills') ui.filter = { period: 'month' }
  }
  function back() {
    a.interrupt()
    Object.assign(ui, stack.pop() || { page: 'home', key: '', query: '', panel: '', scroll: 0 })
  }
  function ask(text, refocus = false) {
    if (closed || !text.trim() || a.dialog) return
    a.interrupt()
    navigate('chat')
    ui.text = ''
    const response = a.ask(text)
    paint('end', refocus)
    if (a.pending) response.then(() => {
      if (!closed && ui.page === 'chat' && !a.pending) paint('end')
    })
    return response
  }
  function show(result, label) {
    navigate('chat')
    a.show(result, label)
  }
  function follow(id, ids, filter) {
    const index = ids.indexOf(id) + 1
    if (!index) return
    a.context = { ids, filter, suspended: a.context.draft || a.context.suspended }
    show({ intent: 'detail', index }, '第 ' + index + ' 笔是怎么回事？')
  }
  function talk(intent, key) {
    if (!key && (a.context.draft?.intent === intent || a.context.suspended?.intent === intent)) {
      navigate('chat')
      if (a.context.suspended) a.show({ intent: 'resume' }, '继续' + actions[intent])
      return
    }
    const fields = {}
    if (has(cards, key)) fields.card = key
    if (key && !fields.card) fields.item = key
    if (has(actions, intent)) a.context = {}
    show({ intent, ...fields })
  }
  function dispatch(action, value = '', tab = false) {
    if (closed) return
    const [key, arg] = String(value).split('|')
    const s = a.ledger
    if (a.pending && ['cancel','choose','review'].includes(action)) a.interrupt()
    let mode = 'start'
    if (a.dialog && !['dismiss', 'confirm', 'cancel'].includes(action)) return
    if (!a.dialog && ['dismiss', 'confirm'].includes(action)) return
    switch (action) {
      case 'back': back(); mode = 'keep'; break
      case 'go':
        if (!destinations.includes(key)) return
        navigate(key, '', tab && key !== 'chat')
        break
      case 'cloud': a.toggleCloud(); mode = 'keep'; break
      case 'ask': return ask(value)
      case 'talk': talk(key, arg); break
      case 'card': if (has(cards, key)) navigate('card', key); break
      case 'repeat': {
        const tx = s.rows.find(t => t.id === key)
        if (tx?.category !== '转账' || tx.amount >= 0 || !contacts.includes(tx.title)) return
        // Reuse only the two parties. The amount, nonce and review must be new.
        a.context = {}
        show({ intent: 'transfer', contact: tx.title, card: tx.card }, '再给' + tx.title + '转一笔')
        break
      }
      case 'panel':
        ui.panel = ui.panel === key ? '' : key
        mode = 'keep'
        break
      case 'openSearch': navigate('more'); break
      case 'lookup': {
        const term = value.trim().slice(0, 30)
        if (isPrivate(term)) { show({ intent: 'private' }, ''); break }
        ui.query = term
        break
      }
      case 'matches': {
        const keyword = ui.query
        if (!keyword) return
        navigate('bills')
        ui.filter = { period: 'all', keyword }
        break
      }
      case 'txCard': {
        const tx = s.rows.find(r => r.id === key)
        if (tx) show({ intent: tx.card === 'credit' ? 'credit' : 'balance', card: tx.card }, '查尾号 ' + cards[tx.card].number + ' 的卡')
        break
      }
      case 'cardBills': navigate('bills'); ui.filter = { card: key, period: 'all' }; break
      case 'tx': navigate('detail', key); break
      case 'record': navigate('receipt', key); break
      case 'follow': {
        const last = stack.at(-1)
        const cycle = (last?.page === 'credit' || (last?.page === 'card' && last.key === 'credit')) && last.panel
        const filter = last?.page === 'bills' ? last.filter : { period: 'all' }
        if (last?.page === 'more' && last.query) filter.keyword = last.query
        if (cycle) filter.card = 'credit'
        const list = cycle ? creditCycle(s, cycle) : searchRows(s, filter)
        follow(key, list.map(t => t.id), filter)
        break
      }
      case 'compareBills': {
        const m = a.messages.find(item => item.id === Number(key) && item.kind === 'compare')
        if (!m) return
        navigate('bills')
        ui.filter = { ...m.filter, period: arg }
        break
      }
      case 'chatTx':
      case 'all':
      case 'largest': {
        const m = a.messages.find(item => item.id === Number(arg || key))
        if (!m?.ids) return
        if (action === 'all') {
          navigate('bills')
          ui.filter = { ...m.filter }
        } else if (action === 'largest') {
          a.context = { ids: m.ids, filter: m.filter, suspended: a.context.draft || a.context.suspended }
          show({ intent: 'detail', largest: true }, '最大的是哪一笔？')
        } else follow(key, m.ids, m.filter)
        break
      }
      case 'spend':
        if (!categories.includes(key)) return
        ui.filter = { ...ui.filter, flow: 'out', category: key }
        ui.panel = ''
        break
      case 'sort': ui.filter.sort = ui.filter.sort ? '' : 'largest'; break
      case 'filter':
        if (!['card', 'period', 'flow', 'category'].includes(key)) return
        ui.filter[key] = arg
        ui.panel = ''
        break
      case 'search': {
        const term = value.trim().slice(0, 30)
        if (isPrivate(term)) { show({ intent: 'private' }, ''); break }
        ui.filter.keyword = term
        delete ui.filter.amount
        break
      }
      case 'resetFilter': ui.filter = { period: 'all' }; ui.panel = ''; break
      case 'analyse': show({ intent: 'stats', ...ui.filter }, '分析这些交易'); break
      case 'read': a.markRead(); mode = 'keep'; break
      case 'notice': {
        const notice = s.notices[Number(key)]
        if (!notice) return
        a.markRead(Number(key))
        navigate(notice.page, notice.id)
        break
      }
      case 'mask': ui.mask = !ui.mask; mode = 'keep'; break
      case 'choose': {
        const d = a.context.draft
        if (!d) return
        mode = 'keep'
        const catalog = d.intent === 'pay' ? utilities : d.intent === 'redeem' ? rewards : d.intent === 'ticket' ? services : offers
        if (key === 'item' && has(catalog, arg) || key === 'card' && has(cards, arg) ||
            key === 'contact' && contacts.includes(arg) || key === 'amount' && ['full', 'minimum'].includes(arg)) {
          a.edit({ [key]: arg })
        }
        break
      }
      case 'review':
        if (key !== a.context.draft?.nonce) return
        a.review()
        mode = 'keep'
        break
      case 'cancel': a.cancel(); break
      case 'clear':
        a.interrupt()
        if (a.messages.length) a.dialog = { kind: 'clear' }
        else ui.text = ''
        mode = 'keep'
        break
      case 'reset': a.dialog = { kind: 'reset' }; mode = 'keep'; break
      case 'dismiss': a.dialog = null; mode = 'keep'; break
      case 'confirm':
        if (a.dialog.kind === 'review') a.confirm(value)
        else if (a.dialog.kind === 'reset') {
          a.reset()
          stack.length = 0
          Object.assign(ui, initialUI())
        } else {
          a.clear()
          ui.text = ''
        }
        break
      default: return
    }
    paint(mode === 'start' && ui.page === 'chat' && a.messages.length ? 'end' : mode)
  }
  return { a, ui, dispatch, ask, close() { closed = true; a.interrupt() } }
}

// Follow the message tail only while the reader is there. No document scrolling:
// the host already follows the visible viewport when a keyboard opens.
export function trackScroll(scroll, chat) {
  if (typeof ResizeObserver !== 'function') return () => {}
  const atEnd = () => scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 3
  let pinned = chat && atEnd()
  const remember = () => { pinned = chat && atEnd() }
  const resized = new ResizeObserver(() => {
    const field = document.activeElement
    if (scroll.contains(field) && field.matches('input, select')) {
      const box = scroll.getBoundingClientRect()
      const input = field.getBoundingClientRect()
      const gap = Math.min(12, Math.max(0, (box.height - input.height) / 2))
      if (input.bottom > box.bottom - gap) scroll.scrollTop += input.bottom - box.bottom + gap
      else if (input.top < box.top + gap) scroll.scrollTop -= box.top + gap - input.top
    } else if (pinned) scroll.scrollTop = scroll.scrollHeight
  })
  scroll.addEventListener('scroll', remember, { passive: true })
  resized.observe(scroll)
  const content = scroll.querySelector('.lw-feed')
  if (content) resized.observe(content)
  return () => {
    resized.disconnect()
    scroll.removeEventListener('scroll', remember)
  }
}

// CSS owns all frame breakpoints. The handle has a non-zero height only when
// the phone is visible. Insert the status bar outside the live app subtree.
export function watchFrame(root) {
  const handle = root.querySelector('.lw-handle')
  const screen = root.querySelector('.lw-screen')
  let bar, timer, observer
  let disposed = false

  function tick() {
    if (!bar || disposed) return
    const now = new Date()
    bar.querySelector('time').textContent = clock(now)
    timer = setTimeout(tick, 60000 - now.getTime() % 60000)
  }
  function remove() {
    if (!bar) return
    clearTimeout(timer)
    bar.remove()
    bar = null
  }
  function sync() {
    if (disposed) return
    if (!(handle.offsetHeight > 0)) return remove()
    if (bar) return
    screen.insertAdjacentHTML('afterbegin', '<div class="lw-status" aria-hidden="true"><time></time><i></i>' + status + '</div>')
    bar = screen.querySelector('.lw-status')
    tick()
  }

  // A previously display:none handle may not deliver its first size until
  // after the viewport has already changed. Also sample at the resize event.
  // Both paths are idempotent and read the same CSS-owned visibility signal.
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(sync)
    observer.observe(handle)
    observer.observe(root)
  }
  globalThis.addEventListener?.('resize', sync)
  sync()
  return {
    sync,
    dispose() {
      disposed = true
      observer?.disconnect()
      globalThis.removeEventListener?.('resize', sync)
      remove()
    },
  }
}

export function mount(host, options) {
  let storage
  try { storage = window.sessionStorage } catch { /* Not available in some embedded views. */ }
  host.innerHTML = frame()
  const root = host.querySelector('.lw-bank')
  const app = root.querySelector('.lw-app')
  const device = root.querySelector('.lw-device')
  const phone = watchFrame(root)
  const expand = root.querySelector('.lw-expand')
  const intro = root.querySelector('.lw-intro')
  const { a, ui, dispatch, ask, close } = controller({ storage, ...options }, paint)
  let disposed = false
  let untrack
  function toggleDisplay() {
    if (a.dialog) return
    // Keep the same DOM, navigation stack, scroll owner and live form.
    const expanded = root.toggleAttribute('data-expanded')
    expand.setAttribute('aria-pressed', String(expanded))
    phone.sync()
  }

  function paint(mode, refocus) {
    if (disposed) return
    const active = document.activeElement
    const typing = active?.closest('[data-chat]') && root.contains(active)
    const position = typing ? active.selectionStart : null
    const saved = app.querySelector('.lw-compose .lw-chips')?.scrollLeft
    untrack?.()
    device.dataset.page = ui.page
    intro.inert = Boolean(a.dialog)
    app.innerHTML = renderApp(a, ui)
    const scroll = app.querySelector('.lw-scroll')
    const pin = mode === 'end' || (mode === 'keep' && ui.page === 'chat' && ui.atEnd)
    scroll.scrollTop = pin ? scroll.scrollHeight : mode === 'keep' ? ui.scroll : 0
    ui.scroll = scroll.scrollTop
    untrack = trackScroll(scroll, ui.page === 'chat')
    if (a.dialog) {
      app.querySelector('.lw-modal button')?.focus({ preventScroll: true })
    } else if (ui.page === 'chat' && (refocus || typing)) {
      const input = app.querySelector('[data-chat] input')
      input.focus({ preventScroll: true })
      if (position != null && !refocus) input.setSelectionRange(position, position)
    } else if (active?.closest?.('.lw-modal')) {
      const next = app.querySelector('[data-lw="review"]') || app.querySelector('[data-lw="reset"], [data-lw="clear"]')
      next?.focus({ preventScroll: true })
    }
    if (mode === 'keep' && saved) {
      const chips = app.querySelector('.lw-compose .lw-chips')
      if (chips) chips.scrollLeft = saved
    }
  }

  function remember() {
    const scroll = app.querySelector('.lw-scroll')
    ui.scroll = scroll?.scrollTop || 0
    ui.atEnd = scroll && scroll.scrollHeight - scroll.clientHeight - ui.scroll <= 3
  }
  function click(e) {
    const btn = e.target.closest('[data-lw]')
    if (!btn || !root.contains(btn) || btn.disabled) return
    if (btn === expand) return toggleDisplay()
    remember()
    dispatch(btn.dataset.lw, btn.dataset.v, Boolean(btn.closest('.lw-tabs')))
    if (btn.dataset.lw === 'openSearch') app.querySelector('[data-lookup] input')?.focus({ preventScroll: true })
  }
  function input(e) {
    if (e.target.closest('[data-chat]')) ui.text = e.target.value
    if (e.target.matches('[data-amount]')) {
      a.inputAmount(e.target.value)
      const form = e.target.closest('.lw-form')
      form.querySelector('.lw-error').textContent = issueText(a.ledger, a.context.draft)
      const reviewButton = form.querySelector('[data-lw="review"]')
      reviewButton.dataset.v = a.context.draft.nonce
      reviewButton.disabled = Boolean(problem(a.ledger, a.context.draft))
      form.querySelectorAll('[data-v^="amount|"]').forEach(b => b.setAttribute('aria-pressed', 'false'))
    }
  }
  function change(e) {
    if (e.target.dataset.filter) {
      remember()
      dispatch('filter', e.target.dataset.filter + '|' + e.target.value)
    }
  }
  function submit(e) {
    e.preventDefault()
    remember()
    const value = e.target.querySelector('input').value
    if (e.target.matches('[data-lookup]')) dispatch('lookup', value)
    else if (e.target.matches('[data-search]')) dispatch('search', value)
    else if (!a.pending) ask(value, true)
  }
  function keydown(e) {
    if (!a.dialog) {
      if (e.key === 'Escape' && root.hasAttribute('data-expanded')) {
        e.preventDefault()
        toggleDisplay()
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      dispatch('dismiss')
    }
    if (e.key === 'Tab') {
      const buttons = Array.from(app.querySelectorAll('.lw-modal [tabindex="0"], .lw-modal button'))
      const edge = e.shiftKey ? buttons[0] : buttons.at(-1)
      if (document.activeElement === edge) {
        e.preventDefault()
        buttons[e.shiftKey ? buttons.length - 1 : 0].focus()
      }
    }
  }
  const handlers = { click, input, change, submit, keydown }
  for (const [event, handler] of Object.entries(handlers)) root.addEventListener(event, handler)
  if (options?.scenario === 'transfer') ask('给林晓转 200 元')
  else paint()
  return () => {
    if (disposed) return
    disposed = true
    close()
    untrack?.()
    phone.dispose()
    for (const [event, handler] of Object.entries(handlers)) root.removeEventListener(event, handler)
    root.remove()
  }
}
