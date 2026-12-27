import { apps } from './projects.js';

// The launch page needs the questions, not the full case notes or experiments.
// Descriptive question IDs keep bookmarks stable as a series is edited.
const contents = {
  'ai-sources': [
    ['source', '视频简介没给出答案，AI 主播能讲到哪一步？'],
    ['coverage', '登记了 23 个来源，为什么只读到 12 个？'],
    ['freshness', '昨天讲过的消息，今天还值得再讲吗？'],
    ['dialogue', '两个声音轮流念稿，为什么听着像独白？'],
    ['sound', '音量达标了，为什么人声还是不自然？'],
    ['timing', '重录一句话，后面的字幕会跟着错吗？'],
    ['retry', '节目生成了却播不出来，还要再扣一次额度吗？'],
    ['return', '听众跳过一半节目，算一次失败吗？'],
  ],
  companion: [
    ['quality', '数字人通话质量怎么评？每秒 45 帧够吗？'],
    ['appearance', '更漂亮的脸和更自然的表情，怎么选？'],
    ['lips', '怎么分辨是口型做错了，还是声音来晚了？'],
    ['turn', '用户说了一声「嗯」，小关该停下来吗？'],
    ['interrupt', '声音已经停了，为什么还要检查下一句话？'],
    ['latency', '从点下接通到能开口聊，哪一段最值得提速？'],
    ['device', '手机带不动高清画面，先牺牲什么？'],
    ['practice', '模拟面试里，怎样判断数字人值得保留？'],
  ],
  football: [
    ['vote', '「不回防，先反抢」，教练该给哪种球风加分？'],
    ['consent', '开口说了六次，怎么知道只答了五道题？'],
    ['speech', '听成「回房」，这一题该直接算回防吗？'],
    ['scene', '玩家说完「传球」，什么时候该播动画？'],
    ['bias', '同一场反击，为什么看图和听题会选得不一样？'],
    ['edit', '改一次答案，怎么确认只动了一道题？'],
    ['tie', '进攻和协作同分，报告该给一个结论吗？'],
    ['validity', '总是测出进攻型，是玩家爱进攻，还是题目偏了？'],
  ],
  bank: [
    ['confirm', '转账从 200 元改成 20 元，旧卡片还能扣款吗？'],
    ['context', '用户追问「第一笔呢」，该查哪张账单？'],
    ['authority', '能替我查余额的客服，为什么不能替我确认？'],
    ['ambiguity', '听到「给小林转两百」，哪些信息不能猜？'],
    ['retry', '确认后没看到回执，再点一次会扣两笔吗？'],
    ['promo', '客户问「我能领吗」，活动卡上要写清什么？'],
    ['handoff', '客服解决不了时，怎样交给人工才有用？'],
    ['release', '查账更准了，转账偶尔出错，这版能上线吗？'],
  ],
};

export const methods = apps.map(({ id, productTitle, route: demo, caseRoute }) => {
  const topic = id === 'ai-sources' ? 'sources' : id;
  const route = '#/method?topic=' + topic;
  const questions = contents[id].map(([key, title], i) => ({
    key, title, href: i ? route + '&q=' + key : route,
  }));
  return { id, productTitle, demo, caseRoute, topic, route, questions };
});

export const questionCount = methods.reduce((total, item) => total + item.questions.length, 0);
