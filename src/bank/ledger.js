// The demo ledger uses integer fen. Only validated commands are saved, never chat or form text.
export const cards = {
  daily: { title: '海湾储蓄卡', number: '6218', tag: '日用', balance: 2864386, limit: 1000000 },
  save: { title: '远帆储蓄卡', number: '9036', tag: '储蓄', balance: 5200000, limit: 500000 },
  credit: { title: '云帆信用卡', number: '8172', tag: '信用', total: 3000000 },
}
// Only fictitious, four-digit account suffixes are available to the client.
export const contactTail = { 林晓: '3057', 陈宇: '9825', 周宁: '4612' }
export const contacts = Object.keys(contactTail)
export const utilities = {
  power: { title: '电费', account: '海湾供电 · 0351', amount: 16840 },
  water: { title: '水费', account: '清泉水务 · 2068', amount: 4250 },
  gas: { title: '燃气费', account: '岚湾燃气 · 1180', amount: 5620 },
  phone: { title: '话费', account: '移动通信 · 6529', amount: 9900 },
}
const campaign = (title, coupon, where, threshold, value, days) => ({
  title, coupon, rule: where + '满 ' + threshold + ' 元可用', threshold, value, days,
})
export const offers = {
  coffee: campaign('海风咖啡日', '咖啡券', '海风咖啡', 25, 8, 6),
  travel: campaign('绿色出行季', '出行券', '城市地铁', 5, 3, 12),
  dining: campaign('周末寻味记', '餐饮券', '周末在湾畔餐厅', 100, 20, 18),
}
export const rewards = {
  tea: { title: '山茶饮品券', cost: 500, value: 5, rule: '山茶茶室满 15 元可用', days: 15 },
  film: { title: '双人电影券', cost: 1800, value: 30, rule: '灯塔影城双人票满 70 元可用', days: 30 },
}
export const services = { payment: '账务核实', card: '卡片问题', benefits: '活动咨询' }
export const actions = {
  transfer: '转账', pay: '生活缴费', repay: '信用卡还款', freeze: '冻结卡片', unfreeze: '解冻卡片',
  setLimit: '调整转账限额', join: '活动报名', claim: '领取优惠券', redeem: '积分兑换', ticket: '提交人工工单',
}
export const periods = { all: '全部时间', today: '今天', yesterday: '昨天', week: '近 7 天', thisWeek: '本周', lastWeek: '上周', month: '本月', lastMonth: '上月', recent: '近 30 天' }
export const categories = ['餐饮', '交通', '购物', '生活', '娱乐', '工资', '转账', '还款', '其他']
export const has = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key)
export const cardName = key => cards[key] ? cards[key].title + ' · ' + cards[key].number : '选择卡片'
export const yuan = cents => (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const cash = cents => '¥' + yuan(cents)
export const pad = n => String(n).padStart(2, '0')
export const clock = date => pad(date.getHours()) + ':' + pad(date.getMinutes())
export const dateKey = (date, delta = 0) => {
  const day = new Date(date)
  day.setDate(day.getDate() + delta)
  return [day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join('-')
}
export const shortDay = key => key.slice(5).replace('-', '/')
export const assets = s => s.balances.daily + s.balances.save
export const available = s => cards.credit.total - s.due - s.pending
export const outstanding = s => Object.keys(utilities).filter(k => !s.paid.includes(k))
export const minimum = s => Math.max(0, s.due - 114165)
export const unread = s => s.notices.filter(n => !n.read).length
export const until = (s, item) => shortDay(dateKey(s.start, item.days))
export const timeLabel = (s, tx) => (tx.date === s.today ? '今天' : tx.date === dateKey(s.start, -1) ? '昨天' : shortDay(tx.date)) + ' ' + tx.time

// Seed rows are relative to the start day, including at the turn of a year.
const seeds = [
  [0, '08:42', '海风咖啡', -3200, '餐饮', 'daily'],
  [0, '07:58', '城市地铁', -500, '交通', 'daily'],
  [1, '19:26', '湾畔餐厅', -16800, '餐饮', 'credit'],
  [1, '12:30', '林晓', 26000, '转账', 'daily'],
  [2, '20:13', '灯塔影城', -7800, '娱乐', 'credit'],
  [2, '09:52', '岚湾设计 · 工资', 1860000, '工资', 'daily'],
  [3, '16:30', '山茶茶室', -2400, '餐饮', 'daily'],
  [4, '11:38', '海湾超市', -13680, '购物', 'daily'],
  [5, '18:42', '城市出租车', -4400, '交通', 'credit'],
  [6, '14:18', '陈宇', -50000, '转账', 'daily'],
  [7, '10:20', '储蓄利息', 8620, '其他', 'save'],
  [8, '14:07', '海风咖啡', -2800, '餐饮', 'daily'],
  [9, '21:00', '远帆书店', -12550, '购物', 'credit'],
  [11, '08:50', '城市地铁', -500, '交通', 'daily'],
  [13, '12:42', '湾畔餐厅', -23600, '餐饮', 'credit'],
  [15, '17:35', '清泉水务', -3890, '生活', 'daily'],
  [16, '10:45', '滨海酒店', -83400, '其他', 'credit'],
  [19, '13:22', '周宁', 80000, '转账', 'save'],
  [20, '19:35', '青岚花店', -7300, '购物', 'daily'],
  [21, '16:30', '山茶茶室', -7300, '餐饮', 'credit'],
  [23, '08:37', '海湾供电', -14790, '生活', 'daily'],
  [25, '18:12', '城市出租车', -3300, '交通', 'daily'],
  [27, '12:30', '海风咖啡', -3600, '餐饮', 'daily'],
  [29, '09:30', '岚湾设计 · 奖金', 320000, '工资', 'save'],
  [31, '08:20', '海风咖啡', -2600, '餐饮', 'daily'],
  // Previous payroll was deposited into the savings account. Both cards'
  // opening balances reconcile with their full transaction histories.
  [32, '09:52', '岚湾设计 · 工资', 1860000, '工资', 'save'],
  [35, '11:36', '湾畔餐厅', -15800, '餐饮', 'daily'],
  [38, '16:30', '城市地铁', -600, '交通', 'daily'],
  [41, '15:43', '灯塔影城', -6200, '娱乐', 'daily'],
  [47, '10:13', '海湾超市', -25360, '购物', 'save'],
  [50, '13:58', '山茶茶室', -2700, '餐饮', 'daily'],
  [53, '18:16', '海湾供电', -11780, '生活', 'daily'],
  [55, '11:15', '储蓄利息', 6540, '其他', 'save'],
  [58, '17:04', '周宁', -60000, '转账', 'daily'],
]

// Keep the demo ledger chronological for early visitors. Preserve the original
// spacing until midnight, and keep the morning times after a confirmation.
const minutesOfDay = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const isClock = time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
function seedTime(time, shift) {
  const minutes = Math.max(0, minutesOfDay(time) - shift)
  return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60)
}

export function createLedger(now = new Date(), openedAt = clock(now)) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  const today = dateKey(start)
  const shift = Math.max(0, minutesOfDay(seeds[0][1]) + 3 - minutesOfDay(openedAt))
  const rows = seeds.map(([ago, time, title, amount, category, card], i) => ({
    id: 'LW' + String(83060 - i), date: dateKey(start, -ago), time: ago ? time : seedTime(time, shift), title, amount, category, card,
  }))
  return {
    start, today, openedAt, rows, due: 126850, pending: 29000, statement: dateKey(start, -7), dueDate: shortDay(dateKey(start, 8)),
    balances: { daily: cards.daily.balance, save: cards.save.balance },
    limits: { daily: cards.daily.limit, save: cards.save.limit }, used: { daily: 0, save: 0 },
    points: 2180, paid: [], frozen: [], joined: [], claimed: [], redeemed: [], receipts: [], events: [],
    notices: [
      { title: '信用卡还款提醒', text: shortDay(dateKey(start, 8)) + ' 为本期最后还款日，点此查看最新待还金额。', page: 'credit', time: '今天' },
      { title: '海风咖啡日开放报名', text: '报名得 50 积分，还可领取 8 元咖啡券。', page: 'offer', id: 'coffee', time: '昨天' },
      { title: '工资已入账', text: '海湾储蓄卡收到工资 ¥18,600.00。', page: 'detail', id: 'LW83055', time: shortDay(dateKey(start, -2)) },
    ],
  }
}

export function searchRows(s, f = {}) {
  const last = dateKey(new Date(s.start.getFullYear(), s.start.getMonth(), 0)).slice(0, 7)
  const from = dateKey(s.start, f.period === 'week' ? -6 : -29)
  const monday = -((s.start.getDay() + 6) % 7)
  const thisWeek = dateKey(s.start, monday)
  const lastWeek = dateKey(s.start, monday - 7)
  const rows = s.rows.filter(row => {
    if (f.period === 'today' && row.date !== s.today) return false
    if (f.period === 'yesterday' && row.date !== dateKey(s.start, -1)) return false
    if (f.period === 'thisWeek' && row.date < thisWeek) return false
    if (f.period === 'lastWeek' && (row.date < lastWeek || row.date >= thisWeek)) return false
    if (f.period === 'month' && !row.date.startsWith(s.today.slice(0, 7))) return false
    if (f.period === 'lastMonth' && !row.date.startsWith(last)) return false
    if (['week', 'recent'].includes(f.period) && row.date < from) return false
    if (f.card && row.card !== f.card) return false
    if (f.cycle && (row.card !== 'credit' || (row.date > s.statement) !== (f.cycle === 'pending'))) return false
    if (f.category && row.category !== f.category) return false
    if (f.spending && (row.amount > 0 || row.category === '还款' || row.category === '转账')) return false
    if (f.flow && (row.amount > 0 ? 'in' : 'out') !== f.flow) return false
    if (f.amount != null && Math.abs(row.amount) !== f.amount) return false
    if (f.keyword && ![row.title, row.category, row.id, cards[row.card].number, cards[row.card].title, yuan(Math.abs(row.amount)).replace(/,/g, '')]
      .some(v => v.toLowerCase().includes(f.keyword.toLowerCase()))) return false
    return true
  })
  if (f.sort === 'largest') rows.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
  return rows
}

export const cycleNames = { pending: '未出账', issued: '已出账' }
export const creditCycle = (s, key) => searchRows(s, { card: 'credit', cycle: key })

export function totals(rows) {
  const totals = { income: 0, expenses: 0, breakdown: {} }
  for (const { amount, category } of rows) {
    if (amount > 0) totals.income += amount
    else {
      totals.expenses -= amount
      totals.breakdown[category] = (totals.breakdown[category] || 0) - amount
    }
  }
  return totals
}

export const isDebit = key => key === 'daily' || key === 'save'
export const moneyAction = key => ['transfer', 'pay', 'repay'].includes(key)
export function payable(s, d) {
  if (d.intent === 'pay') return utilities[d.item]?.amount
  if (d.intent === 'repay' && d.amount === 'full') return s.due
  if (d.intent === 'repay' && d.amount === 'minimum') return minimum(s)
  return d.amount
}

export function problem(s, d) {
  const { intent, card, item } = d
  if (!has(actions, intent)) return '这项业务暂未开放。'
  if (intent === 'ticket') return has(services, item) ? '' : '请选择咨询类型。'
  if (intent === 'join' || intent === 'claim') {
    if (!has(offers, item)) return '请选择活动。'
    if (intent === 'join' && s.joined.includes(item)) return '已经报名，看看活动优惠券吧。'
    if (intent === 'claim' && !s.joined.includes(item)) return '需要先报名，再来领券。'
    if (s.claimed.includes(item)) return '这张券已经在券包里了。'
    return ''
  }
  if (intent === 'redeem') {
    if (!has(rewards, item)) return '请选择兑换礼品。'
    if (s.redeemed.includes(item)) return '每份礼品限兑一次，请到券包查看。'
    return s.points < rewards[item].cost ? '积分不足，报名活动可以赚积分。' : ''
  }
  if (!has(cards, card)) return '请选择卡片。'
  const frozen = s.frozen.includes(card)
  if (intent === 'freeze') return frozen ? '这张卡已经冻结。' : ''
  if (intent === 'unfreeze') return !frozen ? '这张卡目前正常使用，无需解冻。' : ''
  if (!isDebit(card)) return '请选择储蓄卡办理。'
  if (frozen) return '这张卡已冻结，请换卡或先解冻。'
  if (intent === 'transfer' && !contacts.includes(d.contact)) return '请选择一位演示收款人。'
  if (intent === 'pay') {
    if (!has(utilities, item)) return '请选择缴费项目。'
    if (s.paid.includes(item)) return '这笔费用已缴清。'
  }
  if (intent === 'repay' && !s.due) return '本期信用卡账单已经还清。'
  if (intent === 'repay' && d.amount === 'minimum' && !minimum(s)) return '已达到本期最低还款额。'
  const amount = payable(s, d)
  if (!Number.isSafeInteger(amount) || amount < 1) return '请输入大于 0 的金额，最多两位小数。'
  if (intent === 'setLimit') {
    if (amount < 10000 || amount > 5000000 || amount % 100) return '每日限额可设为 100 至 50,000 元的整数。'
    if (s.used[card] > amount) return '不能低于今日已转出的 ' + cash(s.used[card]) + '。'
    return s.limits[card] === amount ? '已是当前限额，请填写其他金额。' : ''
  }
  if (intent === 'repay' && amount > s.due) return '还款金额不能超过本期待还 ' + cash(s.due) + '。'
  if (intent === 'transfer' && amount > s.limits[card] - s.used[card]) return '超出今日剩余转账额度 ' + cash(s.limits[card] - s.used[card]) + '。'
  return amount > s.balances[card] ? '余额不足，当前卡可用 ' + cash(s.balances[card]) + '。' : ''
}

// The ledger is newest-first. Use the complete journal, not the filtered list
// (and not the displayed time, which is only precise to the minute).
export function balanceAfter(s, id) {
  const index = s.rows.findIndex(row => row.id === id)
  const card = s.rows[index]?.card
  if (!isDebit(card)) return null
  let balance = s.balances[card]
  for (let i = 0; i < index; i++) {
    if (s.rows[i].card === card) balance -= s.rows[i].amount
  }
  return balance
}

// Validated payment and limit amounts never reach 100,000,000 yuan.
export function capitalAmount(fen) {
  if (!Number.isSafeInteger(fen) || fen < 0 || fen >= 1e10) return ''
  const digits = '零壹贰叁肆伍陆柒捌玖'
  function four(n) {
    let words = ''
    let gap = false
    for (let i = 3; i >= 0; i--) {
      const digit = Math.floor(n / 10 ** i) % 10
      if (digit) {
        words += (gap ? '零' : '') + digits[digit] + ['', '拾', '佰', '仟'][i]
        gap = false
      } else if (words) gap = true
    }
    return words
  }
  const whole = Math.floor(fen / 100)
  const low = whole % 10000
  const high = Math.floor(whole / 10000)
  let words = high ? four(high) + '万' : ''
  if (high && low && low < 1000) words += '零'
  words += four(low)
  if (whole || !fen) words += (whole ? '' : '零') + '元'
  const jiao = Math.floor(fen / 10) % 10
  if (jiao) words += digits[jiao] + '角'
  else if (whole && fen % 10) words += '零'
  return '人民币' + words + (fen % 10 ? digits[fen % 10] + '分' : '整')
}

export function summary(s, d) {
  const { intent, item, card, contact } = d
  const amount = payable(s, d)
  if (intent === 'ticket') return [['服务类型', services[item]], ['处理方式', '仅模拟受理，不会联系本人']]
  if (intent === 'join') return [['活动', offers[item].title], ['报名奖励', '+50 积分']]
  if (intent === 'claim') return [['优惠券', offers[item].coupon], ['面值', '¥' + offers[item].value], ['使用条件', offers[item].rule]]
  if (intent === 'redeem') return [['兑换', rewards[item].title], ['扣除积分', String(rewards[item].cost)], ['使用条件', rewards[item].rule]]
  if (intent === 'setLimit') return [['卡片', cardName(card)], ['原每日限额', cash(s.limits[card])], ['新每日限额', cash(amount)]]
  if (!moneyAction(intent)) return [['卡片', cardName(card)], ['状态', intent === 'freeze' ? '暂停支出，仍可查询' : '恢复正常使用']]
  const target = intent === 'pay' ? ['缴费项目', utilities[item].title + ' · ' + utilities[item].account] :
    intent === 'repay' ? ['还款至', cardName('credit')] : ['收款人', contact + ' · 岚湾银行 ' + contactTail[contact]]
  const lines = [target, ['付款卡', cardName(card)], ['金额', cash(amount)]]
  if (intent === 'transfer') lines.push(['到账方式', '行内实时到账'])
  return [...lines, ['手续费', '¥0.00']]
}

// Revision and nonce are checked again at the only mutation boundary.
export function commit(s, draft, time = clock(new Date())) {
  const { nonce, revision, intent, item, card } = draft
  if (typeof nonce !== 'string' || !nonce || s.events.some(e => e.nonce === nonce)) return { error: '这项操作已处理，请查看回执。' }
  if (revision !== s.events.length) return { error: '账户状态有更新，请重新核对。' }
  const error = problem(s, draft)
  if (error) return { error }
  const id = 'LB' + (620001 + revision)
  const lines = summary(s, draft)
  const receipt = { intent, id, time, lines, item }
  if (moneyAction(intent)) {
    // Capture "full" and "minimum" before reducing the outstanding amount.
    const amount = payable(s, draft)
    receipt.amount = amount
    s.balances[card] -= amount
    if (intent === 'transfer') s.used[card] += amount
    if (intent === 'pay') s.paid.push(item)
    if (intent === 'repay') s.due -= amount
    const title = intent === 'pay' ? utilities[item].title : intent === 'repay' ? '云帆信用卡还款' : draft.contact
    const category = intent === 'pay' ? '生活' : intent === 'repay' ? '还款' : '转账'
    s.rows.unshift({ id, date: s.today, time, title, amount: -amount, category, card })
    lines.push(['付款卡余额', cash(s.balances[card])])
  } else if (intent === 'setLimit') s.limits[card] = draft.amount
  else if (intent === 'freeze') s.frozen.push(card)
  else if (intent === 'unfreeze') s.frozen = s.frozen.filter(c => c !== card)
  else if (intent === 'join') {
    s.joined.push(item)
    s.points += 50
  } else if (intent === 'claim') s.claimed.push(item)
  else if (intent === 'redeem') {
    s.redeemed.push(item)
    s.points -= rewards[item].cost
  }
  s.receipts.unshift(receipt)
  s.notices.unshift({ title: actions[intent] + (intent === 'ticket' ? ' · 已受理' : '成功'), text: lines[0][1] + ' · 查看模拟回执', page: 'receipt', id, time })
  const { amount, contact } = draft
  s.events.push({ nonce, revision, intent, item, card, amount, contact, time })
  return { receipt }
}

export const storageKey = 'lanwan.demo.1'
export function restore(storage, now = new Date()) {
  let s = createLedger(now)
  try {
    const saved = JSON.parse(storage?.getItem(storageKey) || 'null')
    if (saved?.today !== s.today || !Array.isArray(saved.events)) return s
    const firstTime = saved.openedAt ?? saved.events[0]?.time
    if (isClock(firstTime) && firstTime < s.openedAt) s = createLedger(now, firstTime)
    for (const e of saved.events) {
      if (!isClock(e.time) || commit(s, e, e.time).error) return createLedger(now)
    }
    if (Array.isArray(saved.read)) s.notices.forEach((n, i) => { n.read = saved.read.includes(i) })
  } catch { return createLedger(now) }
  return s
}

export function persist(s, storage) {
  try {
    storage?.setItem(storageKey, JSON.stringify({ today: s.today, openedAt: s.openedAt, events: s.events, read: s.notices.flatMap((n, i) => n.read ? [i] : []) }))
  } catch { /* Storage can be unavailable in private browsing. The in-memory demo still works. */ }
}
