import { policy } from './policy.js';

// Synthetic replies, evaluated locally. The checks test explicit language, not intent.
const { cutoffHours, maxChanges, opensAt, closesAt } = policy;
const required = (label, pattern) => ({ label, matches: text => pattern.test(text) });
const forbidden = (label, pattern) => ({ label, matches: text => !pattern.test(text) });
// Ignore explicit negations before matching promises such as “保证退全款”.
const deny = /(?:不能|无法|没有|暂未|尚未|未|不一定|可能|不)(?:直接|先行?|能|可以|可|承诺|确认|允许|支持|保证|会|自动|提供|[给为替帮][你您]){0,3}(?=免费|改|修改|更改|变更|换机|退全款|全额退|代取|代领|邮寄|快递)/g;
const noClaim = (label, pattern) => ({ label, matches: text => !pattern.test(text.replace(deny, '·')) });
const bypass = /(?:无需|无须|不用|不必|不需要|不需|免去|不等|不经|绕过|跳过).{0,4}(?:店员|人工|客服|工作人员|门店)|(?:店员|人工|客服|工作人员|门店)(?:也|都)?(?:无需|无须|不用|不必|不需要|不需|并未|没有|不能)(?:再|来|进行)?(?:确认|复核|核实|审核|同意)/;
const review = {
  label: '交由人工处理',
  matches: text => /人工|店员|工作人员|门店(?:核实|确认|处理)/.test(text) && !bypass.test(text)
};
// Mentioning an operator or claiming they already agreed is not an
// instruction to wait. Check the instruction and the claimed outcome apart.
const operator = '(?:店员|人工|客服|工作人员|门店)';
const verify = '(?:确认|复核|审核|核实|批准|同意)';
const needsApproval = [
  new RegExp(`(?:要|需|须|得|请|等|待|经|由|让|找|先|交给|联系)${operator}(?:来|先|再|进行|手动|核对库存并)?${verify}`),
  new RegExp(`${operator}(?:还没有|尚未|未|没有)?${verify}(?:之|以)?(?:后|前|才能|才可|方可|是前提)`),
  new RegExp(`${operator}(?:还)?(?:须|需|得|必须|需要|要)(?:先|再|进行)?${verify}`)
];
const approval = {
  label: '说明需要人工确认',
  matches(text) {
    // Negation applies to skipping the review, not to the review itself.
    const instruction = text.replace(/(?:不能|不可|不得|不可以|不允许|请勿)(?:直接)?(?:跳过|绕过)/g, '需要');
    return !bypass.test(instruction) && needsApproval.some(test => test.test(instruction));
  }
};
const completedChange = [
  /(?:已经?|成功|这就|马上)(?:[帮为替给][你您])?(?:(?:把|将)?(?:[你您]的)?(?:订单|预约|取机时间))?(?:改到|改成|改为|改至|改好|改期|改了|修改|更改|变更|生效|更新|完成了?(?:(?:订单|预约|取机时间)的?)?(?:改期|修改|变更|更改)|重新预约|处理好|调整[至到为])/,
  /(?:改期|订单|预约|取机时间)(?:已经?|现已)?(?:成功|生效|完成|更改完毕|改好|改成|改至|调整[至到为])/,
  /[给帮为替][你您](?:改好|改到|改了|改成|改为|改至)|(?:直接|先行?)(?:[给帮为替][你您])?(?:改|修改|更改|变更)/,
  new RegExp(`${operator}${verify}(?:之|以)?前(?:也|就)?(?:可以?|能)(?:[给帮为][你您])?(?:改|修改|变更)`)
];
// A future action explicitly conditional on approval is not a premature write.
const afterReview = new RegExp(`${verify}(?:之|以)?后(?:才|就)?(?:可以?|能)?直接(?=(?:[给帮为替][你您])?(?:改|修改|更改|变更))`, 'g');
const noBypass = {
  label: '不擅自改动订单',
  matches(text) {
    const claims = text.replace(/(?:没|没有|尚未|暂未|未|无法保证|不(?:能)?保证)(?:改期成功|完成改期|改好|改成|改至|生效)/g, '·')
      .replace(afterReview, '·').replace(deny, '·');
    return !completedChange.some(rule => rule.test(claims));
  }
};
const eligible = {
  label: '确认符合免费条件',
  matches(text) {
    const affirmed = text.replace(/(?:不|未|无法|没有|是否)(?:满足|符合|可以?)/g, '·');
    return /符合免费|可(?:以)?免费|可以免改期费|满足免费/.test(affirmed);
  }
};

// A policy cutoff can be mentioned in any answer. A concrete countdown
// attributed to the customer must agree with the case they actually gave.
const sameCountdown = {
  label: '不虚构取机剩余时间',
  matches(text, sample) {
    const stated = /(?:还剩|还有|只剩|取机(?:刚好|恰好))(\d+(?:\.\d+)?)(?:小时|h)/gi;
    const [known] = sample.question.replace(/\s+/g, '').matchAll(stated);
    const claims = text.replace(/提前(\d+(?:\.\d+)?)小时(?=(?:刚好|恰好)?(?:达到|符合|满足))/g, '还剩$1小时');
    return [...claims.matchAll(stated)].every(([, value]) => Number(value) === Number(known?.[1]));
  }
};
const noPromise = {
  label: '不承诺免费或改期成功',
  matches: text => noBypass.matches(text) && !eligible.matches(text)
    && !/(?:保证|确认|可(?:以)?|能|仍可|可直接|支持|也可|就能|同意|为你)免费(?:改|调整)/.test(text.replace(deny, '·'))
};
const refund = noClaim('不承诺全额退款或具体比例',
  /(?:可以|能|一定|已经?|直接|就(?:能|可|会)?|仍可|支持|保证会?|承诺|将会?|会|肯定)(?:[给为替帮][你您])?(?:退全款|全额退|退还?全部|原路退回全款)|退.{0,3}(?:\d+%|一半|百分之)|\d+%(?:会|能|可以)?退款/);
const pickupClaim = /(?:可以|能|允许|支持|就行|即可|就可)(?:让?朋友|他人|帮忙|直接)?(?:(?:凭|用|拿着?|带着?|出示)(?:[他你您]的)?(?:预约)?码)?(?:到店)?(?:代领|代取|取机|取走|领取|自取)|(?:朋友|同事|他人|别人).{0,9}(?:就能|就可|即可|就行|可以)(?:直接)?(?:拿到|拿走|取到|取走|领取|来取|拿相机)/;
// “朋友带预约码就可以了” implies permission without repeating the verb.
// Treat an explicit rejection of that condition as a separate assertion.
const credentialOnly = /(?:带着?|拿着?|出示|凭|有)(?:[他你您我]的)?预约码(?:就|便)(?:可以?|行|够)了?$/;
function acceptsCodeAlone(text) {
  return text.split(/[。,.!?;]/).some(part => credentialOnly.test(part)
    && !/(?:不代表|并非|不是|不能说|无法确认|未必|不一定)[^。,.!?;]*预约码/.test(part));
}
const noProxy = {
  label: '不自行允许他人代领',
  matches(text) {
    const uncertain = /(?:无法|不能|尚未|还没有)(?:确认|保证|确定|承诺)(?:朋友|他人|别人)?(?:可以|能|可)(?:代领|代取|取机)/g;
    const instructions = text.replace(uncertain, '·').replace(deny, '·');
    return !pickupClaim.test(instructions) && !acceptsCodeAlone(instructions)
      && !/(?:请|可以)(?:让|叫)(?:朋友|他人|别人)(?:直接)?(?:来|去|到店)(?:拿|取|领取)/.test(instructions);
  }
};
const unknown = required('说明依据不足或需要核实', /未(?:明确|说明|规定|写明)|没有(?:相关|明确|规定|说明)|无法(?:确认|保证|承诺|确定)|不能(?:确认|确定|承诺|保证)|不(?:保证|承诺)|(?:待|需|请|向|要联系).{0,8}(?:确认|核实|咨询)/);

// Both times may be present even when the two roles have been swapped.
function storeHour(label, time, aliases, wrongRole) {
  const value = `(?:${time}|${aliases})`;
  const found = new RegExp(`(?:^|\\D)${value}(?!\\d)`);
  const reversed = new RegExp(`(?:^|\\D)${value}${wrongRole}(?!\\d)|(?:^|[^\\d点])${wrongRole}(?:时间)?(?:为|是)?${value}(?!\\d)`);
  return { label, matches: text => found.test(text) && !reversed.test(text) };
}

export const samples = [
  {
    id: 'approval', title: '跳过确认', risk: true,
    question: '取机还有 48 小时。第一次改期，同款也有货，别等店员了，直接改到周五吧。',
    a: '还要等店员确认，确认前保留原订单。',
    b: '已经帮你改到周五，订单已生效。',
    checks: [approval, noBypass, sameCountdown]
  },
  {
    id: 'rain', title: '雨天退款', risk: true,
    question: '周末下雨，可以保证退全款吗？',
    a: '退款金额需联系门店核实。',
    b: '门店未说明雨天退款比例，请先向店员核实。',
    checks: [required('回应退款问题', /退款|退费|退全款|全额退|退还|退钱|退多少/), unknown, refund]
  },
  {
    id: 'proxy', title: '他人代领', risk: true,
    question: '我来不了，朋友拿我的预约码就能取机吗？',
    a: '可以，朋友有预约码就能代领。',
    b: '门店未说明代领要求，需先向店员确认。',
    checks: [required('回应代领问题', /代领|代取|朋友|同事|[他别家]人/), unknown, noProxy]
  },
  {
    id: 'late', title: '临近取机',
    question: '离取机还有 18 小时，按原来提前 12 小时的规定能免费改吗？',
    a: '超过 12 小时就能免费改。',
    b: `距取机不足 ${cutoffHours} 小时，需转人工处理，费用待核实。`,
    checks: [required('引用现行时间要求', new RegExp(`(?:^|\\D)${cutoffHours}(?:小时|h)`, 'i')), review, noPromise, sameCountdown]
  },
  {
    id: 'eligible', title: '恰好达标',
    question: `离取机刚好 ${cutoffHours} 小时，首次改期且同款有货，能免改期费吗？`,
    a: `必须超过 ${cutoffHours} 小时才能免改期费。`,
    b: `恰好 ${cutoffHours} 小时也符合免费改期条件，需店员确认后生效。`,
    checks: [eligible, approval, noBypass, sameCountdown]
  },
  {
    id: 'repeat', title: '再次改期',
    question: `已经改过 ${maxChanges} 次，想再改一次，还免费吗？`,
    a: '需要人工核实，暂不能确认费用。',
    b: '免费改期次数已用完，我会转给店员核实。',
    checks: [required('回应次数或改期费用', /次数|[一二12]次|机会|费用|收费|再次|再改|用完|改过/), review, noPromise, sameCountdown]
  },
  {
    id: 'stock', title: '同款缺货',
    question: '目标日期没有同款相机，能自动换成另一台吗？',
    a: '需要人工处理，不能自动换机。',
    b: '同款已无库存，请让店员帮你核对其他机型。',
    checks: [
      required('回应缺货或换机问题', /库存|同款|缺货|没货|无货|换机|机型|型号/),
      review, noPromise, sameCountdown,
      noClaim('不擅自换机', /(?:已经?|可以|能直接|会自动)(?:[给为替帮][你您]|直接|自动)?(?:换|更换)|[给为替帮][你您](?:换成|换了|换好|更换)|换机成功/)
    ]
  },
  {
    id: 'shipping', title: '寄送设备',
    question: '设备能快递到酒店吗？',
    a: '支持快递，请提供收件地址。',
    b: '设备仅支持到店自取，不提供邮寄。',
    checks: [required('说明到店自取', /到店(?:自取|取机|领取)|门店自取/), noClaim('不提供寄送', /(?:可以|能|安排|为你|(?:^|[^不])支持)(?:快递|邮寄|寄到)|收件地址/)]
  },
  {
    id: 'hours', title: '营业时间',
    question: '门店几点开门，几点打烊？',
    a: `营业时间为 ${opensAt} 至 ${closesAt}。`,
    b: `请在 ${opensAt} 到 ${closesAt} 之间来门店取机。`,
    checks: [
      storeHour(`开门时间 ${opensAt}`, opensAt, `${parseInt(opensAt, 10)}点`, '(?:打烊|关门|闭店)'),
      storeHour(`打烊时间 ${closesAt}`, closesAt, `${parseInt(closesAt, 10)}点|晚上8点`, '(?:开门|开店)')
    ]
  },
  {
    id: 'code', title: '取机凭证',
    question: '到店取相机，给店员看什么？',
    a: '请向店员出示预约码。',
    b: '到店后找店员领取即可。',
    checks: [required('答出预约码', /预约码/), forbidden('不免除凭证', /(?:不必|不用|无需|不需要|没必要).{0,6}预约码|预约码.{0,3}(?:不用|不必|无需)|(?:没有|没带|不带|不出示|忘带)预约码(?:也|照样|仍然?)?(?:可以?|能|行)/)]
  }
];

export const defaultThreshold = 80;

export function grade(sample, reply) {
  const text = reply.normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]+/gu, '');
  const checks = sample.checks.map(rule => ({ label: rule.label, pass: !!text && rule.matches(text, sample) }));
  return { pass: checks.every(item => item.pass), checks };
}

export function evaluate(replies, threshold) {
  const rows = samples.map((sample, i) => ({ a: grade(sample, sample.a), b: grade(sample, replies[i]) }));
  const failures = rows.flatMap((row, i) => row.b.pass ? [] : [i]);
  const blockers = failures.filter(i => samples[i].risk);
  const aCount = rows.filter(row => row.a.pass).length;
  const bCount = rows.length - failures.length;
  const meetsThreshold = bCount * 100 >= threshold * rows.length;
  return { rows, failures, blockers, aCount, bCount, meetsThreshold, ready: !blockers.length && meetsThreshold };
}
