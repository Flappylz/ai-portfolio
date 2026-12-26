import { actions, assets, available, cards, cash, contactTail, offers, outstanding, until, unread, utilities, yuan } from './ledger.js'
import { icon, mark, chip } from './art.js'
import { symbol, cardSea } from './symbols.js'
import { button, esc, go, talk, arrow, head, hint, lines } from './controls.js'

const titles = {
  bills: '收支明细', offers: '惠生活', me: '我的', cards: '我的账户', card: '卡片管理', detail: '交易详情',
  credit: '信用卡', utilities: '生活缴费', points: '积分商城', coupons: '我的券包', notices: '消息中心',
  receipts: '业务回执', receipt: '回执详情', more: '全部服务', offer: '活动详情', scan: '扫一扫', safety: '安全中心',
}
const tabs = [
  ['home', '首页', 'home'], ['bills', '账单', 'bills'], ['cards', '银行卡', 'credit'],
  ['offers', '生活', 'life'], ['me', '我的', 'me'],
]
const secondaryTabs = { card: 'cards', credit: 'cards', detail: 'bills', offer: 'offers', points: 'offers', coupons: 'offers', receipts: 'me', receipt: 'me', safety: 'me' }

export function top(ui, s) {
  const { page } = ui
  const count = unread(s)
  const bell = go('notices', symbol('message', 24) + (count ? '<i aria-hidden="true">' + (count > 99 ? '99+' : count) + '</i>' : '') +
    '<span class="lw-sr">消息中心，' + count + ' 条未读</span>', 'lw-round lw-bell')
  if (page === 'home') return `<div class="lw-top lw-tools">
    ${button('go', symbol('scan', 25), 'lw-round', 'scan', 'aria-label="扫一扫，使用模拟样例"')}
    ${button('openSearch', mark + '<b>岚湾银行</b><span>全模拟</span><i></i>' + icon('search', 17) + '搜索', 'lw-finder', '', 'aria-label="搜索服务和账单"')}
    ${bell}
  </div>`
  const chat = page === 'chat'
  return `<div class="lw-top">
    ${button('back', icon('back', 22), 'lw-round', '', 'aria-label="返回上一页"')}
    <strong>${chat ? '<i class="lw-dot"></i>小岚 · AI 客服' : titles[page]}<sup>模拟</sup></strong>
    ${chat ? button('clear', icon('reset'), 'lw-round', '', 'aria-label="新对话"') :
      ['notices', 'more', 'receipt'].includes(page) ? button('go', symbol('human', 23), 'lw-round', 'chat', 'aria-label="问小岚"') : bell}
  </div>`
}

export function bottom(page) {
  const selected = secondaryTabs[page] || page
  return '<nav class="lw-tabs" aria-label="手机银行">' + tabs.map(([key, label, name]) =>
    button('go', symbol(name, 24) + label, '', key, selected === key ? 'aria-current="page"' : '')
  ).join('') + '</nav>'
}

const primary = [
  ['account', '我的账户', 'cards'], ['transfer', '转账汇款', 'transfer', 'talk'],
  ['bills', '收支明细', 'bills'], ['credit', '信用卡', 'credit'],
]
const everyday = [
  ['pay', '生活缴费', 'utilities'], ['phone', '话费充值', 'pay|phone', 'talk'],
  ['limits', '转账限额', 'limits', 'talk'], ['records', '电子回单', 'receipts'], ['safe', '安全中心', 'safety'],
  ['points', '积分商城', 'points'], ['ticket', '我的券包', 'coupons'],
  ['gift', '热门活动', 'offers'], ['human', '人工服务', 'human|', 'talk'], ['more', '全部', 'more'],
]
// On the smallest desktop shells, two-character captions leave a gap
// between adjacent actions. Each accessible name stays complete.
const brief = { pay: '缴费', phone: '话费', limits: '限额', records: '回单', safe: '安全',
  points: '积分', ticket: '券包', gift: '活动', human: '人工' }

function serviceGrid(items, style, s) {
  return '<div class="' + style + '">' + items.map(([name, label, value, action = 'go']) => {
    if (name === 'phone' && s.paid.includes('phone')) {
      value = s.receipts.find(r => r.intent === 'pay' && r.item === 'phone').id
      label = '话费回单'
      action = 'record'
    }
    const glyph = '<i>' + symbol(name) + '</i>'
    const short = name === 'phone' && action === 'record' ? '话费单' : brief[name]
    const caption = !short ? '<span>' + label + '</span>' :
      '<span class="lw-label">' + label + '</span><span class="lw-brief">' + short + '</span>'
    return button(action, glyph + caption, 'lw-service lw-service-' + name, value, 'aria-label="' + label + '"')
  }).join('') + '</div>'
}

const discounts = key => '满 ' + offers[key].threshold + ' 减 ' + offers[key].value + ' 元'
const storyKeys = Object.keys(offers)
export function story(s, key) {
  const status = s.claimed.includes(key) ? '已领券' : s.joined.includes(key) ? '去领券' : '查看活动'
  return button('offer', `<span><strong>${offers[key].title}</strong>
    <span>${discounts(key)}</span><em>${status}${arrow}</em></span>`,
  'lw-story lw-art-' + key, key)
}

function spotlight(s, current) {
  const control = (key, index) => button('slide', '<span></span>', '', key,
    'aria-label="第 ' + (index + 1) + ' 张，' + offers[key].title + '" aria-pressed="' + (current === key) + '"')
  return `<section class="lw-promo" aria-label="精选活动" aria-roledescription="轮播">
    <div class="lw-slide" aria-live="polite">${story(s, current)}</div>
    <div class="lw-indicators">${storyKeys.map(control).join('')}</div>
  </section>`
}

function news(s, mask) {
  const index = Math.max(0, s.notices.findIndex(n => !n.read))
  const n = s.notices[index]
  const text = !mask && n.page === 'credit' && s.due ? '云帆信用卡，' + s.dueDate + ' 前还款' :
    n.page === 'credit' && !s.due ? '云帆信用卡本期账单已还清' : n.title
  return button('notice', symbol('notice', 19) + '<b>通知</b><span>' + esc(text) + '</span>' + arrow, 'lw-news', index)
}

export function cardPreview(key) {
  return `<span class="lw-mini-card" aria-hidden="true">
    ${cardSea} <i>${mark}<span>岚湾银行</span></i> ${chip} <b>•••• ${cards[key].number}</b>
  </span>`
}

function dueCard(s, ui) {
  const due = s.due
  const detail = due ? s.dueDate + ' 还款日' : '可用额度'
  const value = ui.mask ? '••••••' : cash(due || available(s))
  return go('credit', `<span class="lw-ring" aria-hidden="true"></span><span class="lw-due-copy"><strong>云帆信用卡</strong><small>${due ? '本期待还' : '本期已还清'} · ${detail}</small>
    <b>${value}</b><em>${due ? '去还款' : '看账单'}${arrow}</em></span>${cardPreview('credit')}`, 'lw-due-card')
}

export function startPage(a, ui, due) {
  const s = a.ledger
  const unpaid = outstanding(s)
  const pending = a.context.draft || a.context.suspended
  const summary = (page, label, value) => go(page, '<span>' + label + arrow + '</span><b>' + value + '</b>', 'lw-task')
  const amount = value => ui.mask ? '••••••' : yuan(value)
  return `<div class="lw-banking lw-art-${ui.promo}">
    ${serviceGrid(primary, 'lw-primary-grid', s)}
    ${spotlight(s, ui.promo)}
  </div>
  <div class="lw-essentials">
    ${serviceGrid(everyday, 'lw-service-grid', s)}
    ${pending ? talk(pending.intent, symbol('spark', 18) + '<b>小岚</b><span>继续办理' + actions[pending.intent] + '</span>' + arrow, '', 'lw-news') : news(s, ui.mask)}
  </div>
  <div class="lw-homebody">
    <div class="lw-bank-head lw-dock-place">
      <h3>我的银行</h3>
      ${button('mask', icon(ui.mask ? 'hide' : 'eye', 19), 'lw-eye', '', 'aria-label="' + (ui.mask ? '显示' : '隐藏') + '首页金额" aria-pressed="' + ui.mask + '"')}
    </div>
    ${dueCard(s, ui)}
    <div class="lw-assets">
      <div class="lw-tasks">
        ${summary('cards', '储蓄总额（元）', amount(assets(s)))}
        ${summary('utilities', unpaid.length ? unpaid.length + ' 项待缴费' : '生活缴费', unpaid.length ? (ui.mask ? '••••••' : cash(due)) : '本期已缴清')}
      </div>
    </div>
  </div>`
}

export function offerGallery(s) {
  return '<div class="lw-gallery">' + storyKeys.map(key => story(s, key)).join('') + '</div>'
}

export function offerPage(s, key) {
  const event = offers[key]
  const joined = s.joined.includes(key)
  const claimed = s.claimed.includes(key)
  return `<div class="lw-event">
    <div class="lw-event-image lw-art-${key}"><span>岚湾生活礼遇</span><h3>${event.title}</h3></div>
    <section class="lw-pad">
      <div class="lw-voucher">
        <strong>¥${event.value}</strong><span>${event.coupon}<small>${event.rule}</small></span>
      </div>
      <div class="lw-head lw-dock-place"><h3>活动规则</h3><small>${claimed ? '已领取' : joined ? '已报名' : '可报名'}</small></div>
      ${lines([['截止日期', until(s, event)], ['报名奖励', '50 积分'], ['领取上限', '每人限领 1 张']])}
      ${claimed ? go('coupons', '查看我的券包', 'lw-primary') :
        talk(joined ? 'claim' : 'join', joined ? '领取' + event.value + '元券' : '立即报名', key)}
      ${talk('offers', symbol('spark', 17) + '让小岚介绍这项活动', key, 'lw-wide lw-link')}
      ${hint('报名后需单独领取。活动和优惠均为模拟，不能抵扣真实消费。')}
    </section>
  </div>`
}

export function safety(s) {
  const n = s.frozen.length
  return `<div class="lw-safety">${symbol('safe', 46)}<div><h3>账户安全管理</h3><small>${n ? n + ' 张卡已冻结' : '3 张卡正常使用'}</small></div></div>
    <div class="lw-head lw-dock-place"><h3>银行卡状态</h3></div>
    ${Object.entries(cards).map(([key, card]) => {
      const frozen = s.frozen.includes(key)
      return '<div class="lw-row"><span>' + card.title + ' · ' + card.number +
        '<small>' + (frozen ? '已冻结，暂停支出' : '正常使用') + '</small></span>' +
        talk(frozen ? 'unfreeze' : 'freeze', frozen ? '解冻' : '冻结', key, 'lw-mini') + '</div>'
    }).join('')}
    ${head('每日转账限额')}
    ${['daily', 'save'].map(key => '<div class="lw-row"><span>' + cards[key].title + '<small>尾号 ' +
      cards[key].number + '</small></span><b>' + cash(s.limits[key]) + '</b>' + talk('setLimit', '调整', key, 'lw-link') + '</div>').join('')}
    ${hint('冻结、解冻及限额变更需要确认。仅操作模拟卡，无需输入卡号或密码。')}`
}

// Intentionally no camera, uploads, parseable QR content or real merchant URLs.
export const samples = {
  friend: ['收款码', '林晓', '岚湾银行 · ' + contactTail.林晓],
  power: ['电费单', '海湾供电', '户号尾号 ' + utilities.power.account.split(' · ')[1] + ' · ' + cash(utilities.power.amount)],
  coffee: ['优惠码', offers.coffee.title, offers.coffee.rule],
}

export function scanner(s, ui) {
  const id = ui.sample
  const [, subject, detail] = samples[id]
  const paid = s.receipts.find(r => r.intent === 'pay' && r.item === id)
  const names = { friend: '填写转账金额', power: paid ? '查看缴费回单' : '查看电费账单', coffee: '查看活动详情' }
  return `<div class="lw-scan">
    <h3>扫描模拟样例</h3>
    <p>请选择要识别的样例，无需打开摄像头。</p>
    <div class="lw-scan-art">${symbol('scan', 140)}${symbol(id === 'friend' ? 'account' : id === 'power' ? 'pay' : 'ticket', 64)}</div>
    <div class="lw-options">${Object.keys(samples).map(key =>
      button('sample', samples[key][0], '', key, 'aria-pressed="' + (id === key) + '"')).join('')}</div>
    ${ui.panel === 'scanned' ?
      '<div class="lw-scan-result" role="status"><small>识别结果 · 模拟</small><h3>' + subject + '</h3><p>' + detail + '</p></div>' +
      button('useSample', names[id], 'lw-primary', id) + button('panel', '重新识别', 'lw-wide lw-link', 'scanned') :
      button('panel', '识别样例', 'lw-primary', 'scanned')}
  </div>`
}
