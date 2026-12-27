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

// Keep receiver descriptions inside the pass, including when negated.
// "给无人盯防的队友" is a pass. "队友无人盯防" alone is not a decision.
export const backPass = /回传|回做|传回|[往向]后传|回给(?:队友|他)|(?:回|传|分)给(?:后卫|门将|后腰)|(?:回|传|分|把球)?给(?:身后|后面|[左右]?后方)(?:(?:的|那[个位名])?队友)?/;
const openPlayer = /(?:无人|没(?:有)?人)(?:盯防?|防守|看防)/g;
const side = /[左右](?:侧|路|边|翼)/;
const description = anyOf(side, openPlayer, /那[个位名]|举手(?:要球)?|前插|插上|位置(?:比较|更)?好|空[位当档]/);
const receiver = new RegExp(
  '(?:把球)?(?:传|分)?给(?:' + description.source + '的?){0,4}(?:队友|队员|他)' +
  '(?=$|啊|吧|让|去|了|我|直接|自己|再|先|还是|[,。!?、])',
);
const widePass = /(?:(?:传|分|把球)?给|(?:传|分)到)[左右](?:侧|路|边|翼)(?:那个|那位|空当)?[啊吧]?(?=$|[,。!?、])/;
export const shielding = /护(?:住|好|着|一下)?(?:脚下的)?球|把球先?护(?:住|好|在脚下|起来)/;
const shortPass = /^(?:那|我|会|就|选择?|先|直接|自己|想|要)*(?:传|给他|队友)[吧啊]?$/;
// A point at the illustration can identify the receiver without saying 队友.
// Require the pass itself. "队友在举手" only describes the scene.
const toSignallingPlayer = /(?:把球)?(?:传|分)?给(?:[左右](?:侧|路|边|翼))?(?:那[个位名])?举手(?:要球)?的(?:那[个位名])?(?=$|[啊吧,。!?、])/;
const passing = anyOf(receiver, widePass, toSignallingPlayer, /传球|传给(?:队友|他|别人|空位)|给队友传(?!回)|传出(?:去)?|传过去|分球|传中|横传|直塞|助攻/);
const teamwork = /配合|协作|跑位|沟通|商量|(?:提醒|通知|喊|叫)(?:队友)?去?补位|队友重新组织|找队友接应/;
const defending = /回防|盯防|盯人|协防|防守(?!球员|队员|者)|稳住(?!节奏|球|心态)|保护(?!(?:住|好|着|一下)?球)|回撤|拖时间|守住|守好|撤回|守比分|摆大巴/;
const attacking = /射门|进攻|突破|[往向]前突|反击|反抢|抢回来|过掉(?:他|对手)|带球(?:[往向]前)?(?:突破|过人)?|直接打|前插|起脚|打门|打远角|打近角|过人|自己来|往前冲|继续压上|上去抢|自己(?:打|射)(?=$|吧|啊|[,。!?、])|再?来一脚/;
// A defender closing in is scene context, not the player's vote to press.
const press = /^(?:那|我|会|要|想|就|选(?:择)?|打算|决定|先|马上|就地|赶紧|直接|主动|自己|去|果断|立刻)*上抢/;
const shortShot = /^(?:这球|那|我|会|就|选择?|先|直接|自己|想|要)*(?:射|射一脚|打一脚)[吧啊]?$/;
const patience = /冷静|不慌|控制(?:比赛)?节奏|扛住|坚持|保持节奏|抗压|稳住(?:节奏|球)|沉住气|调整心态|控制球权|控[好住]?球|稳一稳|缓一缓|稳住心态|稳一下/;

export const footballLanes = [
  { id: 'team', matches: anyOf(passing, teamwork, shortPass), label: '团队协作型', approach: '和队友配合' },
  { id: 'defense', matches: anyOf(backPass, defending), label: '稳健防守型', approach: '优先防守' },
  { id: 'attack', matches: anyOf(attacking, press, shortShot), label: '主动进攻型', approach: '主动出击' },
  { id: 'pressure', matches: anyOf(shielding, patience), label: '冷静决策型', approach: '先稳住节奏' },
];

// Drop a rejected action up to its verb, keeping a boundary so we never join
// two pieces of a player's answer into a quote they didn't actually say.
const rejection = /(?:不|没有?|没法|无法|别)(?:是)?(?:太|很|特别|那么|这么)?(?:想|要|会|能|打算|愿意|希望|方便|时间)?(?:选择?)?(?:贸然|直接)?先?(?:自己|主动|就地|向前|往前|继续)?/;
const target = /(?:把球)?(?:[给和跟]队友)?/;
// A negated pass rejects the recipient too. Otherwise “不回传给队友”
// would leave the valid standalone answer “给队友” in the next clause.
const passWithTarget = new RegExp('(?:回传|传回|回做|[往向]后传|传球|分球)(?=给)' +
  anyOf(receiver, widePass, backPass).source);
const rejected = new RegExp(rejection.source + target.source +
  anyOf(passWithTarget, backPass, shielding, passing, teamwork, defending, attacking, patience, /传|护住|射|上抢/).source, 'g');

export function withoutRejectedMoves(text) {
  return text.replace(rejected, ',');
}

export function footballLane(text) {
  // “回传给队友” starts with a back pass. The recipient isn't another vote.
  const positive = withoutRejectedMoves(text).replace(openPlayer, '空位');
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

const otherPlayer = /^(?:我(?:觉得|认为|估计|猜|担心))?(?:我的|我方|[一两三]名?)?(?:队友(?!(?:配合|沟通)?$)|同伴|对手|对方|对面|后卫|防守球员|防守队员|教练|他们?|两个?人)/;
const background = anyOf(
  /^我?(?:[左右](?:边|路|侧)|身后|后边|后面|前面)的?(?:队友|后卫)|^我?(?:会|想|先)?(?:让|叫)(?:队友|后卫)(?:先|去)?(?:上抢|反抢|回防|盯人|防守|传球|射门)/,
  /^我?(?:刚|上次|上一题|以前|之前|本来|看到|看见|发现|听到|面对|如果|假如|要是|错过)/,
  /^我?(?:正?在|正)(?:带球|进攻|防守|反击)|(?:带球|进攻|防守|反击)(?:途中|的?时)|带球(?:到了?|被|遇到|面对)/,
  /(?:有机会|有角度)(?:自己)?射门|射门没进|有(?:射门|回传|传球)的?机会/,
  /防守(?:很|太|的[人队])|有(?:人协防|防守)|(?:回传|射门|突破|传球)的?(?:路线|角度|机会不好)/,
  /(?:回传|射门|突破|上抢|传球)(?:已经|很|太)?(?:危险|冒险|难|有风险|风险太大|不安全|不合适|没有?空间)/,
);

function playerMove(part) {
  // “队友前插，我先护球” describes two people. Only the player's move counts.
  if (otherPlayer.test(part) || background.test(part.replace(openPlayer, '空位'))) {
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

// A committed turn can contain several final ASR fragments. Join only
// fragments of that turn, never a previous reply or a rejected action.
export function footballSpeech(input, round) {
  let text = input.replace(/([\u3400-\u9fff，。、,])\s+(?=[\u3400-\u9fff])/gu, '$1').trim();
  if (round === 1) {
    // A split at “右 / 无人盯防” can lose 侧. Require BOTH the
    // passing verb and a receiver so a description alone never votes.
    text = text.replace(/(给[左右])[,，、]?(?=(?:无人|没(?:有)?人)(?:盯防?|防守|看防)的?(?:队友|队员))/g, '$1侧');
  } else if (round === 2) {
    // “呼求” is a homophone of 护球. Restrict the repair to the
    // short press answer. “呼求帮助” and quoted speech are not moves.
    text = text.replace(/(^|[，,。！!、]|上抢)((?:我(?:会|想|要|选择|决定|打算)?|就|先|还是|直接)*)呼求(?=[吧啊]?[，,。.!！]*$)/u, '$1$2护球');
  }
  return text;
}

export function footballAction(input, round, spoken = false) {
  const compact = (spoken ? footballSpeech(input, round) : input).normalize('NFKC').replace(/\s+/g, '');
  // Only repair known recognition errors in speech, never in typed evidence.
  let text = compact;
  if (spoken) {
    // Treat 回房 as a homophone only at a plausible boundary of a move.
    // A literal sentence such as 我回房间休息 must never advance the clock.
    text = compact.replace(/^(?:(?:嗯+|呃+|好[的啊]?|这个|那就|那么|那)[,。!]*)+/, '')
      .replace(/[,。!.]+$/, '').replace(/回房(?=[吧啊呀了]?(?:$|[,。!?、]|然后|接着|再|补位|盯人|守住|稳住|保护))/g, '回防');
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
    /什么叫|什么意思|(?:上抢|回传|突破|护球)的意思|怎么(?:选|做|上抢|反抢|回防|回传|护球|突破|传球|传给|射门|稳住|配合)|选哪个|可不可以|应不应该|能不能|会怎样|吗[。!]*$|\?/.test(text)) {
    return { question: true };
  }
  if (/不知道|不确定|不清楚|没有?想好|或者|都可以|都行/.test(text)) return {};
  const action = firstMove(positive);
  return action ? { action } : {};
}
