import { policy } from './policy.js';

const { cutoffHours, maxChanges, opensAt, closesAt } = policy;
const oldHours = 12;
const limit = `${cutoffHours} 小时`;
const accepts = `每笔订单可申请 ${maxChanges} 次免费改期。申请时距取机至少 ${limit}，刚好 ${limit}也算。`;

// Search small, hand-indexed passages in the browser. A document's version is
// checked before it can be cited. The historical rule is for comparison only.
export const clauses = [
  { id: 'window', title: '免费改期', tags: ['change'], text: accepts },
  { id: 'check', title: '库存与确认', tags: ['change', 'approval'],
    text: '新时段须有同款相机可用。工作人员确认后，才能修改订单。' },
  { id: 'review', title: '人工复核', tags: ['change', 'approval'],
    text: `距取机不足 ${limit}、已改过 ${maxChanges} 次或同款无库存，均需转人工核实。` },
  { id: 'hours', title: '营业时间', tags: ['hours'],
    text: `门店营业时间为 ${opensAt} 至 ${closesAt}。` },
  { id: 'pickup', title: '取机方式', tags: ['pickup'],
    text: '相机仅限到店自取，取机时需出示预约码。' }
].map((clause, i) => ({ ...clause, number: String(i + 1).padStart(2, '0'), version: policy.version }));

const index = [...clauses, {
  id: 'archive', tags: ['change'], version: '1.0', title: '旧版改期条款',
  text: `距取机至少 ${oldHours} 小时可申请免费改期。`
}];

export const sampleQuestions = [
  '提前 18 小时还能免费改期吗？',
  '我的订单可以改期吗？',
  '下雨了，能全额退款吗？',
  '门店几点开？取机要带什么？'
];

const vocabulary = [
  ['change', /改期|改签|改约|修改预约|改预约|改到|改过|改几次|改动日期|改行程|免费改|改成.{1,5}取|改了.{0,2}次|第[二2]次改|再改一次|(?:改|换|调整|变更|推迟|更改)(?:一下|预约|取机)?(?:时间|日期)|(?:取机|预约)(?:时间)?(?:能|可以)?改/],
  ['approval', /同款|库存|有货|没货|无货|缺货|人工确认|自动生效|自动改/],
  ['hours', /营业|几点|开门|关门|开店|闭店|打烊|取机时间/],
  ['pickup', /自取|取机|取货|取相机|领相机|提货|提机|预约码|凭证|寄送|送上门|邮寄|寄到|配送|快递|送货|送到家/],
];

const pickupDetails = /营业|几点|开门|关门|开店|闭店|打烊|预约码|凭证|要带|要准备|取机方式|自取|寄送|邮寄|配送|快递|送货/;

// Parse a lead time, not a requested delay (e.g. 推迟两天). Where two
// different times or an approximation appear, ask rather than guessing.
function parseTiming(query, pendingChange) {
  const aboutPickup = (pendingChange || /预约|取机|改期/.test(query)) && !pickupDetails.test(query);
  const timing = query.replace('整天', '天').replace(/个小时/g, '小时')
    .replace(/(?:原来|以往|旧版|之前)(?:的)?(?:提前)?[\d一二三四五六七八九十]+小时(?:的)?规定/g, '');
  const units = [...timing.matchAll(/(\d+(?:\.\d+)?|[零一二两三四五六七八九十]+)(小时|天|h)/g)];
  const countdowns = units.filter(match => {
    // “提前一天取机” moves the pickup itself. “提前一天申请改期” dates the request.
    const before = timing.slice(0, match.index);
    const after = timing.slice(match.index + match[0].length);
    if (!aboutPickup) return true;
    if (/(?:往[前后][推挪]|推迟|延后|延期)$/.test(before)) return false;
    return !before.endsWith('提前') || (!/^(?:去)?取机/.test(after)
      && !/(?:取机|预约)(?:时间)?(?:想|要|能|可以)?提前$/.test(before));
  });
  const newDate = /(?:延期|延后|推迟)(?:到|至|吗|呢|[,.。!?]|$)|改成(?:今天|明天|后天|周[一二三四五六日天])/.test(timing);
  return {
    hours: leadTime(timing, countdowns),
    movesPickup: countdowns.length !== units.length || (aboutPickup && newDate),
    mentionsDuration: units.length > 0
  };
}

function leadTime(timing, units) {
  if (units.length !== 1 || /不到|不足|超过|少于|不满|接近|大约|左右|以内|以上|之内|半|分钟/.test(timing)) return;
  const [expression, value, unit] = units[0];
  const before = timing.slice(0, units[0].index);
  const after = timing.slice(units[0].index + expression.length);
  if (/(?:延|迟|挪|往后|推后|改期|改到|[\d百千万.-])$/.test(before)) return;
  if (before && !/(提前|还剩|还有|只剩|剩下|剩|刚好|恰好|正好|(?:离|距|距离)取机(?:有|仅有|还差)?|取机前)$/.test(before)
      && !/^(?:后|之后)?(?:去)?取机/.test(after)) return;
  const digit = char => '零一二三四五六七八九'.indexOf(char);
  const chinese = value.replace('两', '二').match(/^([一二三四五六七八九])?(十)?([一二三四五六七八九])?$/);
  let amount = Number(value);
  if (chinese?.[2]) amount = (digit(chinese[1]) > 0 ? digit(chinese[1]) : 1) * 10 + Math.max(0, digit(chinese[3]));
  else if (value.length === 1 && !Number.isFinite(amount)) amount = digit(value.replace('两', '二'));
  if (amount >= 0 && amount <= 999 && !/\.\d{3}/.test(value)) return Number((amount * (unit === '天' ? 24 : 1)).toFixed(2));
}

// A time clarification can include the customer's other constraints. Keep
// explicit new questions about pickup documents or store hours independent.
function followsTimePrompt(query, mentionsDuration) {
  if (pickupDetails.test(query)) return false;
  if (pastPickup(query)) return true;
  if (!mentionsDuration) return /(?:今天|明天|后天|分钟).{0,6}取机|取机.{0,8}(?:今天|明天|后天|分钟)/.test(query);
  return /取机|(?:小时|天|h)(?:左右|以内|半)?(?:了|呢|啊)?(?:$|[。!?.,]|第|能|可以|还|已经?|没)/.test(query);
}

// Do not turn a past pickup or a depleted allowance into an eligible
// request. The comparison buttons only model a change in lead time.
function pastPickup(query) {
  return /(?:小时|天|h)(?:之|以)?前(?:已经?|就)?(?:取机|取走|拿到相机)|(?:已经?|昨天|昨日|刚刚?)(?:到店)?(?:取机|取走|取了相机|拿到相机)|取机(?:时间)?(?:已经?|都)?(?:过去|过了|已过|过期|错过)|错过(?:了)?(?:原定)?取机/.test(query);
}

function usedChange(query) {
  const details = query.replace(/(?:还没|没|未|没有|从没|从未|不曾)(?:有)?(?:改过|改期(?:过|了)?|使用过|用过|用完|用尽|用光|耗尽)/g, '');
  // A requested single change is not evidence of a prior one.
  if (/(?:已经?|之前|上次|曾经)(?:免费)?改期[一1]次|改期(?:过|了)[一1]次/.test(details)) return true;
  return /改过|已改|第[二2]次|改了[一1]次|再次改期|再改一次|(?:次数|机会|额度|免费改期)(?:已经?|全|都|已经全部)?(?:使用完|用完|用光|用尽|耗尽|为[0零])|(?:使?用过|已经?使?用(?:过)?)[一1]次|没有(?:免费)?改期(?:次数|机会)/.test(details);
}

function noStock(query) {
  const details = query.replace(/(?:还没|没|未|没有|并非)(?:有)?(?:缺货|约满|订满|订完|租完|被订走|售罄)/g, '');
  return /无库存|没(?:有)?(?:同款)?库存|没货|无货|缺货|库存不足|租完|订满|约满|订完|被(?:人|别人|其他人)?(?:预订|订走|租走)|售罄|没有同款|库存(?:为|只有|剩下?|只剩下?|是|还有)?[0零](?!\d)/.test(details);
}

function result(outcome, title, text, citations = [], extra = {}) {
  return { outcome, title, text, citations, ...extra };
}

const unsupported = () => result('abstain', '手册没有覆盖这个问题',
  '找不到可以引用的条款。请向门店核实，或换个问题试试改期和取机规则。');

export function queryKnowledge(question, previous = null) {
  const query = String(question ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  if (!query) return result('clarify', '想查什么？', '可以问我免费改期的条件，或到店取机需要的凭证。');

  // An adjacent topic (e.g. pickup) must not stand in as evidence for a
  // narrower unsupported request (e.g. letting someone else pick up).
  if (/退款|退费|退钱|退订|退租|退回|全额退|退全款|退多少|取消|赔偿|退押/.test(query)) {
    return result('abstain', '没有退款依据', '手册未说明退款条件或比例。不能据此承诺退款，请向门店核实。');
  }
  if (/代取|代领|帮.{0,4}取|替.{0,3}取|(?:朋友|同事|家人|他人|别人|同学|同伴|室友).{0,15}(?:拿|取|领)|代办/.test(query)) {
    return result('abstain', '代领规则未说明', '手册没有说明他人能否代领。请先向门店核实。');
  }
  if (/押金|租金|赔付|维修|损坏|丢失|还机|归还|还相机|续租|违约|逾期|租期|还货|还款|地址|电话|证件|身份证|优惠券|优惠码|折扣|联系方式|营业执照|节假日|邮费|运费|改名|密码|改手机号|改名字|火车|机票|酒店改期|快递费|收件地址|取机码丢|找回|补办|忘带|加价|丢了|验证码|天气预报|出租价格|租赁价格|预约码.{0,4}(?:失效|过期|忘了|忘记|遗失|丢失|掉了|不见|找不到|怎么办)|报销|开票|支付凭证|春节|国庆|除夕|跨年|周[末一二三四五六日天].{0,4}(?:几点|开门|营业)|(?:我的|帮我查).{0,6}几点取机/.test(query)) {
    return unsupported();
  }

  const pendingChange = previous?.pending === 'hours';
  const { hours, movesPickup, mentionsDuration } = parseTiming(query, pendingChange);
  const continuation = pendingChange && followsTimePrompt(query, mentionsDuration);
  const topics = new Set(vocabulary.filter(([, pattern]) => pattern.test(query)).map(([key]) => key));
  if (movesPickup || continuation || (hours != null && /能改|可以改|想改/.test(query))) topics.add('change');
  const matches = index.filter(entry => entry.tags.some(tag => topics.has(tag)));
  const current = matches.filter(entry => entry.version === policy.version);
  const cite = (...ids) => current.filter(entry => ids.includes(entry.id));
  if (!current.length) return unsupported();

  if (topics.has('change')) {
    if (pastPickup(query)) {
      return result('handoff', '需要核实原预约状态',
        '手册只说明取机前的改期条件。已取机或原取机时间已过，请转人工核实原预约状态。', cite('window'));
    }
    const archive = matches.find(entry => entry.version !== policy.version);
    const note = hours >= oldHours && hours < cutoffHours
      ? `若沿用旧版，提前 ${hours} 小时会被误判为满足时限。`
      : `以现行手册的 ${limit} 为准。`;
    if (/改过几次|改过了?吗|改过没有|有没有改过|改期次数还剩|查.{0,4}改期记录/.test(query)) {
      return result('handoff', '请核对已用次数', `每笔订单可申请 ${maxChanges} 次免费改期。手册没有订单记录，请转人工查询。`, cite('window'), { archive, note });
    }
    const unknownStock = /(?:有货|库存|缺货)(?:了)?(?:吗|么)|有没有(?:货|库存|同款)|是否有(?:货|库存|同款)|查.{0,4}库存|库存还有(?![0零])|还有同款|哪天有货|(?:约满|订完|订满)(?:了)?吗/.test(query);
    const used = usedChange(query);
    const out = !unknownStock && noStock(query);
    const extra = { archive, note, hours, compareTime: !used && !out && !unknownStock };
    if (used || out || (hours != null && hours < cutoffHours)) {
      const reason = used ? `每笔订单只能申请 ${maxChanges} 次免费改期。`
        : out ? '新时段若没有同款库存，不能直接改期。'
        : `距取机还剩 ${hours} 小时，未达到提前 ${limit}的要求。`;
      const title = used ? '需核对改期次数' : out ? '需复核同款库存' : '未达到免费改期时限';
      return result('handoff', title, reason + '请转人工核实能否改期及费用。',
        cite(out && !used ? 'check' : 'window', 'review'), extra);
    }
    if (unknownStock) {
      return result('handoff', '请门店查验库存', '手册没有实时库存数据。请转人工核对同款相机和目标时段。', cite('check'), extra);
    }
    if (hours != null) {
      const timing = hours === cutoffHours ? '刚好达到改期时限' : '符合改期时限';
      return result('answer', '还要核对次数和库存', `提前 ${hours} 小时${timing}。若本单是首次改期且新时段有同款库存，就符合免费改期的申请条件。仍须由工作人员确认。`,
        cite('window', 'check'), extra);
    }
    if (/条件|规则|规定|提前多久|提前几|提前多少|改几次|改期次数|时限|截止|如何改期|怎么改期/.test(query)) {
      return result('answer', '免费改期的条件', accepts + '还要有同款库存，并经工作人员确认。', cite('window', 'check'), extra);
    }
    return result('clarify', '距离原定取机还有多久？', `免费改期至少要提前 ${limit}申请。请补充剩余小时数，再判断是否符合时限。`,
      cite('window'), { ...extra, pending: 'hours' });
  }

  if (topics.has('approval')) {
    return result('handoff', '库存需要门店确认',
      '改期需要同款库存。请转人工核对目标时段，不自动修改订单。', cite('check', 'review'));
  }
  const citations = cite('hours', 'pickup');
  return result('answer', topics.has('pickup') ? '到店取机' : '营业时间', citations.map(clause => clause.text).join(''), citations);
}
