// These are public demonstration rules. They never disclose account, fare, or live flight data.
const carrierRules = [
  {
    id: 'carrier.data_overage',
    matches: /(?:流量|数据).{0,14}(?:超出|超量|用完|用光|耗尽|超了)|(?:超出|超量).{0,8}(?:流量|数据)/,
    reply: '流量用完后，有的套餐按量收费，有的会先限速。具体怎么算，可以在运营商的官方应用里查看套餐详情。',
  },
  {
    id: 'carrier.bill_breakdown',
    matches: /^(?:查(?:一下)?)?(?:账单|话费)[。？?！!]?$|(?:账单|话费).{0,14}(?:明细|多扣|变贵|变多|怎么查|怎么这么|为什么)|(?:明细|超额费用).{0,10}(?:账单|话费)/,
    reply: '先打开运营商的官方应用，找到本月账单明细。套餐月费、套餐外费用和一次性扣费，哪一项跟上月不同？',
  },
  {
    id: 'carrier.broadband_offline',
    matches: /^(?:断网|断线|故障|掉线)[。？?！!]?$|宽带.{0,12}(?:坏了|断了|断网|断线|掉线|故障|连不上|上不了网|没网)|光猫.{0,10}(?:红灯|闪红|掉线)/,
    reply: '先别重置光猫。看看标着「光信号」的那盏灯，它亮的是红灯还是绿灯？',
  },
];

const requestLiveData = /(?:帮我|给我|现在|实时).{0,8}(?:办理|下单|退票|改签|查询订单)|(?:我的|这张|这班).{0,8}(?:订单号|票号|库存|余额)|人工客服|转人工|投诉|不对|你错了/;
const singleTopic = /另外|顺便|同时|还有一个|以及.{0,10}(?:退|改|账单|故障|托运)/;
const footballLanes = [
  { id: 'team', matches: /队友|配合|传球|分球|协作|跑位|沟通/, label: '团队协作型', approach: '和队友配合' },
  { id: 'defense', matches: /回防|回房|盯防|盯人|协防|防守|稳住|保护/, label: '稳健防守型', approach: '优先防守' },
  { id: 'attack', matches: /射门|进攻|突破|反击|反抢|带球|直接打|前插/, label: '主动进攻型', approach: '主动出击' },
  { id: 'pressure', matches: /冷静|不慌|控制节奏|扛住|坚持|保持节奏|抗压/, label: '冷静决策型', approach: '先稳住节奏' },
];
const questions = [
  '第一题，球刚被对手抢走，你会先回防、就地反抢，还是和队友沟通？',
  '第二题，反击时，你有机会射门，但队友的位置更好。你会传给队友，还是自己射门？',
  '第三题，对手压上来逼抢。你会先稳住防线、向前突破，还是控制节奏？',
  '第四题，比赛还剩几分钟，你们领先一球。你会继续进攻，还是稳住比分？',
  '第五题，刚才你错过了一次绝佳的射门机会。接下来你会怎么做？',
];
const consent = /^(?:(?:你好|您好)[，,。！!\s]*)?(?:好(?:啊|的|呀)?|可以|方便|愿意|开始吧|没问题|行)[。！!，,\s]*$/;
const refusal = /不方便|没有时间|不想答|不参加|不愿意|先挂了|下次再说/;

function footballChoice(text) {
  // A rejected alternative such as “不传球，自己射门” is not the player's choice.
  return text.replace(/(?:不|没)(?:想|要|会|选|打算)?(?:自己|先|给队友|和队友)?(?:传球|分球|回防|射门|突破|进攻|防守|配合|反抢|带球|沟通)/g, '');
}

function footballMatches(text) {
  const choice = footballChoice(text);
  return footballLanes.filter(lane => lane.matches.test(choice));
}

export function footballLane(text) {
  return footballMatches(text)[0];
}

// Respond to the move the player chose. Save generalisations for the final result.
function footballRecap(text, lane) {
  if (lane.id === 'team') {
    if (/传球|传给|分球/.test(text)) return '你把球传给了队友。';
    if (/沟通|商量/.test(text)) return '你会先跟队友商量。';
    return '你选择和队友配合。';
  }
  if (lane.id === 'defense') {
    if (/稳住比分/.test(text)) return '你想守住领先优势。';
    if (/回防|回房/.test(text)) return '你会马上回防。';
    return '你会先稳住防线。';
  }
  if (lane.id === 'attack') {
    if (/反抢/.test(text)) return '你想马上把球抢回来。';
    if (/射门|直接打/.test(text)) return '你会自己射门。';
    if (/突破/.test(text)) return '你选择带球突破。';
    return '你会主动进攻。';
  }
  return '你会先冷静下来，控制节奏。';
}

function footballReply(turns) {
  const latest = turns.at(-1)?.trim() || '';
  if (refusal.test(latest)) return { id: 'football.declined', text: '好，今天就到这里。下次有空再聊！' };
  const current = footballLane(latest);
  const answers = turns.map(footballLane).filter(Boolean);
  if (!current) {
    return !answers.length && consent.test(latest) ? { id: 'football.consent', text: questions[0] } : null;
  }
  if (answers.length < questions.length) {
    const matched = footballMatches(latest);
    const summary = matched.some((lane) => lane.id === 'team') && matched.some((lane) => lane.id === 'defense')
      ? '你会和队友一起防守。'
      : footballRecap(footballChoice(latest), current);
    return { id: 'football.round_' + answers.length, text: summary + questions[answers.length] };
  }
  if (answers.length === questions.length) {
    const counts = new Map(footballLanes.map((lane) => [lane.id, 0]));
    for (const lane of answers) counts.set(lane.id, counts.get(lane.id) + 1);
    const ranking = [...footballLanes].sort((a, b) => counts.get(b.id) - counts.get(a.id));
    const winner = ranking[0];
    if (counts.get(winner.id) === counts.get(ranking[1].id)) {
      return { id: 'football.result', text: `五道题里，你有 ${counts.get(winner.id)} 次选择${winner.approach}，也有 ${counts.get(ranking[1].id)} 次选择${ranking[1].approach}。你的球风属于「${winner.label}」和「${ranking[1].label}」的混合风格。` };
    }
    return { id: 'football.result', text: `五道题里，你有 ${counts.get(winner.id)} 次选择${winner.approach}。从这几次选择看，你的球风偏「${winner.label}」。` };
  }
  return null;
}

// The caller can pause after a greeting or a lead-in. Keep listening and
// let recognition continue rather than competing with the rest of the question.
export function isChineseLeadIn(text, language) {
  return /^zh(?:-|$)/i.test(language) && /^(?:你[好]|您好|请问|我想(?:问|咨询)(?:一下)?|您好我想问一下|那个|就是|嗯+|啊+)[。！？！？.!?，,\s]*$/.test(text.trim());
}

export function groundedReply({ scenario, language, turns }) {
  if (!/^zh(?:-|$)/i.test(language)) return null;
  const text = turns.at(-1)?.trim() || '';
  if (text.length < 2 || requestLiveData.test(text) || singleTopic.test(text)) return null;
  if (scenario === 'football') return footballReply(turns);
  const rules = scenario === 'carrier' ? carrierRules : [];
  const hits = rules.filter((rule) => rule.matches.test(text));
  return hits.length === 1 ? { id: hits[0].id, text: hits[0].reply } : null;
}

export function initialReplyText(scenario, language) {
  if (!/^zh(?:-|$)/i.test(language)) return null;
  if (scenario === 'carrier') return carrierRules[0].reply;
  if (scenario === 'football') return questions[0];
  return null;
}
