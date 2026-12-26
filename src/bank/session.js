import { bankBoundary } from '../bank-policy.js'
import {
  actions, cards, storageKey, utilities, offers, until, commit, problem, has, createLedger,
  persist, restore, moneyAction, searchRows, totals, periods, cycleNames, cash, isDebit, cardName,
} from './ledger.js'
import { classify, parseIntent, cents } from './intent.js'

const guide = {
  safety: '可先在卡片管理中冻结模拟卡。这里不能挂失、重置密码或核验身份，请勿发送卡号、证件或验证码。',
  branch: '演示网点「岚湾港支行」在海风路 6 号，模拟营业时间为工作日 9:00–17:00。这里的银行和地址均为虚构。',
  fees: '本演示只支持向三位样例联系人转账。确认后模拟即时到账，不收手续费。你可以在「我的」查看每一笔回执。',
  rates: '演示账户只有活期存款和信用卡，利息入账可从账单查询。这里没有实时报价、投资交易或贷款申请。',
}
const labels = {
  balance: '查看我的余额', cards: '我的银行卡', credit: '信用卡待还多少', limits: '查看转账限额',
  stats: '分析本月收支', bills: '查看账单', offers: '最近有哪些活动', utilities: '还有什么费用没交',
  points: '查看积分', coupons: '我的券包', human: '转人工服务', notices: '查看通知', receipts: '查看回执',
  detail: '查看这笔交易', ...actions,
}
const noDraft = '目前没有待办业务。可以发「给林晓转 200」，再核对并确认。'
const choices = {
  transfer: '选好收款人和付款卡，填上金额就可以核对。也可以直接说「改给周宁 300」。',
  pay: '选一项待缴账单，我会按模拟户号查出金额。',
  repay: '选好付款卡和还款金额，确认后会同步更新本期账单。',
  freeze: '请选择要冻结的卡。冻结后暂停支出，仍可查询和解冻。',
  unfreeze: '请选择要恢复使用的卡片。',
  setLimit: '选一张储蓄卡，再告诉我新的每日转账限额。',
  join: '每个活动限报一次，报名可得 50 积分。',
  claim: '报名后就能领券，我会把券放进你的券包。',
  redeem: '选择一份礼品。兑换后可在券包查看。',
  ticket: '请选择问题类型。我可以模拟提交工单，不会接通真人。',
}

function allowCloud(storage) {
  try { return storage?.getItem('lanwan.cloud') !== 'off' } catch { return true }
}

export function createSession({ storage, resolveIntent, timeout = 5200, now } = {}) {
  const a = {
    ledger: restore(storage, now), messages: [], context: {}, pending: null, dialog: null,
    usesClassifier: typeof resolveIntent === 'function',
    cloud: typeof resolveIntent === 'function' && allowCloud(storage),
    toggleCloud() {
      if (!a.usesClassifier) return
      interrupt()
      a.cloud = !a.cloud
      try { storage?.setItem('lanwan.cloud', a.cloud ? 'on' : 'off') } catch { /* Memory only */ }
    },
    confirm, cancel, review, edit, ask, show, clear, reset, interrupt, markRead, inputAmount,
  }
  let serial = 0
  const message = entry => {
    a.messages.push({ ...entry, id: ++serial })
    if (a.messages.length > 60) a.messages.shift()
  }
  function interrupt() {
    a.pending?.abort()
    a.pending = null
  }
  function clear() {
    interrupt()
    a.messages = []
    a.context = {}
    a.dialog = null
  }
  function reset() {
    clear()
    a.ledger = createLedger(now)
    try { storage?.removeItem(storageKey) } catch { /* Private mode. */ }
  }
  function markRead(i) {
    a.ledger.notices.forEach((notice, j) => { if (i === undefined || i === j) notice.read = true })
    persist(a.ledger, storage)
  }
  function reply(text, kind = '', data = {}) {
    message({ kind, text, ...data })
  }
  function cancel() {
    a.dialog = null
    if (a.context.draft || a.context.suspended) {
      a.context = {}
      reply('已取消，账户没有变化。', 'cancelled')
    } else reply('没有正在办理的业务。已完成的操作可查看回执。', 'records')
  }
  function prepare(intent, slots) {
    const { ledger: s, context: c } = a
    const latest = c.draft?.intent === intent ? c.draft : {}
    const d = { ...latest, intent, ...slots, nonce: 'd' + s.events.length + '-' + (++serial), revision: s.events.length }
    if (moneyAction(intent) || intent === 'setLimit') {
      if (d.card == null) d.card = isDebit(c.card) ? c.card : 'daily'
    }
    if (intent === 'repay' && !s.due) {
      a.context = { intent: 'credit', card: 'credit' }
      return reply('本期账单已经还清了。', 'credit')
    }
    if (intent === 'pay' && s.paid.includes(d.item)) {
      a.context = { intent: 'utilities', item: d.item }
      return reply('本期' + utilities[d.item].title + '已缴清，无需重复缴费。可点下方查看回单。', 'utilities', { item: d.item })
    }
    if (intent === 'pay' && s.paid.length === Object.keys(utilities).length) {
      a.context = { intent: 'utilities' }
      return reply('本期费用已全部缴清。', 'utilities')
    }
    if (intent === 'unfreeze' && !d.card && s.frozen.length === 1) d.card = s.frozen[0]
    const issue = problem(s, d)
    const incomplete = issue.startsWith('请选择') || (issue.startsWith('请输入') && d.amount === undefined)
    const ready = latest.nonce ? '信息已更新，请再核对一次。' : '请核对办理信息。想改哪里，直接告诉我就好。'
    const text = !issue ? ready : incomplete ? choices[intent] : issue
    a.context = { intent, draft: d, card: d.card, item: d.item, contact: d.contact }
    reply(text, 'draft', { nonce: d.nonce, title: actions[intent] })
  }
  function edit(patch) {
    const d = a.context.draft
    if (!d || a.dialog) return
    // A changed field invalidates even a previously dismissed confirmation sheet.
    const next = { ...d, ...patch, nonce: 'd' + a.ledger.events.length + '-' + (++serial) }
    const form = [...a.messages].reverse().find(m => m.kind === 'draft' && m.nonce === d.nonce)
    if (form) form.nonce = next.nonce
    if ('amount' in patch && !('raw' in patch)) delete next.raw
    a.context = { ...a.context, draft: next, card: next.card, contact: next.contact, item: next.item }
  }
  function inputAmount(raw) {
    edit({ raw, amount: raw === '' ? undefined : cents(raw) })
  }
  function review() {
    const { draft } = a.context
    if (!draft) return reply(noDraft)
    const error = problem(a.ledger, draft)
    if (error) return reply(error, 'draft', { nonce: draft.nonce, title: actions[draft.intent] })
    a.dialog = { kind: 'review', draft: { ...draft } }
  }
  function confirm(nonce) {
    const { draft } = a.dialog || {}
    if (!draft || nonce !== draft.nonce || a.context.draft?.nonce !== nonce) return
    a.dialog = null
    const result = commit(a.ledger, draft)
    if (result.error) {
      a.context = {}
      reply(result.error)
      return
    }
    persist(a.ledger, storage)
    const form = [...a.messages].reverse().find(m => m.kind === 'draft' && m.nonce === nonce)
    if (form) form.confirmed = true
    const { card, contact, item, intent } = draft
    a.context = { card, contact, item, intent }
    if (moneyAction(intent)) a.context.ids = [result.receipt.id]
    let resultText = '已完成' + actions[intent] + '。'
    if (intent === 'ticket') resultText = '模拟工单已受理，记录保存在回执里。'
    if (intent === 'transfer') resultText = '已转给' + contact + '，款项已模拟到账。'
    if (intent === 'repay') resultText = a.ledger.due ? '本期还需还款 ' + cash(a.ledger.due) + '。' : '本期信用卡账单已还清。'
    if (intent === 'pay') {
      const count = Object.keys(utilities).length - a.ledger.paid.length
      resultText = count ? utilities[item].title + '已缴清，还剩 ' + count + ' 项待缴。' : '本期生活费用已全部缴清。'
    }
    reply(resultText, 'receipt', { receiptId: result.receipt.id })
    return result.receipt
  }
  function answer(result) {
    const { intent, ...slots } = result
    const { card, item } = slots
    const { context: c, ledger: s } = a
    if (intent === 'cancel') return cancel()
    if (intent === 'resume' && c.suspended) return prepare(c.suspended.intent, c.suspended)
    if (intent === 'review') return review()
    if (intent === 'private') return reply('为保护隐私，请不要输入真实个人信息、账号或验证码。这里只需要选择样例联系人和卡片。', 'privacy')
    if (intent === 'unknown') {
      if (c.draft) return reply('我还没听懂。可以点选卡片上的选项，或说「取消」。', 'draft', { nonce: c.draft.nonce, title: actions[c.draft.intent] })
      return reply('我还没听懂。试试问「上个月餐饮花了多少」，或选择一项业务。', 'help')
    }
    if (has(actions, intent)) {
      if (c.draft?.intent === intent && 'amount' in slots) delete c.draft.raw
      return prepare(intent, slots)
    }
    const suspended = c.draft || c.suspended
    a.context = { intent, card, item, contact: c.contact, suspended }
    switch (intent) {
      case 'info': return reply(guide[item], 'info')
      case 'balance': return card === 'credit' ? reply('这是云帆信用卡的可用额度和待还金额。', 'credit') :
        reply(card ? '这是' + cardName(card) + ' 的余额。' : '这是两张储蓄卡的余额，信用额度单独列出。', 'balance', { card })
      case 'cards': return reply('你有两张储蓄卡和一张信用卡。点选卡片可以管理状态。', 'cards', { card })
      case 'credit':
        a.context.card = 'credit'
        return reply(s.due ? '本期最后还款日是 ' + s.dueDate + '，可以全额或部分还款。' : '本期信用卡账单已还清。', 'credit')
      case 'limits': return reply('每日限额按储蓄卡分别计算，缴费和还款不占转账额度。', 'limits', { card })
      case 'compare': {
        const filter = { ...slots, period: 'month' }
        const rows = searchRows(s, filter)
        const current = totals(rows)
        const previous = totals(searchRows(s, { ...filter, period: 'lastMonth' }))
        const income = filter.flow === 'in'
        const key = income ? 'income' : 'expenses'
        const delta = current[key] - previous[key]
        const diff = delta ? (delta > 0 ? '多 ' : '少 ') + cash(Math.abs(delta)) : '持平'
        const subject = [filter.category, filter.keyword, income ? '收入' : '支出'].filter(Boolean).join(' · ')
        a.context = { intent, filter, ids: rows.map(row => row.id), card, suspended }
        return reply('本月至今的' + subject + '和上月整月相比，' + diff + '。', 'compare', {
          filter, current: current[key], previous: previous[key],
        })
      }
      case 'stats':
      case 'bills': {
        const f = { period: intent === 'stats' ? 'month' : 'recent', ...slots }
        const rows = searchRows(s, f)
        const ids = rows.map(r => r.id)
        const { income, expenses } = totals(rows)
        const text = !ids.length ? '这个范围里没有匹配的交易。可以换个时间或清除筛选。' :
          [cycleNames[f.cycle] || periods[f.period], f.category, f.keyword].filter(Boolean).join(' · ') + '共 ' + ids.length + ' 笔。' +
          (f.flow !== 'out' ? '收入 ' + cash(income) + '。' : '') + (f.flow !== 'in' ? '支出 ' + cash(expenses) + '。' : '')
        a.context = { intent, filter: f, ids, card, suspended }
        return reply(text, intent, { filter: f, ids })
      }
      case 'detail': {
        const ids = c.ids || s.rows.map(r => r.id)
        const index = slots.largest ? ids.indexOf(searchRows(s, { ...c.filter, sort: 'largest' }).find(r => ids.includes(r.id))?.id) + 1 : slots.index ?? 1
        const tx = s.rows.find(row => row.id === ids[index - 1])
        if (!tx) {
          a.context = c
          return reply('当前列表只有 ' + ids.length + ' 笔，请换个序号。')
        }
        a.context = { intent, filter: c.filter, ids, index, suspended, card: tx.card, contact: tx.category === '转账' ? tx.title : undefined }
        const direction = tx.amount > 0 ? '入账' : '支出'
        const source = cards[tx.card]
        const status = tx.card === 'credit' ? (tx.date > s.statement ? '这笔还未出账。' : '这笔已计入本期账单。') : ''
        return reply('第 ' + index + ' 笔来自尾号 ' + source.number + ' 的' + source.title + '，' +
          direction + ' ' + cash(Math.abs(tx.amount)) + '，归在「' + tx.category + '」。' + status, 'detail', { txId: tx.id, ids })
      }
      case 'offers': {
        if (!has(offers, item)) return reply('这三项活动都能赚积分。先报名，再领取喜欢的券。', 'offers')
        const offer = offers[item]
        const claimed = s.claimed.includes(item)
        const how = claimed ? '你已领券，可在券包查看。' : s.joined.includes(item) ? '你已经报过名，点下方「领券」即可。' :
          '先报名得 50 积分，再点「继续领券」。'
        const rule = offer.rule.replace('可用', '') + ' 减 ' + offer.value + ' 元'
        return reply(rule + '，有效至 ' + until(s, offer) + '。' + how, 'offers', { item })
      }
      case 'coupons': return reply('已领取和已兑换的券都在这里，仅作展示。', 'coupons', { item })
      case 'points': return reply('报名一次得 50 积分，每份礼品限兑一次。', 'points')
      case 'utilities': {
        if (!has(utilities, item)) return reply('这是演示户号的本期费用。', 'utilities')
        const bill = utilities[item]
        const status = s.paid.includes(item) ? '已缴清，点「已缴清」可以查看回单。' : '待缴 ' + cash(bill.amount) + '。'
        return reply('本期' + bill.title + status, 'utilities', { item })
      }
      case 'notices': return reply('点开通知可以查看关联业务。', 'notices')
      case 'receipts': return reply('这里是最近的模拟回执。', 'receipts')
      case 'human': return reply('这里没有真人坐席。你可以模拟提交服务工单，或先查相关明细。', 'human')
      default: return reply('我是小岚，能帮你查账、转账、缴费、管卡和领券。所有业务均为模拟。', 'help')
    }
  }
  function show(result, label = labels[result.intent]) {
    interrupt()
    if (label) message({ user: true, text: label })
    answer(result)
  }
  async function ask(raw) {
    const text = raw.trim().slice(0, 100)
    if (!text || a.pending || a.dialog) return
    const refusal = bankBoundary(text)
    if (refusal) {
      a.context = {}
      return reply(refusal, 'privacy')
    }
    let result = parseIntent(text, a.context)
    if (result.intent !== 'private') message({ user: true, text })
    if (result.intent === 'unknown' && a.cloud) {
      const ctrl = new AbortController()
      a.pending = ctrl
      const timer = setTimeout(() => ctrl.abort(), timeout)
      try { result = await classify(resolveIntent, text, a.context, ctrl.signal) }
      finally { clearTimeout(timer) }
      if (a.pending !== ctrl) return
      a.pending = null
    }
    answer(result)
  }
  return a
}
