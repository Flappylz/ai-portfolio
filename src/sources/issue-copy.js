// These are reading guides, not transcripts. Match a line of the published
// conversation before offering a shortcut into the audio. A re-recording may
// move that line or omit it altogether.
const issues = {
  '2026-11-30': {
    title: '同事玩得开心，明天还会再来吗？',
    phrase: '先给同事玩不就好了',
    intro: '午饭前做出了一个能玩的小游戏，下午就能请同事试试。先别教他怎么玩，看看他能不能自己开一局。至于他明天还想不想玩，得等明天再看。'
  },
  '2026-12-01': {
    title: 'AI 加了个导出按钮，导出的表对吗？',
    phrase: '给内部工具加个导出按钮',
    intro: '假设 AI 花了十分钟就写完导出功能。先用一份知道答案的表试试，核对行数和金额。算工期时，别漏掉检查数据、改错和重试的时间。'
  },
  '2026-12-02': {
    title: '那些新建的数据库，后来还有人用吗？',
    phrase: '智能体在创建数据库',
    intro: '上周 AI 帮用户建了一批数据库。过了一周再看，有多少只在演示时打开过一次？又有多少每天都在处理真实业务？'
  },
  '2026-12-03': {
    title: '小团队该买模型服务，还是自己训练？',
    phrase: '按用量买模型服务',
    intro: '现成服务今天就能试，自己训练则要准备数据、测试效果，还得有人长期维护。挑一项团队常做的任务，比一比两种方案各要花多少钱、占用多少人力。'
  },
  '2026-12-05': {
    title: 'AI 参加了会议，散会后谁来跟进？',
    phrase: '机器人都能进会跟进任务',
    intro: '机器人把会议里的要求整理成了任务。先请它复述一遍，看看有没有漏掉负责人和完成时间。再跟一件任务到最后，看看同事还需要来回确认几次。'
  },
  '2026-12-07': {
    title: '半天能做完的功能，值得长期维护吗？',
    phrase: '客户正好要一个专属功能',
    intro: '客户上午提要求，工程师下午就能做完。答应之前，先问清楚客户这一次要解决什么，以后还会不会用。要是长期保留这个功能，谁来维护？'
  },
  '2026-12-08': {
    title: '一台显卡和每月的订阅费，该怎么比？',
    phrase: '只拿订阅费和显卡价比',
    intro: '一边按月付订阅费，一边要买设备、安排人维护。用同一件工作试两次，先看结果能不能用、要等多久，再算两种方案每月各要花多少。'
  },
  '2026-12-09': {
    title: 'AI 画好了图，为什么少了几条数据？',
    phrase: '你为什么把那几条数据排除了',
    intro: '周会上有人指着图表问，少掉的几条记录去了哪里？翻出原表和处理规则，看看每条记录为什么被删，放回去会不会改变结论。'
  },
  '2026-12-10': {
    title: '动画样片做好了，就能决定开拍吗？',
    phrase: '更快做出一段样片',
    intro: '有了样片，团队可以早点讨论风格和预算。决定开拍前，还得问清素材能不能用、创作者怎么署名、报酬怎么算。'
  },
  '2026-12-11': {
    title: '原型还不顺手，现在就请用户试吗？',
    phrase: '还不太顺手的原型',
    intro: '约一位目标用户，只给他一个明确的任务。先忍住别提示，看看他在哪一步停下来。比起一句「挺好的」，这个停顿更能告诉你下一步改哪里。'
  },
  '2026-12-12': {
    title: '几个报名页都能打开，怎么选？',
    phrase: '各做一个报名页面',
    intro: '假设 AI 做了几个报名页，每个都能正常打开。请几位用户各自试着报一次名，看看他们能否顺利提交、在哪一步犹豫。要是大家都看不懂同一栏的填写要求，先把那句话改清楚。'
  },
  '2026-12-14': {
    title: '客户想一键生成周报，先问什么？',
    phrase: '自动生成周报的按钮',
    intro: '客户觉得写周报太费时间，还是写了半天没人看？前一种情况可以找出最费时的步骤。后一种情况，不妨先问收件人拿到周报后要做什么决定。'
  },
  '2026-12-15': {
    title: '客服回得快，问题解决了吗？',
    phrase: '以前要两分钟才回',
    intro: '假设客服把首次回复从两分钟缩短到二十秒，顾客收到的却只是一句「已收到」。想知道顾客是否真的少等了，可以再看从提问到解决用了多久，同一个问题后来又问了几次。'
  }
};

export function issueGuide(week) {
  return Object.hasOwn(issues, week) ? issues[week] : undefined;
}

export function episodeTitle(data, topic, fallback = 'AI 中文晨报') {
  const chapter = data.chapters?.[0];
  const headline = chapter?.timing_mode && issueGuide(data.week)?.title;
  return data.title || headline || (chapter?.timing_mode !== 'estimated_source_segment' && topic) || fallback;
}

export function excerptStart(guide, lines, duration) {
  if (!guide || !Array.isArray(lines)) return null;
  const line = lines.find(item => typeof item?.text === 'string' && item.text.includes(guide.phrase));
  const t = line?.start_seconds;
  return Number.isFinite(t) && t >= 0 && t < duration ? t : null;
}
