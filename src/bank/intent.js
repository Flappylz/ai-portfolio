import { cards, contacts, actions, categories, periods, offers, rewards, utilities, has, isDebit } from './ledger.js'

const labels = {
  餐饮: /餐饮|吃饭|吃喝|吃的|饭钱|吃了|伙食|外卖|吃上/,
  交通: /交通|通勤|打车|车费|出行/,
  购物: /购物|买东西|网购|买了/,
  生活: /生活|水电|缴费/,
  娱乐: /娱乐|休闲/,
  工资: /工资|薪资|薪水|发薪/,
  转账: /转账|转帐|汇款/,
  还款: /还款/,
  其他: /其他|其它/,
}
const ranges = {
  lastMonth: /上(?:个|一|一个)?月/, month: /本月|这(?:个|一|一个)?月|当月/,
  lastWeek: /上(?:个|一)?(?:周|礼拜|星期)/, thisWeek: /这(?:个)?(?:周|礼拜|星期)|本周/,
  week: /[一7七](?:周|天)|礼拜|星期/, recent: /30天|三十天|近一个月|最近|近期/,
  yesterday: /昨[天日]|昨晚/, today: /今[天日早晚]/, all: /全部时间|所有时间|总共的|(?:所有|全部)(?:账单|流水|交易)/,
}
const cardHints = {
  credit: /8172|云帆|信用卡|贷记卡|第三张/,
  save: /9036|远帆|备用卡|存钱的|第二张|储蓄账户/,
  daily: /6218|海湾卡|海湾储蓄|日用|主卡|第一张|工资卡/,
}
const utilityHints = { power: /电费|电力|电钱/, water: /水费|水钱/, gas: /燃气|天然气|煤气/, phone: /话费|手机费|通讯费|手机充值/ }
const offerHints = { coffee: /咖啡|海风/, travel: /出行|地铁|交通券/, dining: /餐饮|寻味|餐厅|美食|饭券/ }
const rewardHints = { tea: /山茶|茶饮|饮品/, film: /电影|影城/ }
const ordinal = /第?([一二两三四五六七八九十\d]+)(?:笔|条|个|张|项|家)/
const pick = (patterns, text) => Object.keys(patterns).find(key => patterns[key].test(text))
const readIntents = ['balance', 'cards', 'credit', 'limits', 'bills', 'stats', 'detail', 'offers', 'coupons', 'points', 'utilities', 'notices', 'human', 'receipts', 'help', 'unknown']
const sensitive = /密码|验证码|身份证|卡密|CVV|CVC|安全码|(?:\d[ -]?){7,}|[^\s]+@[^\s]+|https?:|www\./i
export function isPrivate(text) {
  const clean = text.normalize('NFKC').replace(/[\s-]/g, '')
  return sensitive.test(clean) || /(?:手机|号码|卡号|电话|证件|账号).*\d{5,}|[零〇一二两三四五六七八九幺]{6,}/.test(clean)
}

function chineseNumber(text) {
  const digits = '零一二三四五六七八九'
  const units = { 十: 10, 百: 100, 千: 1000, 万: 10000 }
  const [whole, dec = ''] = text.replace(/两/g, '二')
    .replace(/万([一二三四五六七八九])$/, '万$1千')
    .replace(/千([一二三四五六七八九])$/, '千$1百')
    .replace(/百([一二三四五六七八九])$/, '百$1十').split('点')
  let total = 0, current = 0, section = 0
  for (const c of whole) {
    if (units[c] === 10000) {
      total += (section + current) * 10000
      current = section = 0
    } else if (units[c]) {
      section += (current || 1) * units[c]
      current = 0
    } else current = current * 10 + digits.indexOf(c)
  }
  return String(total + section + current) + (dec ? '.' + [...dec].map(d => digits.indexOf(d)).join('') : '')
}

export function cents(value) {
  const numericText = String(value).normalize('NFKC').trim()
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(numericText)) return null
  const [whole, fraction = ''] = numericText.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

function amountIn(text) {
  const clean = text.replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/(?:尾号|尾数|卡号|用|换)?(?:6218|9036|8172)(?!\d|元|块)/g, '')
    .replace(/第?[一二两三四五六七八九十\d]+(?:笔|条|个|张|项|家|次|天|周|月|号|日)/g, '')
    .replace(/一[下共份起直个]|再来一|第一|同一|另[一外]/g, '')
  const values = [...clean.matchAll(/[-+]?(?:[\d.]+[万千]?|[零一二两三四五六七八九十百千万]+(?:点[零一二两三四五六七八九]+)?)(?:[元块毛角分])?/g)].map(m => m[0])
  if (!values.length) return undefined
  function parsePart(value) {
    if (/^\d+(\.\d+)?[万千]$/.test(value)) {
      const base = cents(value.slice(0, -1))
      return base == null ? null : base * (value.endsWith('万') ? 10000 : 1000)
    }
    return cents(/^[零一二两三四五六七八九十百千万]/.test(value) ? chineseNumber(value) : value)
  }
  let total = 0, previous = 1000
  for (const value of values) {
    const base = parsePart(value.replace(/[元块毛角分]$/, ''))
    if (base == null) return null
    const unit = /分$/.test(value) ? 1 : /[毛角]$/.test(value) ? 10 : /[块元]$/.test(value) ? 100 : previous / 10
    if (unit >= previous || unit < 1 || unit < 100 && (base >= 1000 || base % 100)) return null
    if (values.length > 1 && !/[块元角毛分]/.test(clean)) return null
    total += unit === 100 ? base : base / 100 * unit
    previous = unit
  }
  return total
}
const cleanSlots = obj => Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined))
const indexOf = text => {
  const match = text.match(ordinal)?.[1]
  return match ? Number(/\d/.test(match) ? match : chineseNumber(match)) : undefined
}

function stopsPayment(t) {
  if (/改[成为给]|换[成为给]/.test(t)) return false
  const negation = /(?:不想|没想|不准备|不要|不打算|别再|先别|先不|暂时不|不需要|不用|别|取消|停止).{0,14}(?:转|汇|打钱|打款|支付|扣款|还款|交费|缴费)/
  const stop = /不(?:给.{0,6})?(?:转|汇|打款|付|还款|交费|缴费)(?:账|款|钱)?了/
  const suffix = /(?:这笔|那笔|转账|汇款|转给).{0,14}(?:算了|取消|不办|不用|不要了|作废|撤销|撤回)/
  const withdrawal = /[，,。!！]?(?:算了|不用了|不办了|先取消|取消吧|别转了)[。!！?？]*$/
  return negation.test(t) || stop.test(t) || suffix.test(t) || withdrawal.test(t)
}

// Keep payment investigations local and read-only. A transfer can be named
// without a verb ("刚才给林晓的 20 元到账了吗") or during a different draft.
function readTransfer(t, { contact, card, period, amount }, context) {
  const transfer = /转(?!人工|接|换)|汇[给款了过出入]|打[给款钱了]|给.+(?:打款|打钱|汇)/.test(t)
  const other = /工资|奖金|利息|退[款费]|卡片?状态|冻结|信用卡|缴费|水费|电费/.test(t)
  if (other && !transfer) return
  const pending = /到账|到没到|到了吗|收到了?[没吗么?]|收到了没有|成功|失败|转出去了?没|[转汇打]了?没/.test(t)
  const check = /状态|进度|是否已?转|转出去了|有没有转|没转账|扣款了没|凭证/.test(t)
  const referred = /这笔|那笔|他|她|刚刚|刚才|上一笔/.test(t)
  const related = transfer || contact || referred || context.intent === 'transfer' ||
    context.intent === 'transferStatus' || context.filter?.category === '转账'
  const summary = /多少|哪些|几笔|汇总|一共|总额|统计|明细|流水|记录/.test(t)
  const history = /查|看|哪笔|账单|以前|之前|上次|刚才|刚刚|历史|[转汇打][了过]|有没有|是否|支付过|转出|转入|收到/.test(t)
  const status = (pending || check) && related && !summary
  if (!status && !(transfer && (summary || history || period))) return
  if (!status && /改成|改为|改给|重新转|再转|换成|设为/.test(t)) return

  // Only named demo contacts can narrow the ledger. Never silently turn
  // an unknown recipient into a search for all recipients.
  const unknown = /(?:转给|汇给|给|向)[\u4e00-\u9fa5]{2,3}/.test(t) &&
    !contact && !/给我|给了谁|给谁|给他|给她|向他|向她|向我/.test(t)
  if (unknown) return { intent: 'info', item: 'payees' }
  const incoming = /(?:林晓|周宁|陈宇|他|她|对方|别人|转|汇|打)给我|向我|我收到了?|转入|转来|转过来|汇入|转进/.test(t) ||
    (/收(?:到|了|过)/.test(t) && !/对方|她|他|转给|给.+转|向.+转/.test(t))
  const outgoing = /[转汇打][给了过]|转出|汇出|给.+[转汇打]|向.+[转汇打]|转(?:账)?(?:共|了)?多少/.test(t)
  const keyword = contact || (referred ? context.contact : undefined)
  const flow = incoming ? 'in' : outgoing || status ? 'out' : undefined
  const selected = amount > 0 && (/[元块角毛分]/.test(t) || status) ? amount : undefined
  const f = cleanSlots({ card, period, flow, category: '转账', keyword, amount: selected })
  return status ? { intent: 'transferStatus', period: 'today', ...f } : { intent: 'bills', ...f }
}

export function parseIntent(input, context = {}) {
  if (isPrivate(input)) return { intent: 'private' }
  const t = input.normalize('NFKC').replace(/\s+/g, '').replace(/帐/g, '账')
  const { draft, filter, ids } = context
  const previous = draft?.intent || context.intent
  const just = intent => ({ intent })
  if (!t) return just('unknown')
  if (/消费|支出/.test(t) && /包括|包含|算不算|计入|区别|有何不同|差在哪|怎么(算|统计)|(?:转账|还款)算|算.{0,4}[吗么]/.test(t)) {
    return { intent: 'info', item: 'spending' }
  }
  if (/转账|转给|汇款|转错/.test(t) && /能否|还能|可以|可不可以|能不能|怎么|[吗么?]/.test(t) && /撤回|撤销|取消/.test(t)) {
    return { intent: 'info', item: 'reversal' }
  }
  if (stopsPayment(t)) return just('cancel')
  if (context.suspended && /^(?:请|帮我|我想)?(?:继续|接着|回来办)/.test(t)) return just('resume')
  if (/^(?:我想|我|请|还是|先)?(?:先取消|帮我取消|不办了|别办|先算了|不要转|不要冻结|不想转|先别|不了|不用了|算了|不用办了|不需要了|先不[做办转交缴还]|取消|撤销|停止|退出|放弃|不要了|别转|不转了|取消操作|不[交缴还]了)/.test(t) && !/改[成为]|换[成为]|取消冻结/.test(t)) return just('cancel')
  if (/^(?:好[的啊]?|是的?|可以|确认|确定|没问题|对[的啊]?|继续|就这样|直接)(?:吧|的|了|,|[，,]?确认|办理|提交|支付|转账|还款|缴费|执行|操作|发送|转|冻结|解冻|领券|报名|兑换|一下|[。!！])*$/.test(t)) return just('review')
  if (draft?.intent === 'ticket') {
    const item = pick({ payment: /账务|核实|扣费|扣款|第一个/, card: /卡片|银行卡|第二个/, benefits: /活动|权益|优惠|第三个/ }, t)
    if (item) return { intent: 'ticket', item }
  }
  if (/人工|真人|找客服|转客服|投诉|有问题|有疑问|不是我|盗刷|有异议|不认识这笔/.test(t)) return just('human')
  const promo = pick(offerHints, t) || (['offers','join','claim'].includes(previous) ? context.item : null)
  if (has(offers, promo) && /怎么用|怎么参加|怎么报名|怎么[领拿]|规则|条件|有效期|几号|哪天|截止|什么时候结束|哪里能用|能省多少|能减多少|用在哪|在哪(?:里)?用|能参加|可以参加|能领|可以领|还有几天|什么时候到期|过期/.test(t) &&
      !/还款|转账|积分|缴费|信用卡|哪(天|笔).*花|消费|交易记录/.test(t)) {
    return { intent: 'offers', item: promo }
  }
  if (/你能做什么|可以做什么|怎么用|有哪些功能|帮助|菜单|^(你好|嗨|hello|hi|在吗|谢谢|您好)[!,。?]*$/i.test(t)) return just('help')
  if (/通知|消息|提醒中心|站内信|未读/.test(t)) return just('notices')
  if (/回执|回单|办理记录|操作记录|工单/.test(t)) return just('receipts')
  const faq = pick({
    safety: /忘记|换绑|修改手机|丢了|丢失|挂失|安全|诈骗/,
    branch: /网点|营业厅|营业时间|地址|ATM|柜台/i,
    fees: /手续费|服务费|收费|多久到|到账时间|多久到账|转账费用|汇款费用|转账要钱|转账免费/,
    rates: /利率|存款利息|定期存款|贷款|理财|外汇|汇率|基金/,
  }, t)
  if (faq) return { intent: 'info', item: faq }

  const last = t.split(/改(?:成|为|给)|换(?:成|为|给)|不对[，,]?|哦不,?|算了改|还是用|应该是|说错了|而是|,是|不是.+?是/).at(-1)
  const findCard = phrase => {
    const clean = phrase.replace(/(?:6218|9036|8172)(?=元|块)/g, '')
    return pick({ daily: cardHints.daily, save: cardHints.save, credit: cardHints.credit }, clean)
  }
  let card = findCard(last) || findCard(t)
  if (/另一张|另外一张|换张卡|换一张卡/.test(t)) card = (draft?.card || context.card) === 'daily' ? 'save' : 'daily'
  if (!card && /这张|那张|刚才的卡|它|该卡|同一张/.test(t)) card = draft?.card || context.card
  const index = indexOf(t)
  const which = data => index && Object.keys(data)[index - 1]
  let contact = contacts.find(name => last.includes(name)) || contacts.find(name => t.includes(name))
    || (/给(?:他|她)|同一个人|再转/.test(t) ? draft?.contact || context.contact : undefined)
  const amount = amountIn(last)
  const changingPayee = /改给|换成给|收款人改|转给|给.+转|换(?:个|一位)?(?:收款人|联系人)|换成[\u4e00-\u9fa5]{2,3}$/.test(t)
  if (draft?.intent === 'transfer' && changingPayee && !card && !contact && amount === undefined) contact = null
  if (draft?.intent === 'transfer' && /给.+转|转给|改给/.test(t) && !contact && !/给(?:他|她|我)/.test(t)) contact = null
  const billCard = card === 'credit' && /还款/.test(t) ? undefined : card
  const action = (intent, args = {}) => cleanSlots({ intent, card, ...args })
  const product = /水电|电费和水费/.test(last) ? undefined : pick(utilityHints, last)
  const offer = pick(offerHints, last)
  const reward = pick(rewardHints, last)
  const period = pick(ranges, t)
  const query = /记录|明细|流水|账单|上次|历史|消费|支出|开销|花了|花费|收入|入账|进账|哪笔|几笔|过吗|转了|转过|给过|付过|还了|交了|钱去哪|花在哪|扣了|几号扣/.test(t)
  const payment = /缴[纳费一下水电燃气话]|交(?:一下|费|个|水|电|燃气|话)|充话费|代扣|支付|付[了下水电燃气话]|帮我付/.test(t)
  const refer = /刚才|那个|这个|它|那张|这张|那笔|这笔|也|呢|再|就|接着/.test(t)
  const change = /换|改|调|设置|设为|提到|降到|提高|降低|不对|说错|不是|应该是/.test(t)
  const limit = (previous === 'limits' && change) || (card !== 'credit' && /额度/.test(t) && (change || isDebit(card))) || /限额|转账额度|最多.*转|(?:以|能)转多少|转多少(?:钱)?[啊吗]?\?|还能转|上限/.test(t)
  const creditQuery = /账单日|还款日|几号还|欠|待还|应还|还多少|还款额|要还|还剩多少额度|最低还款|额度|可用信用|未出账|什么时候还/.test(t)
  if (!limit && !/对比|环比|转人工|转接|信用卡还款|限额|能转/.test(t)) {
    const read = readTransfer(t, { contact, card, period, amount }, context)
    if (read) return read
  }
  const history = query && !/确认|帮我还|替我还|还清|还掉/.test(t)
  if (ids && !period && /是谁扣的|谁扣的|在哪(?:里)?消费|交易时间|哪天付的|什么时候付的|给谁转的|转给谁|哪(?:个|张)卡扣|哪(?:个|张)卡付|什么时间|几点付的|什么时候扣|用什么付/.test(t)) {
    return { intent: 'detail', index: index || context.index || 1 }
  }
  if (/多少张(?:银行)?卡|几张(?:银行)?卡/.test(t)) return action('cards')
  if (/(?:是否|有没有|有没|是不是).{0,4}(?:冻结|解冻|锁住|锁卡)|(?:冻结|解冻|锁住)了?(?:吗|没|[?])/.test(t)) return action('cards', { card: card || context.card })
  if (/解冻|解除冻结|取消冻结|恢复使用|解锁/.test(t)) return action('unfreeze', { card: card || context.card })
  if (/冻结|锁卡|锁住|锁起来|停用/.test(t) && !/状态|是否|有没有|冻结了[吗么?]|已冻结|冻结的/.test(t)) return action('freeze', { card: card || context.card })
  if (/冻结了|冻结的|状态|是否冻结/.test(t)) return action('cards')
  if (!period && /未出账|已出账/.test(t) && !/日|还款|还钱|额度/.test(t)) {
    return { intent: 'bills', period: 'all', card: 'credit', cycle: t.includes('未出账') ? 'pending' : 'issued' }
  }
  if (limit) {
    const setting = change || (amount !== undefined && !query && !/[吗么?？]/.test(t))
    return action(setting ? 'setLimit' : 'limits', { amount, card: card || (previous === 'limits' ? context.card : undefined) })
  }
  if (previous === 'limits' && amount !== undefined && !query && !/转|汇款|打款|还|付|交/.test(t)) return action('setLimit',{ amount, card: card || context.card })
  const feeTopic = /待缴|欠费|要交|要缴|要付|水电|没交|没缴|费用|生活缴费|缴费项目/.test(t)
  const fee = product || (['utilities', 'pay'].includes(previous) && has(utilities, context.item) ? context.item : undefined)
  if (!period && (fee || feeTopic) && /[交缴付充](?:过|了|清|完)?了?(?:吗|嘛|么|没有|没|[?])|(?:有没有|是否)(?:已经)?[缴交付充]|[交缴]没[交缴]/.test(t)) {
    return action('utilities', { item: fee })
  }
  if ((product || feeTopic) && !query && /多少|查|看一下|看看|欠|有没有|待缴|没交|没缴|缴费项目|要缴|要交|要付|还有|哪些|未缴/.test(t)) return action('utilities', { item: product })
  if (/最低还款.*多少|还款多少|几号还|还款时间|还款日期/.test(t)) return just('credit')
  if (/还(?:一下|掉|清|上|信用卡|款|钱|最低|全款|全额)|还[零一二两三四五六七八九十百千万\d]|全额还|帮我还/.test(t) &&
      !/还款日|还款额|还款记录|还款明细|还款账单|还多少|几号还|还款时间|要还多少|什么时候还|还款日期|最低还款是多少/.test(t) && !history) {
    return action('repay', { card: isDebit(card) ? card : undefined, amount: /还清|全额|全款|全部|全还|都还/.test(t) ? 'full' : /最低/.test(t) ? 'minimum' : amount })
  }
  if (!product && !/欠费|水电/.test(t) && (creditQuery || (card === 'credit' && /余额|多少钱|账单|可用/.test(t) && !period && !/流水|明细|哪几笔/.test(t))) && !/记录|流水|明细/.test(t)) return just('credit')
  if (/积分|兑换|换券|兑个|[兑换].*(?:饮品|电影|茶|礼品)/.test(t) && !/报名|领券/.test(t) || (previous === 'redeem' && (reward || index))) {
    if (/兑换|换券|换一张|换个|兑个|想换|[兑换].*(?:饮品|电影|茶|礼品)/.test(t) && !/可以|能换|有哪些|有什么|怎么/.test(t) || previous === 'redeem' && (reward || index)) {
      return action('redeem', { item: reward || which(rewards) || (has(rewards, context.item) ? context.item : undefined) })
    }
    return just('points')
  }
  if (/能领|可以领|可领|能参加|可报名/.test(t) && /券|活动|优惠/.test(t)) return action('offers', { item: offer })
  if (/券包|我的.*券|已领|领过|有.*券|几张券|什么券|优惠券在哪/.test(t) && !/活动/.test(t)) return just('coupons')
  if (/报名|参加|参与|加入|领券|领取|拿券|领.*券|帮我领|领一下/.test(t) && !/可以|哪些|怎么|什么|已报名|报名了/.test(t)) {
    return action(/领|拿券/.test(t) ? 'claim' : 'join', { item: offer || which(offers) || (has(offers, context.item) ? context.item : undefined) })
  }
  if (/活动|优惠|福利|有什么折扣|羊毛/.test(t) || ((offer || index) && ['offers', 'join', 'claim'].includes(previous) && !query && !period)) {
    return action(draft && ['join','claim'].includes(draft.intent) ? draft.intent : 'offers', { item: offer || which(offers) })
  }
  if ((product || feeTopic) && !history && !period) {
    if (/多少|查|欠费|有没有|待缴|没交|缴费项目|要缴|要交|要付/.test(t)) return action('utilities', { item: product })
    return action('pay', { item: product })
  }
  if ((payment || /交了吧|缴了吧|帮我交|帮我缴|把它交|把它缴/.test(t)) && !history && !period) return action('pay', { item: product || (has(utilities, context.item) ? context.item : undefined) })
  if (previous === 'utilities' && /交了吧|缴了吧|帮我交|帮我缴|把它交|把它缴|付了吧|替我付/.test(t)) return action('pay', { item: context.item })
  if (/转账|转给|转钱|转款|转到|汇款|打款|打钱|转一|转(?:林晓|周宁|陈宇)|打给|转[零二两三四五六七八九十百千万\d]|给.+转|帮我转|我要转|转$/.test(t) && !history && !period && !/能转/.test(t) || (contact && amount !== undefined && /给|转/.test(t) && !history && !period)) {
    return action('transfer', { contact, amount })
  }
  if (/余额|资产|卡里|存款/.test(t) && !/账单|明细|交易|支出|消费|流水/.test(t)) return action(card === 'credit' ? 'credit' : 'balance')
  if (/余额|资产|多少钱|有钱|卡里|还剩|存款|还有多少|可用多少|有多少|有多钱|剩多少|家底|结余/.test(t) && !query && !period && !/花|消费|餐饮|交通|购物/.test(t)) return action('balance')
  if (/银行卡|我的卡|卡片|几张卡|哪些卡|绑定的卡|我的账户|账户信息|卡管理|储蓄卡|信用卡|卡号|账户详情/.test(t) && !history && !draft && !period) return action(card === 'credit' ? 'credit' : 'cards')

  if (draft && !history && !period && (card || index || contact || amount !== undefined || change || /都还|全额|全部|全款|最低/.test(t))) {
    if (draft.intent === 'transfer') return action('transfer', { contact: contact === undefined && !card ? index && contacts[index - 1] : contact, amount })
    if (draft.intent === 'pay') return action('pay', { item: product || (!card ? which(utilities) : undefined) })
    if (draft.intent === 'repay') return action('repay', { amount: /全部|全额|都还|全款/.test(t) ? 'full' : /最低/.test(t) ? 'minimum' : amount })
    return action(draft.intent, { amount })
  }
  const exact = /[\d一二两三四五六七八九十百千万]+(?:元|块)/.test(t) && amount > 0
  if (!period && !exact && (ids || /第.+笔|最近一笔|最后一笔|上一笔/.test(t)) && (/第.+笔|上一?笔|下一?笔|最近一笔|最后一笔|这笔|那笔|它是|在哪里付|用的哪张|哪张卡付|什么商户|怎么回事|详情|具体时间|几点|什么时候付|付给谁|哪一?笔/.test(t) || t === '明细' || /^(?:看看|看下|查下)?最大(?:的)?一?笔/.test(t))) {
    if (/最大/.test(t)) return { intent: 'detail', largest: true }
    return { intent: 'detail', index: /最后/.test(t) ? (ids?.length || 1) : /下一?笔/.test(t) ? (context.index || 1) + 1 : /上一?笔/.test(t) ? (context.index || 2) - 1 : index ?? context.index ?? 1 }
  }
  const both = /收入.{0,3}支出|支出.{0,3}收入|收支/.test(t)
  const flow = both ? undefined : /收入|入账|进账|转入|进了|到账|收了|赚了|工资/.test(t) ? 'in' : /支出|花|消费|开销|转出|付了|扣款|用掉|用了|花销/.test(t) ? 'out' : undefined
  const category = pick(labels, t)
  const keyword = contact || t.match(/海风咖啡|咖啡|地铁|出租车|电影|超市|山茶|书店|餐厅|电费|水费|燃气费|话费|酒店|利息|奖金|供电|水务|花店|灯塔/)?.[0]
  const compare = /对比上(?:个)?月|比上(?:个)?月|和上(?:个)?月比|跟上(?:个)?月比|两个月对比|环比|跟本月比|上月和本月|本月和上月/.test(t)
  if (query || compare || exact || period || flow || category || keyword || /查账(?!号|户)|收支|账本|交易|账目|流水|最大|分析|统计|钱去哪|钱都去哪|明细|最近一笔/.test(t) || (filter && (refer || card || change || /所有卡|全部卡/.test(t)))) {
    const follow = filter && !/全部账单|所有账单|不筛选|清空|重新|所有流水|最近的?交易/.test(t)
      && (refer || period || category || flow || change || card || /所有卡|全部卡|最大|分析|统计|明细/.test(t))
    // “那上个月呢” varies the date only; “本月消费多少” requests a
    // new total. A stale recipient, category, exact amount or card must
    // never silently turn an overall total into a narrow or empty one.
    const asksSpending = /消费|开销|花费|花销|花了?(?:多[少大]|几[百千万块元])/.test(t)
    const newScope = !/这些|这几笔|其中|上述|刚才|同样|只看|仅看|限定|还按/.test(t) &&
      (asksSpending || both || /花了|支出|收入|进账|钱都?去哪/.test(t) ||
       period && /流水|收支|账单/.test(t) && !category && !keyword)
    const f = !follow ? {} : newScope ? cleanSlots({ period: filter.period }) : { ...filter }
    if (category || keyword || /所有分类|全部类别/.test(t)) {
      delete f.keyword
      delete f.category
      delete f.amount
    }
    if (flow && flow !== f.flow) {
      delete f.category
      delete f.keyword
    }
    if (/所有卡|全部卡|信用卡还款/.test(t)) delete f.card
    if (period || compare || billCard && billCard !== 'credit' || !f.card) delete f.cycle
    if (both || /全部类型/.test(t)) delete f.flow
    if (/收支|全部类型|支出|收入|还款|转账|流水|账单/.test(t) || category) delete f.spending
    if (asksSpending && !category && !/还款|转账|汇款|支出/.test(t) && !both && flow !== 'in') {
      if (['转账','还款','工资'].includes(f.category)) {
        delete f.category
        delete f.keyword
        delete f.amount
      }
      f.spending = true
    }
    if (/最新|时间顺序/.test(t)) delete f.sort
    const rank = /最大|最高|最贵|哪.*笔.*最多|最多.*笔/.test(t)
    const stats = !rank && /分析|统计|占比|最多|去哪|花在哪|汇总|分类/.test(t) || previous === 'stats' && follow && !/明细|流水|账单/.test(t)
    return { ...f, intent: compare ? 'compare' : stats ? 'stats' : 'bills', ...cleanSlots({
      period, flow, category, keyword, card: billCard,
      amount: exact ? amount : undefined, sort: rank ? 'largest' : undefined,
    }) }
  }
  if (card) return action(previous === 'limits' ? 'limits' : card === 'credit' ? 'credit' : 'balance')
  return just('unknown')
}

// The optional classifier is untrusted. Only copy enums and finite values into a new intent.
export function modelIntent(raw) {
  const fallback = { intent: 'unknown' }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback
  const { intent, card, item, contact, amount, index, keyword, flow, period, sort, category } = raw
  if (!readIntents.includes(intent) && (!has(actions, intent) || intent === 'ticket')) return fallback
  const out = { intent }
  if (card != null) {
    if (!has(cards, card)) return fallback
    out.card = card
  }
  if (amount != null && ['bills', 'stats', 'transfer', 'repay', 'setLimit'].includes(intent)) {
    if (intent === 'repay' && ['full', 'minimum'].includes(amount)) out.amount = amount
    else if (!['string', 'number'].includes(typeof amount) || !(out.amount = cents(amount))) return fallback
  }
  if (intent === 'transfer' && contact != null) {
    if (!contacts.includes(contact)) return fallback
    out.contact = contact
  }
  if (intent === 'detail' && Number.isInteger(index) && index > 0) out.index = index
  if (item != null) {
    const dict = ['pay','utilities'].includes(intent) ? utilities : intent === 'redeem' ? rewards : offers
    if (!has(dict, item)) return fallback
    out.item = item
  }
  if (intent === 'bills' || intent === 'stats') {
    if (has(periods, period)) out.period = period
    if (categories.includes(category)) out.category = category
    if (['in', 'out'].includes(flow)) out.flow = flow
    if (sort === 'largest') out.sort = sort
    if (typeof keyword === 'string' && /^[\u4e00-\u9fa5a-zA-Z]{1,15}$/.test(keyword)) out.keyword = keyword
  }
  return out
}

export async function classify(resolveIntent, text, context, signal) {
  if (signal.aborted || isPrivate(text)) return { intent: 'unknown' }
  const { draft, filter } = context
  const { intent, card, item, contact, category, period } = { ...context, ...filter, ...draft }
  const safe = cleanSlots({ intent, card, item, contact, category, period })
  try {
    const cancelled = new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once: true }))
    const result = await Promise.race([cancelled, resolveIntent({ text, context: safe, signal })])
    return modelIntent(signal.aborted ? null : result)
  } catch { return { intent: 'unknown' } }
}
