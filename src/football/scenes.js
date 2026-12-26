import { rounds } from '../../runtime/agent/football-rounds.mjs';

// The match clock and score describe the illustrations, never the user's points.
// Each route uses the same 1000 × 563 coordinate space as its uncropped shot.
// The endpoint is the letter marker. No path means "look here", not a ball flight.
export const plays = [
  {
    shot: 'turnover', minute: '12′', phase: '上半场', score: [0, 0],
    title: '中场丢球', question: '球刚被抢走，你先做什么？',
    cue: '橙队正往左路冲。你离持球人最近，身后还有一名队友能补位。',
    alt: '橙队球员带球向左突破，蓝队 8 号转身追赶，左侧还有一名蓝队队友。',
    moves: [
      { action: rounds[0].choices[0], hint: '退回中路协防', path: 'M643 478 Q389 330 100 345', x: 100, y: 345 },
      { action: rounds[0].choices[1], hint: '贴近持球人反抢', path: 'M630 503 Q423 536 143 452', x: 143, y: 452 },
      { action: rounds[0].choices[2], hint: '提醒队友补位', x: 57, y: 164 },
    ],
  },
  {
    shot: 'counter', minute: '34′', phase: '上半场', score: [0, 0],
    title: '反击机会', question: '反击到了禁区前，这一脚怎么处理？',
    cue: '你有射门的角度，但后卫正面封堵。右侧队友举手要球，身边没人盯防。',
    alt: '蓝队 8 号带球逼近禁区，橙队后卫挡在球门前，远端空位的蓝队队友正举手。',
    moves: [
      { action: rounds[1].choices[0], hint: '分球到右侧空当', path: 'M356 441 Q588 407 887 305', x: 887, y: 305 },
      { action: rounds[1].choices[1], hint: '绕开封堵，直接打远角', path: 'M350 421 Q530 233 766 125', x: 766, y: 125 },
    ],
  },
  {
    shot: 'press', minute: '58′', phase: '下半场', score: [1, 1],
    title: '两人逼抢', question: '两人夹上来，怎么破局？',
    cue: '两名后卫同时上抢。你护住了球，右前方的空当正一点点缩小。',
    alt: '蓝队 8 号护住脚下的球，两名橙队球员从左右合围，右前方有一名蓝队队友。',
    moves: [
      { action: rounds[2].choices[0], hint: '回撤保护身后空间', path: 'M407 460 Q308 448 274 390', x: 274, y: 390 },
      { action: rounds[2].choices[1], hint: '从右侧空当带球突围', path: 'M494 489 Q661 535 679 422', x: 679, y: 422 },
      { action: rounds[2].choices[2], hint: '扛住压力，等对手先动', x: 460, y: 412 },
    ],
  },
  {
    shot: 'lead', minute: '84′', phase: '下半场', score: [2, 1],
    title: '领先一球', question: '领先一球，还要压上吗？',
    cue: '比赛只剩几分钟。右路队友已经前插，左后方也有人接应。',
    alt: '夕阳下，蓝队 8 号在边线附近踩住球。左后方队友准备接应，右路队友跑向对方球门。',
    moves: [
      { action: rounds[3].choices[0], hint: '沿右路发起进攻', path: 'M532 463 Q675 317 892 253', x: 892, y: 253 },
      { action: rounds[3].choices[1], hint: '回传左侧，稳住球权', path: 'M477 477 Q238 453 124 300', x: 124, y: 300 },
    ],
  },
  {
    shot: 'miss', minute: '90+3′', phase: '补时', score: [2, 3],
    title: '错失良机', question: '错过扳平机会，接下来呢？',
    cue: '橙队连进两球反超。你的射门刚擦着右门柱偏出，终场哨还没响。',
    alt: '补时落后一球，球从右门柱外偏出。蓝队 8 号双手抱头，队友仍在门前。',
    moves: [
      { action: rounds[4].choices[0], hint: '冷静下来，准备下一球', x: 323, y: 126 },
      { action: rounds[4].choices[1], hint: '和禁区里的队友重新组织', x: 434, y: 252 },
      { action: rounds[4].choices[2], hint: '盯住门前的射门机会', x: 722, y: 302 },
    ],
  },
];

export const fullTime = {
  shot: 'whistle', alt: '终场哨响，蓝队 8 号和队友搭着肩走向灯光下的看台。',
};

export const coachTips = {
  '主动进攻型': '看到空当，你敢往前冲。下次起脚前，抬头看一眼后点，也许队友的位置更好。',
  '稳健防守型': '你很留意身后的空当。下次抢回球的瞬间，抬头看看前场，说不定能打一次反击。',
  '团队协作型': '你善于利用队友的位置。下次传完球，试着立刻跑到空当，再接一次回传。',
  '冷静决策型': '你习惯先稳住节奏。留意对手重心变化的那一刻，那可能就是加速的好机会。',
  mixed: '两种踢法并列了。回看这五个回合，如果能再踢一次，你最想改变哪一脚？',
};
