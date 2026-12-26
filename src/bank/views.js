import {
  actions, cards, contacts, contactTail, utilities, offers, rewards, services, categories, periods, available,
  assets, minimum, unread, outstanding, until, timeLabel, shortDay, cardName, cash, yuan,
  problem, summary, searchRows, creditCycle, totals, moneyAction, isDebit, balanceAfter, capitalAmount, payable,
} from './ledger.js'
import { icon, shortcut, merchant, mark, gull, bay, coast, chip, cardSails } from './art.js'

export const esc = text => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const button = (action, body, style = '', value = '', extra = '') =>
  `<button type="button" class="lw-btn ${style}" data-lw="${action}" data-v="${esc(value)}" ${extra}>${body}</button>`
const go = (page, label, style = 'lw-link') => button('go', label, style, page)
const ask = (text, label = text, style = 'lw-chip') => button('ask', esc(label), style, text)
const talk = (intent, label, value = '', style = 'lw-primary') => button('talk', label, style, intent + '|' + value)
const arrow = icon('next', 16)
const hint = text => '<p class="lw-hint">' + text + '</p>'
const empty = text => '<div class="lw-empty">' + text + '</div>'
const head = (title, action = '') => '<div class="lw-head"><h3>' + title + '</h3>' + action + '</div>'
const lines = data => '<dl class="lw-lines">' + data.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>'
const title = { home: '首页', bills: '账单', chat: 'AI 客服', offers: '活动', me: '我的', cards: '我的账户', card: '卡片管理', detail: '交易详情', credit: '信用卡', utilities: '生活缴费', points: '我的积分', coupons: '我的券包', notices: '消息中心', receipts: '业务回执', receipt: '回执详情', more: '全部服务' }
const tabs = ['home', 'bills', 'chat', 'offers', 'me']
const kinds = { 餐饮: 'dining', 购物: 'shopping', 生活: 'pay', 转账: 'transfer', 工资: 'cards', 其他: 'bills', 交通: 'travel', 娱乐: 'film', 还款: 'credit' }
const navButton = (page, label, symbol = page, detail = '') => go(page, icon(symbol) + '<span>' + label + '</span><small>' + detail + '</small>' + arrow, 'lw-row')
const tile = (intent, label, symbol, page) => button(page ? 'go' : 'talk', shortcut(symbol) + '<span>' + label + '</span>', 'lw-tile', intent)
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

function top(ui, s) {
  const { page } = ui
  const bell = go('notices', icon('bell', 22) + (unread(s) ? '<i aria-hidden="true">' + Math.min(99, unread(s)) + '</i>' : '') + '<span class="lw-sr">消息中心，' + unread(s) + ' 条未读</span>', 'lw-round lw-bell')
  const home = page === 'home'
  return `<div class="lw-top">
    ${home ? '<strong class="lw-logotype">' + mark + '岚湾银行</strong>' : button('back', icon('back', 22), 'lw-round', '', 'aria-label="返回上一页"')}
    ${home ? '' : '<strong>' + (page === 'chat' ? '<i class="lw-dot"></i>小岚 · AI 客服' : title[page]) + '<sup>模拟</sup></strong>'}
    ${home ? '<span class="lw-demo">全模拟</span>' + button('openSearch', icon('search', 21) + '<span class="lw-sr">搜索服务和账单</span>', 'lw-round') + bell :
      page === 'chat' ? button('clear', icon('reset'), 'lw-round', '', 'aria-label="新对话"') :
      go('chat', gull + '<span class="lw-sr">AI 客服</span>', 'lw-round lw-orb')}
  </div>`
}

function bottom(page) {
  return '<nav class="lw-tabs" aria-label="手机银行">' + tabs.map(tab =>
    button('go', (tab === 'chat' ? '<i class="lw-orb">' + gull + '</i>' : icon(tab, 22)) + title[tab], '', tab, page === tab ? 'aria-current="page"' : '')
  ).join('') + '</nav>'
}

function rows(s, items, messageId = '', grouped = false) {
  return items.map((tx, i) => {
    const tag = tx.category === '转账' ? (tx.amount > 0 ? '转入' : '转出') : tx.category
    const date = timeLabel(s, tx)
    const divider = grouped && tx.date !== items[i - 1]?.date
      ? '<h4 class="lw-day">' + date.split(' ')[0] + '</h4>' : ''
    const info = grouped ? tx.time + ' · ' + tag + ' · 尾号 ' + cards[tx.card].number : date + ' · ' + tag
    return divider + button(messageId ? 'chatTx' : 'tx',
      `<i class="lw-badge lw-${kinds[tx.category]}">${icon(tx.title.includes('咖啡') ? 'coffee' : kinds[tx.category], 19)}</i>
        <span>${esc(tx.title)}<small>${info}</small></span>
        <b class="${tx.amount > 0 ? 'lw-green' : ''}">${tx.amount > 0 ? '+' : '−'}${yuan(Math.abs(tx.amount))}</b>`,
      'lw-row lw-tx', tx.id + '|' + messageId)
  }).join('')
}

const unpaidTotal = s => outstanding(s).reduce((total, key) => total + utilities[key].amount, 0)
function dueStrip(s, mask) {
  const unpaid = outstanding(s)
  const due = unpaidTotal(s)
  const amount = value => mask ? '••••••' : cash(value)
  const task = (page, label, detail) => go(page, '<span>' + label + arrow + '</span><b>' + detail + '</b>', 'lw-task')
  return '<div class="lw-tasks">' +
    task('credit', s.due ? s.dueDate + ' 还款日' : '信用卡', s.due ? amount(s.due) : '本期已还清') +
    task('utilities', unpaid.length ? unpaid.length + ' 项待缴费' : '生活缴费', due ? amount(due) : '本期已缴清') + '</div>'
}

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
  const pending = a.context.draft || a.context.suspended
  const caption = pending ? '继续办理' + actions[pending.intent] : '查账、转账、缴费，直接说'
  const entry = '<i>' + gull + '</i><span><strong>问小岚 <em>AI 客服</em></strong><small>' + caption + '</small></span>' + icon('arrow', 23)
  return `<div class="lw-hero">
    ${bay}
    <div class="lw-assets"><div>储蓄总额（元）${button('mask', icon(ui.mask ? 'hide' : 'eye', 18), 'lw-eye', '', 'aria-label="' + (ui.mask ? '显示' : '隐藏') + '首页金额"')}</div>
    ${go('cards', value(assets(s)) + arrow, 'lw-sum')}
    ${go('cards', icon('cards', 16) + '我的账户 · 3 张卡', 'lw-caption')}</div>
  </div>
  <div class="lw-pad lw-homebody">
    ${pending ? talk(pending.intent, entry, '', 'lw-call') : go('chat', entry, 'lw-call')}
    <div class="lw-tiles">${tile('transfer', '转账', 'transfer')}${tile('utilities', '生活缴费', 'pay', true)}${tile('credit', '信用卡', 'credit', true)}${tile('more', '全部服务', 'more', true)}</div>
    ${dueStrip(s, ui.mask)}
    ${head('本月收支', go('bills', '查看账单' + arrow))}
    ${go('bills', '<span class="lw-month"><span>收入（元）<b>' + value(month.income) + '</b></span><span>支出（元）<b>' + value(month.expenses) + '</b></span></span>' +
      (ui.mask ? '' : composition(month)), 'lw-report')}
    ${head('最近交易', askBank('帮我分析本月收支'))}
    ${ui.mask ? empty('首页金额已隐藏') : rows(s, s.rows.slice(0, 4))}
    ${head('本周推荐', go('offers', '更多活动' + arrow))}
    ${offersList(s, 'coffee', true)}
    ${hint('所有账户与交易均为虚构，仅用于功能体验。')}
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
    <form class="lw-search" data-search>${icon('search', 18)}<input aria-label="搜索账单" maxlength="30" enterkeyhint="search" placeholder="商户、分类、卡尾号或金额" autocomplete="off" value="${esc(f.keyword)}"><button type="submit">搜索</button></form>
    <div class="lw-filters">${select('period', '时间范围', periods)}${select('flow', '收支类型', flowLabel, '全部收支')}${select('category', '交易分类', categoriesList, '全部分类')}${select('card', '银行卡', Object.fromEntries(Object.keys(cards).map(k => [k, cards[k].number])), '全部卡')}</div>
    ${head('共 ' + items.length + ' 笔' + (f.amount ? ' · ' + cash(f.amount) : ''), button('sort', f.sort ? '按时间' : '按金额', 'lw-link') + button('resetFilter', '清空筛选', 'lw-link'))}
    <div class="lw-report">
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
  return `<div class="lw-detail"><h3>${esc(tx.title)}</h3><strong>${tx.amount < 0 ? '−' : '+'}${cash(Math.abs(tx.amount))}</strong><small>${icon('check', 16)}模拟交易成功</small></div>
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
  return button('card', `${cardSails}<span>${mark} ${title}<em>${s.frozen.includes(key) ? '已冻结' : '正常'}</em></span>
    <small>${chip} <span>••••　••••　${number}</span></small>
    <span><b>${cash(isDebit(key) ? s.balances[key] : available(s))}</b>${isDebit(key) ? '余额' : '可用额度'} ${arrow}</span>`, 'lw-plastic lw-' + key, key)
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
  return `<div class="lw-feature">
    <small>云帆信用卡 · 8172</small>
    <span>本期剩余应还（元）</span><strong>${yuan(s.due)}</strong>
    <span>${s.due ? '最后还款日 ' + s.dueDate : '本期已还清'}</span></div>
    ${lines([['本期账单日', shortDay(s.statement)], ['本期已还', cash(full - s.due)], ['剩余最低还款', cash(minimum(s))]])}
    ${s.due ? talk('repay', '立即还款') : ''}
    ${ui ? '<div class="lw-cycles">' + period('issued', '已出账', billed, full) + period('pending', '未出账', pending, s.pending) + '</div>' : lines([['未出账', cash(s.pending)]])}
    ${lines([['总额度', cash(cards.credit.total)], ['当前可用', cash(available(s))]])}
    ${button('cardBills', '信用卡交易明细' + arrow, 'lw-wide lw-link', 'credit')}`
}

function utilityList(s, only) {
  return Object.entries(utilities).filter(([key]) => !only || key === only).map(([key, u]) => {
    const paid = s.receipts.find(r => r.intent === 'pay' && r.item === key)
    const action = paid ? button('record', '已缴清' + arrow, 'lw-link', paid.id, 'aria-label="已缴清，查看' + u.title + '回单"') : talk('pay', '缴费', key, 'lw-mini')
    return `<div class="lw-row"><span>${u.title}<small>${u.account}</small></span><b>${cash(u.amount)}</b>${action}</div>`
  }).join('')
}
function offersList(s, only, illustrated = false) {
  return Object.entries(offers).filter(([key]) => !only || only === key).map(([key, value]) => {
    const joined = s.joined.includes(key)
    return `<div class="lw-offer">
      ${illustrated ? merchant(key) : '<i class="lw-badge lw-' + key + '">' + icon(key) + '</i>'}
      <div><b>${value.title}</b><small>${until(s, value)} 截止 · ¥${value.value} ${value.coupon}</small></div>
      ${s.claimed.includes(key) ? go('coupons', '已领取', 'lw-link') : talk(joined ? 'claim' : 'join', joined ? '领券' : '报名', key, 'lw-mini')}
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
  if (['transfer', 'repay', 'setLimit'].includes(intent)) {
    const label = intent === 'setLimit' ? '每日转账限额' : intent === 'repay' ? '还款金额' : '转账金额'
    const amount = d.amount === 'full' ? s.due : d.amount === 'minimum' ? minimum(s) : d.amount
    const value = d.raw ?? (typeof amount === 'number' ? String(amount / 100) : '')
    code.push(`<label class="lw-amount">${label}（元）<span><b aria-hidden="true">¥</b><input inputmode="decimal" maxlength="10" data-amount aria-label="${label}" value="${esc(value)}" placeholder="${intent === 'setLimit' ? '100 至 50,000' : '0.00'}" autocomplete="off"></span></label>`)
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
    <p class="lw-error" role="status">${issueText(s, d)}</p>
    <div class="lw-pair">${reviewing ? '<span aria-hidden="true"></span>' : button('cancel', abandon[intent], 'lw-secondary')}${button('review', '核对信息', 'lw-primary', d.nonce, problem(s, d) ? 'disabled' : '')}</div>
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
    case 'draft': return a.context.draft?.nonce === m.nonce && m === a.messages.filter(v => v.kind === 'draft').at(-1) ?
      draft(s, a.context.draft, a.dialog?.kind === 'review') : '<small>' + m.title + ' · 此表单已关闭</small>'
    case 'receipt': return receipt(s, m.receiptId, true)
    default: return ''
  }
}

function prompts() {
  return '<div class="lw-prompts">' + ['我还有多少余额', '这个月钱花在哪了', '信用卡还欠多少', '帮我交电费', '看看最近的活动', '转人工服务']
    .map(text => button('ask', text + arrow, '', text)).join('') + '</div>'
}
function chat(a) {
  if (!a.messages.length) {
    const s = a.ledger
    const next = s.due ? talk('credit', icon('credit') + '<span>云帆信用卡 · 8172<small>' + s.dueDate + ' 为最后还款日</small></span>' + arrow, '', 'lw-row') :
      outstanding(s).length ? talk('utilities', icon('pay') + '<span>生活缴费<small>还有 ' + outstanding(s).length + ' 项待缴</small></span>' + arrow, '', 'lw-row') :
        talk('receipts', icon('check') + '<span>本期账单已结清<small>查看办理记录</small></span>' + arrow, '', 'lw-row')
    return `<div class="lw-welcome">
      <i class="lw-orb">${gull}</i>
      <h3>知夏，你好</h3>
      <p>我是小岚。想查哪笔账，或办什么业务？</p>
      <div class="lw-remind">${next}</div>
      ${head('你可以这样问')}${prompts()}</div>`
  }
  return `<div class="lw-feed" role="log" aria-label="对话记录">${a.messages.map(m => {
    if (m.user) return '<div class="lw-user"><span>' + esc(m.text) + '</span></div>'
    const body = chatBody(a, m)
    return '<div class="lw-answer"><i class="lw-orb">' + gull + '</i><div><p>' + esc(m.text) + '</p>' + (body ? '<div class="lw-answerbody">' + body + '</div>' : '') + '</div></div>'
  }).join('')}${a.pending ? '<p class="lw-hint" role="status">小岚正在理解你的问题…</p>' : ''}</div>`
}

function composer(a, ui) {
  const last = a.messages.at(-1)
  const receiptIntent = last?.kind === 'receipt' && a.ledger.receipts.find(r => r.id === last.receiptId)?.intent
  const followUp = { transfer: '今日转账限额', pay: '还有哪些待缴费用', repay: '信用卡还欠多少',
    join: '我的积分', claim: '我的券包', redeem: '我的券包', freeze: '我的卡', unfreeze: '我的卡', setLimit: '今日转账限额' }
  const suggestions = a.context.suspended ? ['继续' + actions[a.context.suspended.intent], '查余额', '转人工'] :
    a.context.draft ? ['查余额', '转人工'] :
    receiptIntent ? [...(followUp[receiptIntent] ? [followUp[receiptIntent]] : []), '查余额', '查看回执', '转人工'] :
    a.context.ids?.length ? ['第一笔详情', '上个月呢', '对比上月', '查余额', '转人工'] : ['查余额', '查账单', '转账', '缴费', '看活动', '我的积分', '转人工']
  const stop = a.context.suspended ? button('cancel', abandon[a.context.suspended.intent], 'lw-chip') : ''
  return `<div class="lw-compose">
    <div class="lw-chips">${suggestions.map(t => ask(t)).join('')}${stop}</div>
    <form data-chat><input type="text" aria-label="对小岚说" enterkeyhint="send" maxlength="100" autocomplete="off" value="${esc(ui.text)}" placeholder="${a.context.draft ? '可以补充或修改信息' : '问小岚，或直接说要办的事'}"><button type="submit" aria-label="发送" ${a.pending ? 'disabled' : ''}>${icon('send', 21)}</button></form>
    <small>${a.usesClassifier ? button('cloud', a.cloud ? '疑难问句发至云端 AI' : '仅本机处理', 'lw-cloud', '', 'aria-label="云端 AI 辅助识别疑难问句" aria-pressed="' + a.cloud + '"') : '模拟服务'}<span>请勿输入个人信息</span></small>
  </div>`
}
// Label, icon, destination, local synonyms and optional form action.
const shortcuts = [
  ['转账', 'transfer', 'transfer', '汇款 收款人 林晓 陈宇 周宁', true],
  ['生活缴费', 'pay', 'utilities', '电费 水费 燃气费 天然气 煤气费 话费 充值'],
  ['还款', 'repay', 'repay', '信用卡还款 最低还款', true],
  ['账单', 'bills', 'bills', '交易明细 消费 收入 支出 流水 查账 收支分析'],
  ['账户', 'cards', 'cards', '银行卡 储蓄卡 信用卡 我的账户 余额 存款 6218 9036 8172 海湾 远帆 云帆'],
  ['限额', 'limits', 'setLimit', '转账限额 调整额度', true],
  ['冻结', 'lock', 'freeze', '锁卡 冻结卡片', true],
  ['解冻', 'reset', 'unfreeze', '解锁 解冻卡片', true],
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
]

function directory(s, query) {
  const match = ([label, , , terms]) => !query || (label + ' ' + terms).toLowerCase().includes(query.toLowerCase())
  const money = shortcuts.filter(match)
  const extras = otherServices.filter(match)
  const matches = query ? searchRows(s, { keyword: query }) : []
  const search = `<form class="lw-search" data-lookup>${icon('search', 18)}<input type="search" aria-label="搜索服务和账单" placeholder="服务、商户、卡尾号" maxlength="30" enterkeyhint="search" value="${esc(query)}" autocomplete="off"><button type="submit">搜索</button></form>`
  return search + (query ? head('服务 · ' + (money.length + extras.length) + ' 项', button('lookup', '清空', 'lw-link')) : head('日常金融')) +
    (money.length ? '<div class="lw-tiles">' + money.map(([label, symbol, key, , action]) => tile(key, label, symbol, !action)).join('') + '</div>' : '') +
    (query ? '' : head('账户与服务')) + extras.map(([label, symbol, key, , action]) =>
      action ? talk(key, icon(symbol) + '<span>' + label + '</span>' + arrow, '', 'lw-row') : navButton(key, label, symbol)).join('') +
    (matches.length ? head('相关交易', button('matches', '全部 ' + matches.length + ' 笔' + arrow, 'lw-link')) + rows(s, matches.slice(0, 3)) : '') +
    (!matches.length && !extras.length && !money.length ? empty('未找到相关服务或交易，试试“还款”或“咖啡”。') : '')
}

function extraPage(a, ui) {
  const s = a.ledger
  switch (ui.page) {
    case 'cards': return head('储蓄总额', '<strong>' + cash(assets(s)) + '</strong>') + Object.keys(cards).map(key => plastic(s, key)).join('')
    case 'card': return manage(s, ui.key, ui)
    case 'detail': return detail(s, ui.key)
    case 'credit': return credit(s, ui) + navButton('cards', '卡片管理', 'cards')
    case 'points': return points(s)
    case 'coupons': return coupons(s)
    case 'offers': return `<div class="lw-pair">${go('points', icon('points') + s.points + ' 积分', 'lw-secondary')}${go('coupons', icon('coupons') + '我的券包', 'lw-secondary')}</div>
      ${head('本期活动', askBank('最近有什么活动'))}${offersList(s, '', true)}
      ${hint('各活动限报名一次，报名后可领券。所有权益均为模拟。')}`
    case 'utilities': return '<div class="lw-feature"><small>本期待缴（元）</small><strong>' +
      yuan(unpaidTotal(s)) + '</strong><span>' +
      (outstanding(s).length ? outstanding(s).length + ' 项待缴' : '本期已全部缴清') + '</span></div>' +
      head('常用缴费') + utilityList(s) + hint('仅限已绑定的模拟户号，请勿输入真实信息。')
    case 'notices': return head('未读 ' + unread(s) + ' 条', button('read', '全部已读', 'lw-link', '', unread(s) ? '' : 'disabled')) + notices(s)
    case 'receipts': return records(s)
    case 'receipt': return receipt(s, ui.key)
    case 'me': return `<div class="lw-profile"><i>沈</i><div><h3>沈知夏</h3><small>演示用户 · 岚湾银行</small></div></div>
      ${group(navButton('cards', '我的账户', 'cards', '3 张卡') + navButton('receipts', '业务回执', 'bills', s.receipts.length + ' 份') + navButton('notices', '消息中心', 'bell', unread(s) + ' 未读'))}
      ${group(navButton('points', '我的积分', 'points', s.points) + navButton('coupons', '我的券包', 'coupons', s.claimed.length + s.redeemed.length + ' 张') + talk('human', icon('human') + '<span>人工服务</span>' + arrow, '', 'lw-row'))}
      ${button('reset', icon('reset', 16) + '重置演示', 'lw-wide lw-link')}
      ${hint('全模拟体验，不涉及真实资金。业务记录仅在当前标签页内保留，当日有效。')}`
    case 'more': return directory(s, ui.query)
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
    ui.page === 'chat' ? chat(a) : '<div class="lw-pad">' + extraPage(a, ui) + '</div>'
  return `<div class="lw-scene" ${a.dialog ? 'inert aria-hidden="true"' : ''}>
    ${top(ui, s)}
    <div class="lw-scroll" tabindex="-1">${content}</div>
    ${ui.page === 'chat' ? composer(a, ui) : bottom(ui.page)}
  </div>${a.dialog ? modal(a) : ''}`
}
