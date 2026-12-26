import { createSession } from './session.js'
import { clock, cards, actions, contacts, utilities, offers, rewards, services, problem, has, searchRows } from './ledger.js'
import { isPrivate } from './intent.js'
import { frame, renderApp, issueText } from './views.js'

export const initialUI = () => ({ page: 'home', key: '', filter: { period: 'month' }, text: '', mask: false })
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
      stack.push({ page: ui.page, key: ui.key, filter: { ...ui.filter }, scroll: ui.scroll || 0 })
    }
    ui.key = key
    ui.page = page
    ui.scroll = 0
    if (page === 'bills') ui.filter = { period: 'month' }
  }
  function back() {
    a.interrupt()
    Object.assign(ui, stack.pop() || { page: 'home', key: '', scroll: 0 })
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
        const filter = last?.page === 'bills' ? last.filter : { period: 'all' }
        follow(key, searchRows(s, filter).map(t => t.id), filter)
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
      case 'sort': ui.filter.sort = ui.filter.sort ? '' : 'largest'; break
      case 'filter': ui.filter[key] = arg; break
      case 'search': {
        const term = value.trim().slice(0, 30)
        if (isPrivate(term)) return ask(term)
        ui.filter.keyword = term
        delete ui.filter.amount
        break
      }
      case 'resetFilter': ui.filter = { period: 'all' }; break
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
    paint(mode === 'start' && ui.page === 'chat' ? 'end' : mode)
  }
  return { a, ui, dispatch, ask, close() { closed = true; a.interrupt() } }
}

export function mount(host, options) {
  let storage
  try { storage = window.sessionStorage } catch { /* Not available in some embedded views. */ }
  host.innerHTML = frame()
  const root = host.querySelector('.lw-bank')
  const app = root.querySelector('.lw-app')
  const device = root.querySelector('.lw-device')
  const time = root.querySelector('time')
  const { a, ui, dispatch, ask, close } = controller({ storage, ...options }, paint)
  const timer = setInterval(() => { time.textContent = clock(new Date()) }, 15000)
  let disposed = false

  function paint(mode, refocus) {
    if (disposed) return
    const active = document.activeElement
    const typing = active?.closest('[data-chat]') && root.contains(active)
    const position = typing ? active.selectionStart : null
    const saved = app.querySelector('.lw-compose .lw-chips')?.scrollLeft
    device.dataset.page = ui.page
    app.innerHTML = renderApp(a, ui)
    const scroll = app.querySelector('.lw-scroll')
    scroll.scrollTop = mode === 'end' ? scroll.scrollHeight : mode === 'keep' ? ui.scroll : 0
    ui.scroll = scroll.scrollTop
    if (a.dialog) {
      app.querySelector('.lw-modal button')?.focus({ preventScroll: true })
    } else if (ui.page === 'chat' && (refocus || typing)) {
      const input = app.querySelector('[data-chat] input')
      input.focus({ preventScroll: true })
      if (position != null && !refocus) input.setSelectionRange(position, position)
    } else if (active?.closest?.('.lw-modal')) {
      const next = app.querySelector('[data-lw="review"], [data-lw="reset"], [data-lw="clear"]')
      next?.focus({ preventScroll: true })
    }
    if (mode === 'keep' && saved) {
      const chips = app.querySelector('.lw-compose .lw-chips')
      if (chips) chips.scrollLeft = saved
    }
  }

  function remember() { ui.scroll = app.querySelector('.lw-scroll')?.scrollTop || 0 }
  function click(e) {
    const btn = e.target.closest('[data-lw]')
    if (!btn || !root.contains(btn) || btn.disabled) return
    remember()
    dispatch(btn.dataset.lw, btn.dataset.v, Boolean(btn.closest('.lw-tabs')))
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
    if (e.target.matches('[data-search]')) dispatch('search', value)
    else if (!a.pending) ask(value, true)
  }
  function keydown(e) {
    if (!a.dialog) return
    if (e.key === 'Escape') {
      e.preventDefault()
      dispatch('dismiss')
    }
    if (e.key === 'Tab') {
      const buttons = Array.from(app.querySelectorAll('.lw-modal button'))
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
    clearInterval(timer)
    for (const [event, handler] of Object.entries(handlers)) root.removeEventListener(event, handler)
    root.remove()
  }
}
