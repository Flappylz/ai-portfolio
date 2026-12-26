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
    question: '第三题，两名后卫同时上抢。你会先稳住防线、向前突破，还是控制节奏？',
    choices: ['先稳住防线', '向前突破', '冷静控制节奏'],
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

export const footballLanes = [
  { id: 'team', matches: /队友|配合|传球|分球|协作|跑位|沟通|提醒补位|传中|横传|直塞|助攻/, label: '团队协作型', approach: '和队友配合' },
  { id: 'defense', matches: /回防|回房|盯防|盯人|协防|防守|稳住(?!节奏)|保护|回撤|守住|守好|回传|撤回|守比分|摆大巴/, label: '稳健防守型', approach: '优先防守' },
  { id: 'attack', matches: /射门|进攻|突破|反击|反抢|带球|直接打|前插|起脚|打门|打远角|打近角|过人|自己来|往前冲|继续压上|上去抢/, label: '主动进攻型', approach: '主动出击' },
  { id: 'pressure', matches: /冷静|不慌|控制节奏|扛住|坚持|保持节奏|抗压|稳住节奏|沉住气|调整心态|控制球权|控球|稳一稳/, label: '冷静决策型', approach: '先稳住节奏' },
];

function footballChoice(text) {
  // A rejected alternative such as “不传球，自己射门” is not the player's choice.
  return text.replace(/(?:不|没)(?:想|要|会|选|打算)?(?:自己|先|给队友|和队友)?(?:传球|分球|回防|射门|突破|进攻|防守|配合|反抢|带球|沟通)/g, '');
}

export function footballLane(text) {
  const choice = footballChoice(text);
  return footballLanes.find(lane => lane.matches.test(choice));
}

export function footballAction(input, round, spoken = false) {
  const compact = input.normalize('NFKC').replace(/\s+/g, '');
  const text = spoken ? compact.replace(/^(?:(?:嗯+|呃+|好[的啊]?|这个|那就|那么|那)[,。!]*)+/, '')
    .replace(/[,。!?.]+$/, '').replace(/回房(?!睡)/g, '回防') : compact;
  const ordinal = text.match(/^(?:我)?(?:就|会|想)?(?:选(?:择)?)?(?:第)?([123一二三abc])(?:个|项|号|个选项|选项)?[吧啊。!]*$/i);
  if (ordinal) {
    const index = '123一二三abc'.indexOf(ordinal[1].toLowerCase()) % 3;
    return { action: rounds[round]?.choices[index], ordinal: true };
  }
  // The live recognizer accepts 回房 as an ASR homophone. Typed input is literal.
  if (spoken) {
    if (/^(?:我|就|选择|先|直接|自己)*(?:传|传给他|传出去|传过去|把球传出去|把球给他|给他|传给空位)$/.test(text)) return { action: '传给队友' };
    if (/^(?:我|就|选择|先|直接|自己)*(?:射|打|射出去|射一脚|打一个)$/.test(text)) return { action: '自己射门' };
  }
  const positive = text.replace(/回房/g, ',')
    .replace(/(?:不|没|别)(?:想|要|会|选择?|打算|愿意)?(?:贸然)?(?:先|自己|主动|就地|向前)?(?:把球)?(?:传球?给队友|给队友传球|[和跟]队友(?:沟通|配合|商量)|稳住(?:比分|防线)|传球|分球|回防|射门|突破|进攻|防守|配合|反抢|带球|沟通|打门|起脚|回撤|回传|横传|控球)/g, ',')
    .replace(/(?:球队|队友)的?位置(?:比较|更)?好[时,]?|反击的?时(?:候)?/g, ',');
  // A question listing alternatives is not a choice. For a sequence the first move counts.
  const [first, ...other] = positive.split('还是');
  if ((footballLane(first) && other.some(item => footballLane(item))) || /什么意思|怎么选|选哪个|可不可以|应不应该|能不能|怎么做|吗[。!]*$|\?/.test(text)) {
    return { question: true };
  }
  if (/不知道|不确定|不清楚|或者|都可以|都行/.test(text)) return {};
  let move = positive.split(/然后|接着|再|,|。|(?=[和跟]队友)/).find(part => footballLane(part));
  if (!move) return {};
  // “后” separates moves in “回防后传球” but can also be part of “在后场回防”.
  for (const { index } of move.matchAll(/之?后/g)) {
    const before = move.slice(0, index);
    if (footballLane(before)) {
      move = before;
      break;
    }
  }
  return { action: move };
}
