import {
  actions, cards, contacts, contactTail, utilities, offers, rewards, services, categories, periods, cycleNames, available,
  assets, minimum, unread, outstanding, until, timeLabel, shortDay, cardName, cash, yuan,
  problem, summary, searchRows, creditCycle, totals, moneyAction, isDebit, balanceAfter, capitalAmount, payable,
} from './ledger.js'
import { icon, merchant, mark, bay, coast, chip } from './art.js'

import { esc, button, go, ask, talk, arrow, hint, empty, head, lines } from './controls.js'
import { top, bottom, startPage, story, offerPage, safety, scanner, offerGallery, cardPreview } from './mobile.js'
import { assistant, contextPrompt } from './assistant.js'
import { symbol, accountScene } from './symbols.js'
export { esc } from './controls.js'

const kinds = { 餐饮: 'dining', 购物: 'shopping', 生活: 'pay', 转账: 'transfer', 工资: 'cards', 其他: 'bills', 交通: 'travel', 娱乐: 'film', 还款: 'credit' }
const navButton = (page, label, symbol = page, detail = '') => go(page, icon(symbol) + '<span>' + label + '</span><small>' + detail + '</small>' + arrow, 'lw-row')
const tile = (intent, label, glyph, page) => button(page ? 'go' : 'talk', symbol(glyph, 27) + '<span>' + label + '</span>', 'lw-tile', intent)
const group = content => '<div class="lw-group">' + content + '</div>'
const active = yes => 'aria-pressed="' + Boolean(yes) + '"'
const askBank = text => ask(text, '问小岚', 'lw-link')
const presets = ['上个月餐饮花了多少', '给林晓转 200 元', '最近有什么活动']
export function frame() {
  return `<div class="lw-bank" lang="zh-CN">
    ${coast}
    <div class="lw-layout">
      <section class="lw-intro" aria-label="对话式银行演示">
        <div class="lw-logotype">${mark}岚湾银行</div>
        <h2>对话式银行</h2>
        <p>把想办的事，直接告诉小岚。</p>
        <div class="lw-examples">${presets.map(t => button('ask', '<span>' + t + '</span>' + icon('arrow'), '', t)).join('')}</div>
        <small>${icon('shield', 16)} 全模拟体验 · 不涉及真实资金</small>
        <button type="button" class="lw-btn lw-expand" data-lw="expand" aria-pressed="false">
          <span>${icon('expand', 17)} 放大界面</span><span>${icon('collapse', 17)} 恢复机身</span>
        </button>
      </section>
      <section class="lw-device" aria-label="岚湾银行" data-model="iPhone 18 Pro Max">
        <div class="lw-screen">
          <div class="lw-app"></div>
          <div class="lw-handle" aria-hidden="true"></div>
        </div>
      </section>
    </div>
  </div>`
}

function rows(s, items, messageId = '', grouped = false) {
  return items.map((tx, i) => {
    const tag = tx.category === '转账' ? (tx.amount > 0 ? '转入' : '转出') : tx.category
    const date = timeLabel(s, tx)
    const divider = grouped && tx.date !== items[i - 1]?.date
      ? '<h4 class="lw-day' + (!i ? ' lw-dock-place' : '') + '">' + date.split(' ')[0] + '</h4>' : ''
    const info = grouped ? tx.time + ' · ' + tag + ' · 尾号 ' + cards[tx.card].number : date + ' · ' + tag
    return divider + button(messageId ? 'chatTx' : 'tx',
      `<i class="lw-badge lw-${kinds[tx.category]}">${icon(tx.title.includes('咖啡') ? 'coffee' : kinds[tx.category], 19)}</i>
        <span>${esc(tx.title)}<small>${info}</small></span>
        <b class="${tx.amount > 0 ? 'lw-green' : ''}">${tx.amount > 0 ? '+' : '−'}${yuan(Math.abs(tx.amount))}</b>`,
      'lw-row lw-tx', tx.id + '|' + messageId)
  }).join('')
}

const unpaidTotal = s => outstanding(s).reduce((total, key) => total + utilities[key].amount, 0)
function composition(data, showLabel = true) {
  const parts = Object.entries(data.breakdown).sort((a, b) => b[1] - a[1])
  if (!parts.length) return ''
  const [name, amount] = parts[0]
  const share = (amount / data.expenses * 100).toFixed(1)
  const bar = parts.map(([category, value], i) => '<i data-category="' + category + '" style="flex:' + value + '" class="lw-part-' + i + '"></i>').join('')
  return '<span class="lw-composition"><span class="lw-distribution" aria-hidden="true">' + bar + '</span>' +
    (showLabel ? '<small>支出最多 · ' + name + ' ' + cash(amount) + ' <b>占 ' + share + '%</b></small>' : '') + '</span>'
}

function home(a, ui) {
  const s = a.ledger
  const month = totals(searchRows(s, { period: 'month' }))
  const value = amount => ui.mask ? '••••••' : yuan(amount)
  const latest = ui.mask ? empty('首页金额已隐藏') : rows(s, s.rows.slice(0, 4))
  return startPage(a, ui, unpaidTotal(s)) + `
    <div class="lw-pad lw-home-extra">
      ${head('本月收支', go('bills', '查看账单' + arrow))}
      ${go('bills', '<span class="lw-month"><span>收入（元）<b>' + value(month.income) + '</b></span><span>支出（元）<b>' + value(month.expenses) + '</b></span></span>' +
        (ui.mask ? '' : composition(month)), 'lw-report')}
      ${head('最近交易', askBank('帮我分析本月收支'))}
      ${latest}
      ${head('生活精选', go('offers', '更多活动' + arrow))}
      ${offerGallery(s)}
      ${hint('岚湾银行为虚构品牌，账户、权益及交易均为模拟。')}
    </div>`
}

const panelButton = (ui, id, text, summary = '') => button('panel', '<span>' + text + '</span>' + summary + arrow,
  'lw-disclose', id, 'aria-expanded="' + (ui.panel === id) + '"')
function spendPanel(data, ui) {
  if (!data.expenses || ui.filter.category) return ''
  const groups = Object.entries(data.breakdown).sort((a, b) => b[1] - a[1])
  const list = groups.map(([name, value], i) => button('spend',
    '<i class="lw-part-' + i + '"></i><span>' + name + '</span><small>' + (value / data.expenses * 100).toFixed(1) +
    '%</small><b>' + cash(value) + '</b>' + arrow, 'lw-category', name)).join('')
  return composition(data, false) + panelButton(ui, 'spending', '支出构成', '<small>' + groups.length + ' 个分类</small>') +
    (ui.panel === 'spending' ? list : '')
}

const flowLabel = { in: '收入', out: '支出' }
function bills(s, ui) {
  const f = ui.filter
  const items = searchRows(s, f)
  const data = totals(items)
  const { income, expenses } = data
  const select = (key, label, options, all) => '<select aria-label="' + label + '" data-filter="' + key + '">' +
    Object.entries(all ? { '': all, ...options } : options).map(([value, name]) => '<option value="' + value + '"' + (value === f[key] ? ' selected' : '') + '>' + name + '</option>').join('') + '</select>'
  const categoriesList = Object.fromEntries(categories.map(c => [c, c]))
  return `<div class="lw-pad">
    <div class="lw-search-slot"><form class="lw-search" data-search>${icon('search', 18)}<input aria-label="搜索账单" maxlength="30" enterkeyhint="search" placeholder="商户、分类、卡尾号或金额" autocomplete="off" value="${esc(ui.searchDraft ?? f.keyword)}"><button type="submit">搜索</button></form></div>
    <div class="lw-filters">${select('period', '时间范围', periods)}${select('flow', '收支类型', flowLabel, '全部收支')}${select('category', '交易分类', categoriesList, '全部分类')}${select('card', '银行卡', Object.fromEntries(Object.keys(cards).map(k => [k, cards[k].number])), '全部卡')}</div>
    ${head((f.spending ? '消费 · ' : '') + (cycleNames[f.cycle] ? cycleNames[f.cycle] + ' · ' : '') + '共 ' + items.length + ' 笔' + (f.amount ? ' · ' + cash(f.amount) : ''), button('sort', f.sort ? '按时间' : '按金额', 'lw-link') + button('resetFilter', '清空筛选', 'lw-link'))}
    <div class="lw-report">
      ${f.spending ? '<div class="lw-scope">消费不含转账和信用卡还款</div>' : ''}
      <div class="lw-month"><span>收入（元）<b>${yuan(income)}</b></span><span>支出（元）<b>${yuan(expenses)}</b></span></div>
      <div class="lw-net">结余 ${income < expenses ? '−' : ''}${cash(Math.abs(income - expenses))}${button('analyse', '小岚分析' + arrow, 'lw-link')}</div>
      ${spendPanel(data, ui)}
    </div>
    ${items.length ? rows(s, items, '', !f.sort) : empty('没有符合条件的交易')}
  </div>`
}

function detail(s, id, compact = false) {
  const tx = s.rows.find(t => t.id === id)
  if (!tx) return empty('未找到这笔交易。')
  const transfer = tx.category === '转账'
  const via = transfer ? '行内转账' : tx.category === '还款' ? '手机银行还款' : tx.amount > 0 ? '银行入账' : tx.id.startsWith('LB') ? '生活缴费' : '快捷支付'
  const data = [['交易时间', tx.date + ' ' + tx.time], ['交易分类', tx.category], ['交易方式', via], ['交易账户', cardName(tx.card)]]
  if (transfer) data.push([tx.amount > 0 ? '付款账户' : '收款账户', '岚湾银行 · ' + contactTail[tx.title]])
  if (isDebit(tx.card)) data.push(['交易后余额', cash(balanceAfter(s, id))])
  else data.push(['账单状态', tx.date > s.statement ? '未出账' : shortDay(s.statement) + ' 已出账'])
  data.push(['流水号', id])
  const related = (s.receipts.some(r => r.id === id) ? button('record', '查看电子回单', 'lw-link', id) : '') +
    (transfer && tx.amount < 0 ? button('repeat', '再转一笔', 'lw-link', id) : '')
  const category = tx.title.includes('咖啡') ? 'coffee' : kinds[tx.category]
  return `<div class="lw-detail">
    ${compact ? '' : '<i class="lw-badge lw-' + category + '">' + icon(category, 25) + '</i>'}
    <h3>${esc(tx.title)}</h3><strong>${tx.amount < 0 ? '−' : '+'}${cash(Math.abs(tx.amount))}</strong><small>${icon('check', 16)}模拟交易成功</small></div>
    ${lines(data)}
    ${related ? '<div class="lw-pair lw-related">' + related + '</div>' : ''}
    ${compact ? '<div class="lw-chips">' + button('txCard', '查这张卡', 'lw-chip', id) + ask('这笔有问题', '有疑问') + '</div>' :
      button('follow', '让小岚解释这笔交易', 'lw-primary', id) + ask('这笔交易有异议，转人工', '申请人工核实', 'lw-wide lw-link')}`
}

function breakdown(items) {
  const { breakdown, expenses } = totals(items)
  if (!expenses) return hint('所选范围内没有支出。')
  return Object.entries(breakdown).sort((a, b) => b[1] - a[1]).map(([key, value]) =>
    '<div class="lw-bar"><span>' + key + '</span><meter value="' + value + '" max="' + expenses + '"></meter><b>' + cash(value) + '</b></div>').join('')
}

function accounts(s, only) {
  return Object.keys(cards).filter(key => !only || key === only).map(key =>
    button('card', `<span>${cards[key].title} · ${cards[key].number}<small>${s.frozen.includes(key) ? '已冻结' : key === 'credit' ? '可用额度' : '账户余额'}</small></span>
    <b>${cash(key === 'credit' ? available(s) : s.balances[key])}</b>${arrow}`, 'lw-row', key)
  ).join('')
}
function plastic(s, key) {
  const { title, number } = cards[key]
  const debit = isDebit(key)
  const state = s.frozen.includes(key) ? '已冻结' : '正常'
  return button('card', `${accountScene(key)}<span>${mark} ${title}<em>${state}</em></span>
    <small>${chip}<span>••••　••••　${number}</span></small>
    <span class="lw-card-value"><span>${debit ? '账户余额' : '可用额度'}${arrow}</span>
      <b>${cash(debit ? s.balances[key] : available(s))}</b></span>`, 'lw-plastic lw-' + key, key)
}

function limits(s, key) {
  return ['daily', 'save'].filter(k => key === k || !isDebit(key)).map(k =>
    head(cardName(k), talk('setLimit', '调整', k, 'lw-link')) +
    lines([['每日限额', cash(s.limits[k])], ['今日剩余', cash(s.limits[k] - s.used[k])]])).join('')
}

function manage(s, key, ui) {
  const frozen = s.frozen.includes(key)
  const debit = isDebit(key)
  const remaining = debit ? s.limits[key] - s.used[key] : 0
  const state = frozen ? '已冻结' : '正常使用'
  return `${head(cardName(key), '<small>' + state + '</small>')}
    ${debit ? '<div class="lw-feature"><small>账户余额（元）</small><strong>' + yuan(s.balances[key]) +
      '</strong><span>沈知夏 · 人民币活期</span></div>' +
      head('转账额度', talk('setLimit', '调整限额' + arrow, key, 'lw-link')) +
      '<meter class="lw-quota" aria-label="今日限额使用情况" max="' + s.limits[key] + '" value="' + s.used[key] + '"></meter>' +
      lines([['今日已转出', cash(s.used[key])], ['每日限额', cash(s.limits[key])], ['今日剩余限额', cash(remaining)]]) +
      (frozen ? hint('冻结期间暂停转出，仍可查询明细。') : talk('transfer', '从这张卡转账', key)) +
      button('cardBills', '这张卡的交易明细' + arrow, 'lw-wide lw-link', key) : credit(s, ui)}
    ${talk(frozen ? 'unfreeze' : 'freeze', icon('lock', 16) + (frozen ? '解冻卡片' : '冻结卡片'), key, 'lw-wide lw-link')}`
}

function credit(s, ui) {
  const billed = creditCycle(s, 'issued')
  const pending = creditCycle(s, 'pending')
  const full = totals(billed).expenses
  const period = (key, label, rowsInPeriod, amount) =>
    panelButton(ui, key, label + ' · ' + rowsInPeriod.length + ' 笔', '<b>' + cash(amount) + '</b>') +
    (ui.panel === key ? rows(s, rowsInPeriod) : '')
  return `<div class="lw-feature lw-credit-head">
    <div><small>云帆信用卡 · 8172</small>
      <span>本期剩余应还（元）</span><strong>${yuan(s.due)}</strong>
      <span>${s.due ? '最后还款日 ' + s.dueDate : '本期已还清'}</span></div>
    ${ui ? cardPreview('credit') : ''}
  </div>
    ${lines([['本期账单日', shortDay(s.statement)], ['本期已还', cash(full - s.due)], ['剩余最低还款', cash(minimum(s))]])}
    ${s.due ? talk('repay', '立即还款') : ''}
    ${ui ? '<div class="lw-head lw-dock-place"><h3>账单明细</h3></div><div class="lw-cycles">' + period('issued', '已出账', billed, full) + period('pending', '未出账', pending, s.pending) + '</div>' : lines([['未出账', cash(s.pending)]])}
    ${lines([['总额度', cash(cards.credit.total)], ['当前可用', cash(available(s))]])}
    ${button('cardBills', '信用卡交易明细' + arrow, 'lw-wide lw-link', 'credit')}`
}

function utilitySymbol(key) {
  if (key === 'phone') return symbol('phone', 22)
  if (key === 'power') return icon('pay', 21)
  const d = key === 'gas' ? 'M12 3c1 5-5 6-5 11l-2-2c-3 8 6 12 12 8 8-6-2-11-5-17ZM9 19q-1-3 4-6 0 3 2 4v2' :
    'M12 2C9 8 5 10 5 15a7 7 0 1 0 14 0c0-5-4-7-7-13Zm-4 13q0 3 3 4'
  return `<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
}
function utilityList(s, only) {
  return Object.entries(utilities).filter(([key]) => !only || key === only).map(([key, u]) => {
    const paid = s.receipts.find(r => r.intent === 'pay' && r.item === key)
    const action = paid ? button('record', '已缴清' + arrow, 'lw-link', paid.id, 'aria-label="已缴清，查看' + u.title + '回单"') : talk('pay', '缴费', key, 'lw-mini')
    return `<div class="lw-row lw-utility"><i class="lw-badge lw-${key}">${utilitySymbol(key)}</i><span>${u.title}<small>${u.account}</small></span><b>${cash(u.amount)}</b>${action}</div>`
  }).join('')
}
function offersList(s, only, illustrated = false) {
  return Object.entries(offers).filter(([key]) => !only || only === key).map(([key, value]) => {
    const joined = s.joined.includes(key)
    const action = s.claimed.includes(key) ? go('coupons', '已领取', 'lw-link') : talk(joined ? 'claim' : 'join', joined ? '领券' : '报名', key, 'lw-mini')
    if (illustrated) return `<section class="lw-benefit">
      ${story(s, key)}
      <div><span>${value.coupon} · ${joined ? '已报名' : '报名得 50 积分'}<small>${until(s, value)} 截止</small></span>${action}</div>
    </section>`
    return `<div class="lw-offer">
      ${merchant(key)}
      <div><b>${value.title}</b><small>${until(s, value)} 截止 · ¥${value.value} ${value.coupon}</small></div>
      ${action}
      <p>${value.rule} · ${joined ? '已报名' : '报名得 50 积分'}</p>
    </div>`
  }).join('')
}
function points(s) {
  return '<div class="lw-feature"><small>可用积分</small><strong>' + s.points.toLocaleString('zh-CN') + '</strong><span>报名奖励 +' + s.joined.length * 50 + ' · 已兑换 ' + s.redeemed.length + ' 份</span></div>' +
    Object.entries(rewards).map(([key, item]) =>
      '<div class="lw-row"><span>' + item.title + '<small>' + item.cost + ' 积分 · 抵 ¥' + item.value + '</small></span>' +
      (s.redeemed.includes(key) ? go('coupons', '已兑换') : talk('redeem', '兑换', key, 'lw-mini')) + '</div>').join('') + go('offers', '去活动赚积分' + arrow, 'lw-wide lw-link')
}
function coupons(s) {
  const all = [...s.claimed.map(k => offers[k]), ...s.redeemed.map(k => rewards[k])]
  return (all.length ? all.map(item => '<div class="lw-voucher"><strong>¥' + item.value + '</strong><span>' + (item.coupon || item.title) + '<small>' + item.rule + ' · 有效至 ' + until(s, item) + '</small></span></div>').join('') : empty('还没有优惠券，报名活动后就能领。')) +
    hint('模拟券仅供展示，不可用于真实消费。') + go('offers', '查看活动', 'lw-primary')
}
function notices(s, compact = false) {
  return (compact ? s.notices.slice(0, 3) : s.notices).map((n, i) =>
    button('notice', '<span>' + (n.read ? '' : '<i class="lw-dot"></i>') + esc(n.title) + '<small>' + esc(n.text) + '</small></span><small>' + esc(n.time) + '</small>' + arrow, 'lw-row', i)
  ).join('') + (compact ? go('notices', '所有通知', 'lw-wide lw-link') : '')
}
function records(s, compact = false) {
  return (s.receipts.length ? (compact ? s.receipts.slice(0, 3) : s.receipts).map(r => {
    const amount = r.amount ? cash(r.amount) : ''
    const subject = r.lines[0][1].split(' · ')[0]
    return button('record', '<span>' + actions[r.intent] + ' · ' + esc(subject) + '<small>' + r.id + ' · ' + esc(r.time) + '</small></span>' +
      (amount ? '<b>' + amount + '</b>' : '') + arrow, 'lw-row', r.id)
  }).join('') : empty('完成一笔业务后，回执会保存在这里。')) +
    (compact && s.receipts.length > 3 ? go('receipts', '全部回执', 'lw-wide lw-link') : '')
}

function paymentDetails(data, amount) {
  if (!amount) return lines(data)
  return '<div class="lw-paytotal"><strong>' + cash(amount) + '</strong><small>' + capitalAmount(amount) + '</small></div>' +
    lines(data.filter(([key]) => key !== '金额'))
}

function receipt(s, id, compact = false) {
  const r = s.receipts.find(item => item.id === id)
  if (!r) return empty('未找到回执')
  const { amount } = r
  if (compact && amount) {
    const action = r.intent === 'transfer' ? button('repeat', '再转一笔', 'lw-link', id) :
      r.intent === 'pay' ? go('utilities', '其他缴费') : go('credit', '信用卡')
    const title = r.intent === 'transfer' ? '转账成功' : r.intent === 'repay' ? '还款成功' : '缴费成功'
    return `<div class="lw-slip">
      <div class="lw-success">${icon('check', 18)}${title}<small>模拟回执</small></div>
      <strong>${cash(amount)}</strong>
      ${lines([r.lines[0], ...r.lines.filter(([key]) => key === '付款卡' || key === '付款卡余额')])}
      <small>${r.id} · ${r.time}</small>
      ${button('record', '查看电子回单' + arrow, 'lw-wide lw-secondary', id)}
      <div class="lw-pair">${button('tx', '看交易明细', 'lw-link', id)}${action}</div>
    </div>`
  }
  const after = r.intent === 'join' ? (s.claimed.includes(r.item) ? go('coupons', '去券包') : talk('claim', '继续领券', r.item, 'lw-link')) :
    moneyAction(r.intent) ? button('tx', '看交易明细', 'lw-link', id) :
    ['redeem', 'claim'].includes(r.intent) ? go('coupons', '去券包') : r.intent === 'ticket' ? '' : go('cards', '查看卡片')
  return `<div class="lw-receipt">
    <div class="lw-receipt-head">${mark} 岚湾银行 <small>模拟回执</small></div>
    <div class="lw-success">${icon('check', 20)}${r.intent === 'ticket' ? '工单已受理' : actions[r.intent] + '成功'}</div>
    ${paymentDetails([...r.lines, ['业务编号', r.id], ['办理时间', s.today + ' ' + r.time]], amount)}
    <small>${amount ? '模拟电子回单，不作为真实收付款凭证' : '仅限模拟体验'}</small>
  </div>
  <div class="lw-pair">${after}${go('receipts', '全部回执')}</div>
  ${r.intent === 'transfer' ? button('repeat', '再转一笔', 'lw-secondary', id) : ''}`
}

function chooser(d, field, label, values) {
  return `<fieldset><legend>${label}</legend><div class="lw-options" data-options="${field}">${values.map(([key, text]) =>
    button('choose', text, '', field + '|' + key, active(d[field] === key))).join('')}</div></fieldset>`
}

export function issueText(s, d) {
  const issue = problem(s, d)
  return issue.startsWith('请选择') || (issue.startsWith('请输入') && d.amount === undefined) ? '' : issue
}
const abandon = {
  transfer: '放弃转账', repay: '放弃还款', pay: '放弃缴费', setLimit: '放弃调整',
  freeze: '放弃冻结', unfreeze: '放弃解冻', claim: '放弃领券', join: '放弃报名',
  redeem: '放弃兑换', ticket: '放弃提交',
}

// The editable string is kept separately. Formatting must never round or
// silently repair an invalid value, and never change the amount being reviewed.
export function displayAmount(s, d, editing = false) {
  const value = d.amount === 'full' ? s.due : d.amount === 'minimum' ? minimum(s) : d.amount
  if (!Number.isSafeInteger(value)) return d.raw ?? ''
  return editing ? d.raw ?? String(value / 100) : yuan(value)
}

function draft(s, d, reviewing) {
  const { intent, card, item } = d
  const select = (label, values) => chooser(d, 'item', label, Object.entries(values).map(([k, v]) => [k, v.title || v]))
  const debit = moneyAction(intent) || intent === 'setLimit'
  const code = []
  if (intent === 'transfer') code.push(chooser(d, 'contact', '常用收款人 · 岚湾银行', contacts.map(name => [name, name + '<small>尾号 ' + contactTail[name] + '</small>'])))
  if (intent === 'pay') {
    code.push(chooser(d, 'item', '选择项目', outstanding(s).map(k => [k, utilities[k].title])))
    if (item) code.push(lines([['缴费户号', utilities[item].account], ['本期应缴', cash(utilities[item].amount)]]))
  }
  if (intent === 'repay') code.push(lines([['云帆信用卡 · 8172', '待还 ' + cash(s.due)]]))
  if (debit || ['freeze','unfreeze'].includes(intent)) {
    const keys = Object.keys(cards).filter(k => !debit || isDebit(k))
    code.push(chooser(d, 'card', debit && intent !== 'setLimit' ? '付款卡' : '选择卡片', keys.map(k => [k,
      cards[k].title.slice(0, 2) + ' ' + cards[k].number + (s.frozen.includes(k) ? ' · 冻结' : '')])))
    if (debit && isDebit(card)) {
      const funds = intent === 'setLimit' ? [['当前每日限额', s.limits[card]]] : [['余额', s.balances[card]]]
      if (intent === 'transfer') funds.push(['今日可转', s.frozen.includes(card) ? 0 : Math.min(s.balances[card], s.limits[card] - s.used[card])])
      code.push('<p class="lw-funds">' + funds.map(([label, value]) =>
        '<span>' + label + ' <b>' + cash(value) + '</b></span>').join('') + '</p>')
    }
  }
  if (intent === 'repay') code.push(chooser(d, 'amount', '还款方式', [
    ['full', '全额'], ...(minimum(s) ? [['minimum', '最低 ' + cash(minimum(s))]] : []),
  ]))
  const amountFields = []
  if (['transfer', 'repay', 'setLimit'].includes(intent)) {
    const label = intent === 'setLimit' ? '每日转账限额' : intent === 'repay' ? '还款金额' : '转账金额'
    const value = displayAmount(s, d)
    amountFields.push(`<label class="lw-amount">${label}（元）<span><b aria-hidden="true">¥</b><input inputmode="decimal" enterkeyhint="done" maxlength="10" data-amount aria-label="${label}" aria-invalid="${Boolean(issueText(s, d))}" value="${esc(value)}" placeholder="${intent === 'setLimit' ? '100 至 50,000' : '0.00'}" autocomplete="off"></span></label>`)
  }
  if (['transfer','repay'].includes(intent)) {
    const amount = payable(s, d)
    amountFields.push('<output class="lw-words">' + (amount && !problem(s, d) ? capitalAmount(amount) : '') + '</output>')
  }
  if (['join', 'claim'].includes(intent)) {
    code.push(select('选择活动', offers))
    if (item) {
      const value = offers[item]
      code.push(lines([['活动权益', '¥' + value.value + ' ' + value.coupon], ['使用条件', value.rule], ['截止日期', until(s, value)]]))
      if (intent === 'claim' && !s.joined.includes(item)) code.push(talk('join', '先去报名', item, 'lw-link'))
      if (s.joined.includes(item) && !s.claimed.includes(item) && intent === 'join') code.push(talk('claim', '去领券', item, 'lw-link'))
      if (s.claimed.includes(item)) code.push(go('coupons', '打开券包'))
    }
  }
  if (intent === 'redeem') {
    code.push(select('可用 ' + s.points + ' 积分', rewards))
    if (item) code.push(lines([['所需积分', rewards[item].cost], ['使用条件', rewards[item].rule]]))
  }
  if (intent === 'ticket') code.push(select('服务类型', services))
  return `<div class="lw-form">
    <h3>${actions[intent]}</h3>
    ${code.join('')}
    <div class="${amountFields.length ? 'lw-amount-actions' : 'lw-form-actions'}">
      ${amountFields.join('')}
      <p class="lw-error" role="status">${issueText(s, d)}</p>
      <div class="lw-pair">${reviewing ? '<span aria-hidden="true"></span>' : button('cancel', abandon[intent], 'lw-secondary')}${button('review', '核对信息', 'lw-primary', d.nonce, problem(s, d) ? 'disabled' : '')}</div>
    </div>
  </div>`
}

function chatBody(a, m) {
  const s = a.ledger
  switch (m.kind) {
    case 'balance': return (!m.card ? '<div class="lw-feature"><small>储蓄总额（元）</small><strong>' + yuan(assets(s)) + '</strong></div>' : '') + accounts(s, m.card)
    case 'cards': return accounts(s, m.card)
    case 'credit': return credit(s)
    case 'limits': return limits(s, m.card)
    case 'compare': return lines([['本月至今', cash(m.current)], ['上月整月', cash(m.previous)]]) +
      '<div class="lw-pair">' + button('compareBills', '看本月', 'lw-link', m.id + '|month') + button('compareBills', '看上月', 'lw-link', m.id + '|lastMonth') + '</div>'
    case 'bills':
    case 'stats': {
      if (!m.ids.length) return ask('全部账单', '取消筛选')
      const items = m.ids.map(id => s.rows.find(r => r.id === id)).filter(Boolean)
      return (m.kind === 'stats' ? breakdown(items) : '') + rows(s, items.slice(0, 3), m.id) +
        '<div class="lw-pair">' + button('all', '全部 ' + items.length + ' 笔', 'lw-link', m.id) + button('largest', '最大的一笔', 'lw-link', m.id) + '</div>'
    }
    case 'detail': return detail(s, m.txId, true)
    case 'offers': return offersList(s, m.item)
    case 'points': return points(s)
    case 'coupons': return coupons(s)
    case 'utilities': return utilityList(s, m.item)
    case 'notices': return notices(s, true)
    case 'records':
    case 'receipts': return records(s, true)
    case 'human': return talk('ticket', '模拟转人工') + go('bills', '先查账单', 'lw-wide lw-link')
    case 'help': return prompts()
    case 'info': return go('more', '查看全部服务' + arrow)
    case 'draft':
      if (a.context.suspended?.nonce === m.nonce) return '<small>' + m.title + '信息已暂存，可以稍后继续。</small>'
      return a.context.draft?.nonce === m.nonce && m === a.messages.filter(v => v.kind === 'draft').at(-1) ?
      draft(s, a.context.draft, a.dialog?.kind === 'review') : '<small>' + m.title + ' · 此表单已关闭</small>'
    case 'receipt': return receipt(s, m.receiptId, true)
    default: return ''
  }
}

const ideas = [
  [['account','我还有多少余额'], ['bills','这个月钱花在哪了'], ['credit','信用卡还欠多少'],
    ['pay','帮我交电费'], ['gift','看看最近的活动'], ['human','转人工服务']],
  [['safe','我的卡片状态'], ['limits','今天还能转多少钱'], ['records','看最近的回执'],
    ['points','我的积分能换什么'], ['ticket','我的券包'], ['transfer','转账有手续费吗']],
]
function prompts(alternate = false) {
  return '<div class="lw-prompts">' + ideas[Number(alternate)]
    .map(([name, text]) => button('ask', symbol(name, 20) + '<span>' + text + '</span>' + arrow, '', text)).join('') + '</div>'
}
function chat(a, ui) {
  if (!a.messages.length) {
    const s = a.ledger
    const next = s.due ? talk('credit', icon('credit') + '<span>云帆信用卡 · 8172<small>' + s.dueDate + ' 为最后还款日</small></span>' + arrow, '', 'lw-row') :
      outstanding(s).length ? talk('utilities', icon('pay') + '<span>生活缴费<small>还有 ' + outstanding(s).length + ' 项待缴</small></span>' + arrow, '', 'lw-row') :
        talk('receipts', icon('check') + '<span>本期账单已结清<small>查看办理记录</small></span>' + arrow, '', 'lw-row')
    return `<div class="lw-welcome">
      <div class="lw-greeting"><div><h3>知夏，你好</h3>
      <p>我是小岚，想查账还是办业务？</p></div><i class="lw-bird" aria-hidden="true"></i></div>
      ${contextPrompt(ui.topic)}
      <div class="lw-remind">${next}</div>
      ${head('你可以这样问', button('panel', icon('reset',15) + '换一批', 'lw-link', 'ideas'))}
      ${prompts(ui.panel === 'ideas')}</div>`
  }
  return `<div class="lw-feed" role="log" aria-label="对话记录">${a.messages.map(m => {
    if (m.user) return '<div class="lw-user"><span>' + esc(m.text) + '</span></div>'
    if (m.confirmed) return '<div class="lw-confirmed">' + icon('shield', 15) + esc(m.title) + '信息已确认</div>'
    const body = chatBody(a, m)
    return '<div class="lw-answer"><i class="lw-orb lw-bird" aria-hidden="true"></i><div><p>' + esc(m.text) + '</p>' + (body ? '<div class="lw-answerbody">' + body + '</div>' : '') + '</div></div>'
  }).join('')}${a.pending ? '<p class="lw-hint" role="status">小岚正在理解你的问题…</p>' : ''}${contextPrompt(ui.topic)}</div>`
}

function cloudNotice(a) {
  return a.usesClassifier ? button('cloud', a.cloud ? '疑难问句发至云端 AI' : '仅本机处理', 'lw-cloud', '', 'aria-label="云端 AI 辅助识别疑难问句" aria-pressed="' + a.cloud + '"') : '模拟服务'
}

function composer(a, ui) {
  const last = a.messages.at(-1)
  const receiptIntent = last?.kind === 'receipt' && a.ledger.receipts.find(r => r.id === last.receiptId)?.intent
  const followUp = { transfer: '今日转账限额', pay: '还有哪些待缴费用', repay: '信用卡还欠多少',
    join: '我的积分', claim: '我的券包', redeem: '我的券包', freeze: '我的卡', unfreeze: '我的卡', setLimit: '今日转账限额' }
  const item = last?.kind === 'offers' && last.item
  const offerActions = item && (a.ledger.claimed.includes(item) ? ['我的券包'] :
    [a.ledger.joined.includes(item) ? '帮我领券' : '帮我报名', '什么时候截止'])
  const unpaid = outstanding(a.ledger).slice(0, 2).map(key => '交' + utilities[key].title)
  const suggestions = a.context.suspended ? ['继续' + actions[a.context.suspended.intent], '查余额', '转人工'] :
    a.context.draft ? ['查余额', ...(a.context.draft.intent === 'transfer' ? ['转账手续费', '今日转账限额'] : []), '转人工'] :
    offerActions ? [...offerActions, '看其他活动', '转人工'] :
    last?.kind === 'utilities' ? [...(unpaid.length ? unpaid : ['查看回执']), '查余额', '转人工'] :
    last?.kind === 'credit' ? [a.ledger.due ? '还信用卡' : '未出账明细', '信用卡消费明细', '查余额', '转人工'] :
    last?.kind === 'balance' ? ['转账', '本月收支', '转账限额', '转人工'] :
    receiptIntent ? [...(followUp[receiptIntent] ? [followUp[receiptIntent]] : []), '查余额', '查看回执', '转人工'] :
    last?.kind === 'detail' ? ['查这张卡余额', '这笔有疑问', '查账单', '转人工'] :
    a.context.ids?.length ? ['第一笔详情', '上个月呢', '对比上月', '查余额', '转人工'] : ['查余额', '查账单', '转账', '缴费', '看活动', '我的积分', '转人工']
  const stop = a.context.suspended ? button('cancel', abandon[a.context.suspended.intent], 'lw-chip') : ''
  return `<div class="lw-compose">
    <div class="lw-chips">${suggestions.map(t => ask(t)).join('')}${stop}</div>
    <form data-chat><input type="text" aria-label="对小岚说" enterkeyhint="send" maxlength="100" autocomplete="off" value="${esc(ui.text)}" placeholder="${a.context.draft ? '可以补充或修改信息' : '问小岚，或直接说要办的事'}"><button type="submit" aria-label="发送" ${a.pending ? 'disabled' : ''}>${icon('send', 21)}</button></form>
    <small>${cloudNotice(a)}<span>请勿输入个人信息</span></small>
  </div>`
}
// Label, icon, destination, local synonyms and optional form action.
const shortcuts = [
  ['转账', 'transfer', 'transfer', '汇款 收款人 林晓 陈宇 周宁', true],
  ['生活缴费', 'pay', 'utilities', '电费 水费 燃气费 天然气 煤气费 话费 充值'],
  ['还款', 'repay', 'repay', '信用卡还款 最低还款', true],
  ['账单', 'bills', 'bills', '交易明细 消费 收入 支出 流水 查账 收支分析'],
  ['账户', 'account', 'cards', '银行卡 储蓄卡 信用卡 我的账户 余额 存款 6218 9036 8172 海湾 远帆 云帆'],
  ['限额', 'limits', 'setLimit', '转账限额 调整额度', true],
  ['冻结', 'lock', 'freeze', '锁卡 冻结卡片', true],
  ['解冻', 'unlock', 'unfreeze', '解锁 解冻卡片', true],
]
const otherServices = [
  ['信用卡', 'credit', 'credit', '账单 还款日 额度 8172 云帆 已出账 未出账'],
  ['活动中心', 'offers', 'offers', '报名 领券 咖啡 出行 周末 寻味'],
  ['我的券包', 'coupons', 'coupons', '优惠券 卡券'],
  ['积分兑换', 'points', 'points', '奖励 电影 山茶'],
  ['业务回执', 'bills', 'receipts', '电子回单 转账记录 还款记录 缴费记录 工单'],
  ['消息中心', 'bell', 'notices', '提醒 通知'],
  ['小岚 AI 客服', 'chat', 'chat', '咨询 智能助手'],
  ['人工服务', 'human', 'human', '转人工 客服 工单', true],
  ['安全中心', 'shield', 'safety', '冻结 解冻 限额 银行卡'],
  ['扫一扫', 'search', 'scan', '收款码 电费单 优惠码 扫码'],
]

function directory(a, query, searchDraft) {
  const s = a.ledger
  const match = ([label, , , terms]) => !query || (label + ' ' + terms).toLowerCase().includes(query.toLowerCase())
  const money = shortcuts.filter(match)
  const extras = otherServices.filter(match)
  const matches = query ? searchRows(s, { keyword: query }) : []
  const promos = !query ? [] : Object.entries(offers).filter(([, item]) =>
    [item.title, item.coupon, item.rule].some(v => v.includes(query)))
  const benefits = !promos.length ? '' : head('相关权益') + promos.map(([key, item]) =>
    button('offer', merchant(key) + '<span>' + item.title + '<small>' + item.rule + '</small></span>' + arrow, 'lw-row', key)).join('')
  const search = `<div class="lw-search-slot"><form class="lw-search" data-lookup>${icon('search', 18)}<input type="search" aria-label="搜索服务和账单" placeholder="服务、商户、卡尾号" maxlength="30" enterkeyhint="search" value="${esc(searchDraft ?? query)}" autocomplete="off"><button type="submit">搜索</button></form></div>`
  const hot = '<div class="lw-topics"><span>常用搜索</span>' + ['还款', '限额', '咖啡'].map(k => button('lookup', k, 'lw-link', k)).join('') + '</div>'
  const askMore = query ? button('ask', symbol('spark', 19) + '<span>问小岚「' + esc(query) + '」</span>' + arrow,
    'lw-search-ask', query) + (a.usesClassifier
      ? '<div class="lw-search-consent">' + cloudNotice(a) + '<span>请勿输入个人信息</span></div>' : '') : ''
  return search + (query ? askMore : hot) + (query ? head('服务 · ' + (money.length + extras.length) + ' 项', button('lookup', '清空', 'lw-link')) : head('日常金融')) +
    (money.length ? '<div class="lw-tiles">' + money.map(([label, symbol, key, , action]) => tile(key, label, symbol, !action)).join('') + '</div>' : '') +
    (query ? '' : '<div class="lw-head lw-dock-place"><h3>账户与服务</h3></div>') + extras.map(([label, symbol, key, , action]) =>
      action ? talk(key, icon(symbol) + '<span>' + label + '</span>' + arrow, '', 'lw-row') : navButton(key, label, symbol)).join('') +
    benefits +
    (matches.length ? head('相关交易', button('matches', '全部 ' + matches.length + ' 笔' + arrow, 'lw-link')) + rows(s, matches.slice(0, 3)) : '') +
    (!matches.length && !extras.length && !money.length && !promos.length ? empty('没找到匹配的服务或交易。可以换个关键词，或点上方「问小岚」。') : '')
}

function extraPage(a, ui) {
  const s = a.ledger
  switch (ui.page) {
    case 'cards': return '<div class="lw-portfolio-total"><div><small>储蓄总额（元）</small><strong>' + yuan(assets(s)) + '</strong></div>' +
      go('safety', symbol('safe', 17) + '安全中心', 'lw-link') + '</div>' + Object.keys(cards).map(key => plastic(s, key)).join('')
    case 'card': return manage(s, ui.key, ui)
    case 'detail': return detail(s, ui.key)
    case 'credit': return credit(s, ui) + navButton('cards', '卡片管理', 'cards')
    case 'points': return points(s)
    case 'coupons': return coupons(s)
    case 'offers': return `<div class="lw-pair">${go('points', icon('points') + s.points + ' 积分', 'lw-secondary')}${go('coupons', icon('coupons') + '我的券包', 'lw-secondary')}</div>
      <div class="lw-head lw-dock-place"><h3>本期活动</h3></div>${offersList(s, '', true)}
      ${hint('各活动限报名一次，报名后可领券。所有权益均为模拟。')}`
    case 'utilities': return '<div class="lw-feature"><small>本期待缴（元）</small><strong>' +
      yuan(unpaidTotal(s)) + '</strong><span>' +
      (outstanding(s).length ? outstanding(s).length + ' 项待缴' : '本期已全部缴清') + '</span></div>' +
      '<div class="lw-head lw-dock-place"><h3>常用缴费</h3></div>' + utilityList(s) + hint('仅限已绑定的模拟户号，请勿输入真实信息。')
    case 'notices': return head('未读 ' + unread(s) + ' 条', button('read', '全部已读', 'lw-link', '', unread(s) ? '' : 'disabled')) + notices(s)
    case 'receipts': return records(s)
    case 'receipt': return receipt(s, ui.key)
    case 'me': return `<div class="lw-profile">${bay}<div><h3>沈知夏</h3><small>岚湾银行 · 模拟账户</small></div></div>
      <div class="lw-profile-actions">
        ${go('points', '<b>' + s.points.toLocaleString('zh-CN') + '</b>我的积分')}
        ${go('coupons', '<b>' + (s.claimed.length + s.redeemed.length) + '</b>我的券包')}
        ${go('notices', '<b>' + unread(s) + '</b>未读消息')}
      </div>
      ${group(navButton('cards', '我的账户', 'cards', '3 张卡') + navButton('safety', '安全中心', 'shield') + navButton('receipts', '业务回执', 'bills', s.receipts.length + ' 份'))}
      ${group(navButton('more', '全部服务', 'more') + go('chat', symbol('spark', 20) + '<span>小岚 AI 客服</span>' + arrow, 'lw-row') + talk('human', icon('human') + '<span>人工服务</span>' + arrow, '', 'lw-row'))}
      ${button('reset', icon('reset', 16) + '重置演示', 'lw-wide lw-link')}
      ${hint('全模拟体验，不涉及真实资金。业务记录仅在当前标签页内保留，当日有效。')}`
    case 'safety': return safety(s)
    case 'scan': return scanner(s, ui)
    case 'more': return directory(a, ui.query, ui.searchDraft)
    default: return ''
  }
}

function modal(a) {
  const { kind, draft } = a.dialog
  const review = kind === 'review'
  const reset = kind === 'reset'
  return `<div class="lw-cover"><section class="lw-modal" role="dialog" aria-modal="true" aria-label="操作确认">
    <div class="lw-modal-content" tabindex="0">
    <h3>${review ? '确认' + actions[draft.intent] : reset ? '重置演示？' : '开始新对话？'}</h3>
    ${review ? paymentDetails(summary(a.ledger, draft), moneyAction(draft.intent) ? payable(a.ledger, draft) : 0) + hint('仅模拟办理，不会扣取真实资金。') :
      hint(reset ? '将恢复初始余额、账单、权益和通知，并清除对话及回执。' : '将清空聊天记录和未提交的表单，已完成的业务保留。')}
    </div>
    <div class="lw-modal-actions">
    <div class="lw-pair">${button('dismiss', review ? '返回修改' : '取消', 'lw-secondary')}
    ${button('confirm', review ? '确认办理' : reset ? '确认重置' : '开始新对话', 'lw-primary', draft?.nonce)}</div>
    ${review ? button('cancel', abandon[draft.intent], 'lw-wide lw-link') : ''}
    </div>
  </section></div>`
}
export function renderApp(a, ui) {
  const s = a.ledger
  const content = ui.page === 'home' ? home(a, ui) : ui.page === 'bills' ? bills(s, ui) :
    ui.page === 'chat' ? chat(a, ui) : ui.page === 'offer' ? offerPage(s, ui.key) : '<div class="lw-pad">' + extraPage(a, ui) + '</div>'
  return `<div class="lw-scene" ${a.dialog ? 'inert aria-hidden="true"' : ''}>
    ${top(ui, s)}
    <div class="lw-region">
      <div class="lw-scroll" tabindex="-1">${content}</div>
      ${ui.page === 'chat' ? '' : assistant(a, ui)}
    </div>
    ${ui.page === 'chat' ? composer(a, ui) : bottom(ui.page)}
  </div>${a.dialog ? modal(a) : ''}`
}
