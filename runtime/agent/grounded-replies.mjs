import { backPass, footballAction, footballLane, footballLanes, rounds, shielding, withoutRejectedMoves } from './football-rounds.mjs';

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
// ASR returns both "没问题" and "没有问题", sometimes split by punctuation.
function consents(word) {
  const yes = /^(?:好|行|可以|方便|愿意|有空|有时间|准备好了?|没(?:有)?(?:啥|什么)?问题|没事|没关系|没毛病|开[始踢](?:测试|答题)?|你问|您问|问我|问|来|来试试|试试|是的|对|当然|ok|yes)[呀啊吧呢了的]*$/i;
  let rest = word;
  for (let i = 0; i < 6; i++) {
    if (yes.test(rest)) return true;
    const next = rest.replace(/^(?:你好|您好|教练|嗯+|啊|那就|那|好|当然|现在|我|是的|对|完全|可以|方便|行|愿意|有空|随时|已经)(?:的|啊|吧|呀)?/, '');
    if (!next || rest === next) return false;
    rest = next;
  }
  return false;
}

const refusal = /不方便|没(?:有)?时间|没(?:有)?空(?!间|当|档|位|隙)|不想答|不参加|不愿意|先挂了|下次再说|改天再|不测了|不想测|不玩了|结束测试|退出测试|先到这里|先不(?:测|玩|答|参加)|别问了|^不了[吧啊]?[，。!！,]*$/;

// Respond to the move the player chose. Save generalisations for the final result.
function footballRecap(text, lane, round) {
  if (lane.id === 'team') {
    if (/传|分球|分到|给/.test(text)) return '你把球传给了队友。';
    if (/补位/.test(text)) return '你会提醒队友补位。';
    if (/沟通|商量/.test(text)) return '你会先跟队友商量。';
    return '你选择和队友配合。';
  }
  if (lane.id === 'defense') {
    if (backPass.test(text)) {
      const teammate = text.match(/给(?:了|身后的?)?(队友|后卫|门将|后腰)/)?.[1]
        || text.match(/队友|后卫|门将|后腰/)?.[0] || '后卫';
      return '你把球回传给了' + teammate + '。';
    }
    if (round === 3) return '你想先保住球权。';
    if (/稳住比分|拖时间/.test(text)) return '你想守住领先优势。';
    if (/回防|回房/.test(text)) return '你会马上回防。';
    return '你会先稳住防线。';
  }
  if (lane.id === 'attack') {
    if (/反抢|上抢|抢回来/.test(text)) return '你想马上把球抢回来。';
    if (/射|直接打|自己打|打一脚|来一脚/.test(text)) return '你会自己射门。';
    if (/突破|[往向]前突|过掉/.test(text)) return '你选择带球突破。';
    return '你会主动进攻。';
  }
  if (shielding.test(text)) return '你护住球，等对手先动。';
  return '你会先冷静下来，控制节奏。';
}

function footballReply(turns) {
  // Derive state from committed turns plus the current candidate. Recognition
  // retries and speculative TTS calls must not consume turns or change scores.
  const answers = [];
  let started = false, moved = false, latestMove = '', agreed = false, declined = false;
  for (const raw of turns) {
    const text = raw.trim().normalize('NFKC');
    if (!text) continue;
    const word = text.replace(/[。,.!?、\s]/g, '');
    moved = false;
    agreed = consents(word);
    // “不愿意回传” rejects a move. “不愿意参加” ends the test.
    if (refusal.test(withoutRejectedMoves(text))) {
      declined = true;
      continue;
    }
    if (answers.length === rounds.length || declined) continue;
    if (agreed) {
      started = true;
      continue;
    }
    const { action } = footballAction(text, answers.length, true);
    const lane = action && footballLane(action);
    if (!lane) continue;
    started = moved = true;
    latestMove = action;
    answers.push(lane);
  }
  if (declined) return { id: 'football.declined', text: '好，今天就到这里。下次有空再聊！' };
  if (!started) {
    return { id: 'football.invite', text: '我是教练 Leo。我们用五个场景测球风，想试试就说「开始吧」，不方便也没关系。' };
  }
  if (!answers.length && agreed) return { id: 'football.consent', text: rounds[0].question };
  if (answers.length < rounds.length) {
    const next = rounds[answers.length].question;
    if (!moved) {
      const prefix = /再说|重复|没听清|重来/.test(turns.at(-1)) ? '好，我再说一遍。' : '先不计分。选你最先会做的那个动作就好。';
      return { id: 'football.retry_' + (answers.length + 1), text: prefix + next };
    }
    const lane = answers.at(-1);
    const recap = lane.id === 'defense' && /回[防房].{0,6}[和跟]队友(?:沟通|商量)/.test(turns.at(-1))
      ? '你会先回防，再跟队友沟通。' : footballRecap(latestMove, lane, answers.length);
    return { id: 'football.round_' + answers.length, text: recap + next };
  }
  // The generative coach can discuss the result, but never award a sixth point.
  if (!moved) return null;
  const counts = new Map(footballLanes.map((lane) => [lane.id, 0]));
  for (const lane of answers) counts.set(lane.id, counts.get(lane.id) + 1);
  const ranking = [...footballLanes].sort((a, b) => counts.get(b.id) - counts.get(a.id));
  const winner = ranking[0];
  if (counts.get(winner.id) === counts.get(ranking[1].id)) {
    return { id: 'football.result', text: `五道题里，你有 ${counts.get(winner.id)} 次选择${winner.approach}，也有 ${counts.get(ranking[1].id)} 次选择${ranking[1].approach}。你的球风属于「${winner.label}」和「${ranking[1].label}」的混合风格。` };
  }
  return { id: 'football.result', text: `五道题里，你有 ${counts.get(winner.id)} 次选择${winner.approach}。从这几次选择看，你的球风偏「${winner.label}」。` };
}

// The caller can pause after a greeting or a lead-in. Keep listening and
// let recognition continue rather than competing with the rest of the question.
export function isChineseLeadIn(text, language) {
  return /^zh(?:-|$)/i.test(language) && /^(?:你[好]|您好|请问|我想(?:问|咨询)(?:一下)?|您好我想问一下|那个|就是|嗯+|啊+)[。！？！？.!?，,\s]*$/.test(text.trim());
}

export function groundedReply({ scenario, language, turns }) {
  if (!/^zh(?:-|$)/i.test(language)) return null;
  const text = turns.at(-1)?.trim() || '';
  if (scenario === 'football') return text && !isChineseLeadIn(text, language) ? footballReply(turns) : null;
  if (text.length < 2 || requestLiveData.test(text) || singleTopic.test(text)) return null;
  const rules = scenario === 'carrier' ? carrierRules : [];
  const hits = rules.filter((rule) => rule.matches.test(text));
  return hits.length === 1 ? { id: hits[0].id, text: hits[0].reply } : null;
}

export function initialReplyText(scenario, language) {
  if (!/^zh(?:-|$)/i.test(language)) return null;
  if (scenario === 'carrier') return carrierRules[0].reply;
  if (scenario === 'football') return rounds[0].question;
  return null;
}
