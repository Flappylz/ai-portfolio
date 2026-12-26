// One order for the live coach, text choices, illustrations and ordinal answers.
// This module also runs in the standalone voice service, without the browser.
export const rounds = [
  {
    question: '第一题，球刚被对手抢走，你会先回防、就地反抢，还是和队友沟通？',
    choices: ['先回防', '就地反抢', '和队友沟通'],
  },
  {
    question: '第二题，反击时，你有机会射门，但队友的位置更好。你会传给队友，还是自己射门？',
    choices: ['传给队友', '自己射门'],
  },
  {
    question: '第三题，两名后卫同时上抢。你会先回传、向前突破，还是护住球等机会？',
    choices: ['先回传', '向前突破', '护球等机会'],
  },
  {
    question: '第四题，比赛还剩几分钟，你们领先一球。你会继续进攻，还是稳住比分？',
    choices: ['主动进攻', '稳住比分'],
  },
  {
    question: '第五题，补时阶段，你刚错过一次扳平的机会。你会保持冷静、找队友配合，还是继续寻找射门机会？',
    choices: ['保持冷静', '和队友配合', '继续寻找射门机会'],
  },
];

function anyOf(...patterns) {
  return new RegExp('(?:' + patterns.map(pattern => pattern.source).join('|') + ')');
}

export const backPass = /回传|回做|传回|[往向]后传|回给(?:队友|他)|(?:回|传)给(?:后卫|门将|后腰|身后)/;
export const shielding = /护(?:住|好|着|一下)?(?:脚下的)?球|把球先?护(?:住|好|在脚下|起来)/;
const shortPass = /^(?:那|我|会|就|选择?|先|直接|自己|想|要)*(?:传|给他|队友)[吧啊]?$/;
const passing = /传球|传给(?:队友|他|别人|空位)|给队友传(?!回)|把球给(?:队友|他)|传出(?:去)?|传过去|分球|传中|横传|直塞|助攻/;
const teamwork = /配合|协作|跑位|沟通|商量|提醒(?:队友)?补位|队友重新组织|找队友接应/;
const defending = /回防|盯防|盯人|协防|防守(?!球员|队员|者)|稳住(?!节奏|球)|保护(?!(?:住|好|着|一下)?球)|回撤|守住|守好|撤回|守比分|摆大巴/;
const attacking = /射门|进攻|突破|[往向]前突|反击|反抢|带球(?:[往向]前)?(?:突破|过人)?|直接打|前插|起脚|打门|打远角|打近角|过人|自己来|往前冲|继续压上|上去抢/;
const patience = /冷静|不慌|控制(?:比赛)?节奏|扛住|坚持|保持节奏|抗压|稳住(?:节奏|球)|沉住气|调整心态|控制球权|控[好住]?球|稳一稳/;

export const footballLanes = [
  { id: 'team', matches: anyOf(passing, teamwork, shortPass), label: '团队协作型', approach: '和队友配合' },
  { id: 'defense', matches: anyOf(backPass, defending), label: '稳健防守型', approach: '优先防守' },
  { id: 'attack', matches: attacking, label: '主动进攻型', approach: '主动出击' },
  { id: 'pressure', matches: anyOf(shielding, patience), label: '冷静决策型', approach: '先稳住节奏' },
];

// Drop a rejected action up to its verb, keeping a boundary so we never join
// two pieces of a player's answer into a quote they didn't actually say.
const rejection = /(?:不|没有?|没法|无法|别)(?:是|想|要|会|能|打算|愿意|希望|方便|时间)?(?:选择?)?(?:贸然|直接)?先?(?:自己|主动|就地|向前|往前|继续)?/;
const target = /(?:把球)?(?:[给和跟]队友)?/;
const rejected = new RegExp(rejection.source + target.source +
  anyOf(backPass, shielding, passing, teamwork, defending, attacking, patience, /传|护住/).source, 'g');

export function withoutRejectedMoves(text) {
  return text.replace(rejected, ',');
}

export function footballLane(text) {
  // “回传给队友” starts with a back pass. The recipient isn't another vote.
  const positive = withoutRejectedMoves(text);
  let first, offset = Infinity;
  for (const lane of footballLanes) {
    const at = positive.search(lane.matches);
    if (at >= 0 && at < offset) {
      first = lane;
      offset = at;
    }
  }
  return first;
}

const otherPlayer = /^(?:我的|我方|[一两三]名?)?(?:队友(?!(?:配合|沟通)?$)|同伴|对手|对方|对面|后卫|教练|他们|两人)/;
const background = anyOf(
  /^我?(?:刚|上次|上一题|以前|之前|本来|看到|看见|发现|听到|面对|如果|假如|要是|错过)/,
  /^我?(?:正?在|正)(?:带球|进攻|防守|反击)|(?:带球|进攻|防守|反击)(?:途中|的?时)|带球(?:到了?|被|遇到|面对)/,
  /(?:有机会|有角度)(?:自己)?射门|射门没进|有(?:射门|回传|传球)的?机会/,
  /防守(?:很|太|的[人队])|有(?:人协防|防守)|(?:回传|射门|突破|传球)的?(?:路线|角度|机会不好)/,
  /(?:回传|射门|突破|传球)(?:已经|很|太)?(?:危险|冒险|难|有风险|风险太大|不安全|不合适|没有?空间)/,
);

function playerMove(part) {
  // “队友前插，我先护球” describes two people. Only the player's move counts.
  if (otherPlayer.test(part) || background.test(part)) {
    const decision = part.match(/我(?:会|想|要|先|选|就|决定|直接|打算|还是|把)|[时就]先/);
    if (!decision?.index || /[让叫要喊]/.test(part[decision.index - 1])) return;
    part = part.slice(decision.index + (decision[0].startsWith('我') ? 0 : 1));
  }
  if (!footballLane(part)) return;
  // “后” separates two moves, but is part of the recipient in “回传给后卫”.
  for (const match of part.matchAll(/之?后(?!卫|腰|场|方|点|面|边)/g)) {
    const before = part.slice(0, match.index);
    const after = part.slice(match.index + match[0].length);
    if (!before.endsWith('身') && footballLane(before) && footballLane(after)) return before;
  }
  return part;
}

function firstMove(text) {
  for (const part of text.split(/然后|接着|再|[,。;!、]|(?=[和跟]队友)/)) {
    const action = playerMove(part);
    if (action) return action;
  }
}

export function footballAction(input, round, spoken = false) {
  const compact = input.normalize('NFKC').replace(/\s+/g, '');
  // Only repair known recognition errors in speech, never in typed evidence.
  let text = compact;
  if (spoken) {
    text = compact.replace(/^(?:(?:嗯+|呃+|好[的啊]?|这个|那就|那么|那)[,。!]*)+/, '')
      .replace(/[,。!.]+$/, '').replace(/回房(?!睡)/g, '回防');
    if (round === 2) {
      text = text.replace(/回船(?=$|给|吧|再|[,。])/, '回传').replace(/互助球/, '护住球');
    }
    if (shortPass.test(text) || /^(?:我|就|选择|先|直接|自己)*(?:传给他|传出去|传过去|把球传出去|把球给他|传给空位)$/.test(text)) {
      return { action: '传给队友' };
    }
    if (/^(?:我|就|选择|先|直接|自己)*(?:射|打|射出去|射一脚|打一个)$/.test(text)) return { action: '自己射门' };
  }
  const ordinal = text.match(/^(?:我)?(?:就|会|想)?(?:选(?:择)?)?(?:第)?([123一二三abc])(?:个|项|号|个选项|选项)?[吧啊。!]*$/i);
  if (ordinal) {
    const index = '123一二三abc'.indexOf(ordinal[1].toLowerCase()) % 3;
    return { action: rounds[round]?.choices[index], ordinal: true };
  }
  const positive = withoutRejectedMoves(text)
    .replace(/(?:球队|队友)的?位置(?:比较|更)?好[时,]?|反击的?时(?:候)?/g, ',');
  const [first, ...other] = positive.split('还是');
  if ((other.length && firstMove(first) && other.some(firstMove)) ||
    /什么叫|什么意思|(?:回传|突破|护球)的意思|怎么(?:选|做|回传|护球|突破)|选哪个|可不可以|应不应该|能不能|会怎样|吗[。!]*$|\?/.test(text)) {
    return { question: true };
  }
  if (/不知道|不确定|不清楚|没有?想好|或者|都可以|都行/.test(text)) return {};
  const action = firstMove(positive);
  return action ? { action } : {};
}
