import { coachVoice } from '../coach-audio.js';
import { podcastName, productNames } from './product-names.js';

const footballAvatar = {
  image: 'assets/avatars/football-leo.webp',
  speakingImage: 'assets/avatars/football-leo-speaking.webp',
  roleCode: 'LEO / 03',
  shortRole: '足球教练',
  alt: 'Leo，球风测验里的足球教练',
  accent: 'amber',
  signal: '五道题 · 球场选择 · 球风报告',
};

export const apps = [
  {
    id: 'ai-sources',
    invitation: '听每日晨报，或自选话题生成双人播客。',
    capability: '播客设计与内容核查',
    context: '听众可以自己出题，也可以听每日 AI 晨报，回看节目提到的视频。',
    responsibility: '我把自由选题和每日晨报分开设计。听众能为自己的播客选声音，也能在晨报里核对消息出处。',
    question: '在晨报里听到一个观点，怎么找到嘉宾的原话？',
    access: 'listen',
    productTitle: podcastName,
    value: '选个话题听两位主播聊聊。听晨报时，还能回到 YouTube 或哔哩哔哩看原视频。',
    result: '双人播客',
    type: 'PODCAST',
    number: '01',
    title: podcastName,
    label: podcastName,
    route: '#/apps/ai-sources',
    caseRoute: '#/projects/ai-sources',
    description: '输入一个问题，生成可以下载的双人播客。也可以按日期听晨报、读讲稿、回看视频。',
    tags: ['主题播客', '双人对话', '来源核验'],
    caseStudy: {
      problem: '听众在路上听到一个有意思的观点，到家后想看嘉宾当时怎么说。光靠记住的几句话，往往找不到原视频。',
      decision: '晨报保留了每条视频的标题、频道和链接。听众可以按话题跳到相应章节，再展开「原始来源」查看视频。自己出题生成的对话另设入口，提醒听众核实重要信息。',
      tradeoff: '有段视频的标题说，写代码并不是软件开发里最难的事。简介没说什么最难，我就把这个问题留给听众，附上原视频，让他们自己找答案。',
      resultTitle: '本期记录',
      result: '2026 年 12 月 15 日的晨报收录了 12 条更新，其中 8 条是上期没有的。节目分成 6 章，两位主播共发言 29 次，每段发言都有同步字幕。'
    }
  },
  {
    id: 'companion',
    invitation: '请小关当面试官，随时插话换题。',
    capability: '数字人对话设计',
    context: '小关是一位原创 AI 数字人。你可以打字或开麦跟她聊天，也可以请她当面试官。',
    responsibility: '我设计了插话和挂断时的交互。小关的口型跟着声音变，用户能看出她什么时候停下来听。',
    question: '我说「换个问题」时，小关能停下来听我说吗？',
    access: 'companion',
    productTitle: productNames.companion,
    value: '请小关当面试官，试着在她提问时插一句话。',
    result: '可打断的语音对话',
    type: 'COMPANION',
    caseRoute: '#/projects/companion',
    number: '02',
    title: productNames.companion,
    label: productNames.companion,
    description: '打字或开麦，小关会用语音回答。想先看看她的表情，可以直接点「笑一笑」。',
    tags: ['语音对话', '中途打断', '口型同步'],
    route: '#/apps/companion',
    accent: 'rose',
    companion: true,
    caseStudy: {
      problem: '练面试时，你刚想补充一句，小关已经开始问下一题了。要是声音停了，嘴还在动，你会犹豫该不该继续说。',
      decision: '把发言的主动权交给用户。小关说话时，用户可以插话，也可以发一条新消息打断她。声音停下来，嘴唇就随之合上。',
      tradeoff: '为了让小关随时能停下，我把动作提前做好，等回复的声音到了，再由浏览器配上口型。代价是她只能做准备好的动作，无法按要求临时表演。',
      result: '一次通话测试中，发出打断指令 325 毫秒后，上一段声音停止。随后我把话题从缓解紧张换成给猫取名，小关问起了猫的毛色。这个数字测的是接收到的音轨，不包含扬声器延迟。'
    }
  },
  {
    id: 'football',
    invitation: '回答教练的五道题，测测你的球风。',
    capability: '多轮对话设计',
    context: '教练用五个比赛场景提问，最后结合你的选择解读踢球风格。',
    responsibility: '我把五个临场决定做成一场比赛。点选或说出动作，确认后就能看到自己怎样跑位、传球或射门。回放只用来看那一脚，不会多加一分。',
    question: '球迷一口气说了两种踢法，教练该记哪一种？',
    access: 'call',
    productTitle: productNames.football,
    value: '和教练聊五个球场上的选择，看看哪些回答最能体现你的踢球风格。',
    result: '五道球场问答',
    type: 'OUTBOUND',
    avatar: footballAvatar,
    caseRoute: '#/projects/football',
    number: '03',
    title: productNames.football,
    label: productNames.football,
    description: '聊聊五个球场上的选择，看看你的球风。文字版可以改选，也能提前退出。',
    tags: ['多轮问答', '进度', '结果解释'],
    callRoute: '#/apps/voice?scenario=football',
    route: '#/apps/voice?scenario=football&mode=text',
    accent: 'orange',
    caseStudy: {
      problem: '教练问丢球后会先做什么，球迷说「我会先回防，也会跟队友商量」。如果两个动作都计分，这一题对结果的影响就比其他题大。',
      decision: '文字版只记球迷先做的动作。「先回防，再找队友配合」算回防。「回防还是跟队友商量？」没有明确选择，教练会再问一次。选错了可以改，不会重复计分。',
      tradeoff: '只选一个动作会丢掉一些细节。为了让球迷看懂结果，报告会说明哪些选择影响了判断。同分时可以同时保留几种倾向。',
      result: '五道题共有 108 种选法。我把每种结果的五道题轮流改了一遍，核对改选后的得分，并检查其余四题有没有被误改。',
    },
  },
  {
    id: 'bank',
    invitation: '让客服查一笔消费，再试试模拟转账。',
    capability: '对话式银行服务设计',
    context: '岚湾银行是一家虚构银行。你可以向客服查询余额、样例账单和优惠活动，也可以给样例联系人模拟转账。全程不涉及真实资金。',
    responsibility: '我把查询和办理分开设计。查账可以直接出结果，转账必须由用户确认，越权请求要明确拒绝。',
    question: '说完「给林晓转 200 元」，客服该做什么？',
    access: 'bank',
    productTitle: productNames.bank,
    value: '用对话查收支和活动，在卡片上核对转账信息，再决定是否确认。',
    result: '可核对的模拟回执',
    type: 'BANK',
    number: '04',
    title: productNames.bank,
    label: productNames.bank,
    route: '#/apps/bank',
    caseRoute: '#/projects/bank',
    description: '查一笔消费，追问明细，再试着修改或取消模拟转账。请勿输入真实账户信息。',
    tags: ['意图识别', '卡片交互', '转账确认'],
    caseStudy: {
      problem: '用户习惯在对话里边说边改。刚说完「转 200 元」，随时可能补一句「改成 20」。如果客服听到金额就执行，用户连核对收款人的机会都没有。',
      decision: '收款人、付款卡和金额放在同一张卡上。改口后，旧卡片停止受理，新卡片显示改过的金额。点「核对信息」还能返回修改。只有用户点「确认办理」，模拟账户才会扣款。',
      tradeoff: '转账多问一次会慢一点，但能防止用户误点旧金额。我把这一步留给会改变账户状态的操作。查余额、看账单或查活动时直接展示结果。',
      resultTitle: '模拟验证结果',
      result: '我把 200 元改成 20 元，再用旧卡片的编号确认，余额没有变化。确认新金额后，模拟账户扣了 20 元。重复提交同一笔请求，账单只多了一笔支出，回执也只有一张。'
    }
  }
];

export const companionProject = apps.find(item => item.id === 'companion');

export const voiceScenarios = [
  {
    id: 'football',
    title: productNames.football,
    direction: 'outbound',
    defaultVoice: coachVoice.name,
    defaultVoiceId: coachVoice.id,
    defaultVoiceName: coachVoice.name,
    voiceGender: 'male',
    subtitle: '五个比赛场景，一份球风报告',
    agentName: 'Leo · 足球教练',
    speakerName: 'Leo',
    agentRole: '球风测验教练',
    avatar: footballAvatar,
    welcome: '嗨，我是 Leo。想聊聊你在球场上会怎么选吗？一共五道题，随时可以停。现在方便吗？',
    accent: 'orange',
    prompt: '我想先回防。',
    workflow: ['询问是否方便', '逐题提问', '记录选择', '统计五次选择', '解读球风'],
    knowledge: [['球场选择', '根据五次选择，看看你更偏向进攻、协作、防守，还是冷静地判断局势'], ['球风报告', '结合你的选择解释结果，同分时保留几种倾向'], ['提前结束', '可以拒接或中途退出。没答完五道题，就不生成报告']],
    examples: ['我想先回防', '我会传给队友', '今天先不测了'],
  }
];

// The course has its own navigation and progress, outside the work directory.
export const course = {
  id: 'builder',
  invitation: '同一句话再发一遍，这次会更便宜吗？',
  capability: 'AI 产品实验设计',
  context: '我把《Builder Lab · 两周 AI 实战课》改编为 10 堂互动课。学员先做实验，再用随堂题检查自己能否解释结果。',
  responsibility: '我把「重复保存」拆成三种情况，让学员对照任务编号，判断系统该重试、报错，还是新建任务。',
  question: '网络卡住了，再点一次保存，怎么避免生成两条任务？',
  access: 'practice',
  productTitle: productNames.builder,
  value: '在浏览器里动手试试缓存、工具调用和任务重试。',
  result: '10 堂课和 30 道随堂题',
  type: 'COURSE',
  title: productNames.builder,
  label: productNames.builder,
  route: '#/course',
  description: '回放一次模型调用，看看哪些输入命中了缓存。再试着重复保存任务，检查有没有多写一条。',
  tags: ['动手实验', '模型缓存', '任务去重'],
  caseStudy: {
    problem: '点了保存，页面没给回音。用户想再试一次，可第一条任务也许已经写进去了。要是只按标题去重，用户又没法主动建两条同名任务。',
    decision: '我让学员先用原来的请求重试，再改个标题重试，最后主动新建同名任务。每一步都能对照任务编号和条数，看出系统如何区分这三种意图。',
    tradeoff: '把实验放在浏览器里，每个人都能重复操作，不用申请密钥。这样能看懂去重规则，但要验证两台设备同时提交时会发生什么，还得接入真实数据库。',
    result: '用同一组 15 次模拟提交做对照，其中 5 次是重试。每次都新建会得到 15 条任务，按请求编号去重后剩 10 条。换个编号再建同名任务，系统仍然接受。'
  }
};
