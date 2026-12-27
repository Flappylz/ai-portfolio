import { startTextDemo, submitTextTurn, reviseFootballAnswer } from '../text-demo.js';
import { astra, dialogueName, flash } from '../../runtime/agent/voice-profile.mjs';
import { cash, commit, createLedger, searchRows, totals } from '../bank/ledger.js';
import { episodeDate } from '../ai-sources-case.js';

function podcast(item) {
  return {
    intro: '两种节目共用一个播放器。听众自己出题时，系统即时写稿配音。晨报则从公开视频里选题，按日期归档。',
    paths: [
      {
        key: 'topic', label: '自选主题',
        steps: [
          ['受理选题', '打开选题页时，Cloudflare Worker 从 D1 查询当前网络和全站的剩余次数，显示较小的那个数。提交主题和声音时再核对，避免多人同时提交时超额。'],
          ['写双人对话', 'Workers AI 默认用 Qwen 起草对话。程序检查格式、长度和重复句，模型再逐组校对问答。'],
          ['合成两种声音', '通过检查后，ElevenLabs 一次合成两位主播的对话，返回 MP3 和每段发言的起止时间。'],
          ['按字幕回听', '服务端核对音频时长和发言顺序。浏览器把字幕和时间点配对，搜索讲稿就能找到关键词，点一句就能跳到那句话。'],
        ],
        result: '录音室在本次访问中保留最近三期',
        note: '生成过程没有检索外部资料。校对能剔除重复或不合适的问答，重要事实仍需自行核实。刷新或退出后记录会清空，请提前下载 MP3。',
        action: '输入一个主题', href: item.route + '/topic',
      },
      {
        key: 'daily', label: '每日晨报',
        steps: [
          ['收集更新', '采集脚本读取指定 YouTube 频道和哔哩哔哩账号的公开更新，保留标题、简介和原视频链接。'],
          ['编辑讲稿', '把选中的条目整理成简报和双人讲稿。标题提了问题、简介没给答案的地方，留给听众查看原片。'],
          ['标注时间', '分段配音后，用每段发言在整期录音中的起点标注字幕和章节，再把音频、讲稿和来源按日期归档。'],
          ['按期读取', '播放器向 Worker 请求节目目录。按日期加载音频、讲稿和来源。已分析的录音有波形图，章节时间标在图上。搜索讲稿在浏览器内完成，点中一句会从对应的时间播放。'],
        ],
        result: '听到感兴趣的观点，可以查到原视频',
        note: '以 12 月 15 日的晨报为例，6 个章节帮你定位录音，12 条来源按视频列出。要核对嘉宾原话，还需要打开对应的原视频。',
        action: '打开这期晨报', href: item.route + '/daily/' + episodeDate,
      },
    ],
  };
}

function bank(item) {
  // Replay a fresh example using the same rules as the demo. Never open a saved account.
  const ledger = createLedger();
  const meals = searchRows(ledger, { period: 'week', category: '餐饮', flow: 'out' });
  const transfer = { intent: 'transfer', contact: '林晓', card: 'daily', amount: 2000, revision: 0, nonce: 'example' };
  const before = ledger.balances.daily;
  const { receipt } = commit(ledger, transfer);
  const duplicate = commit(ledger, transfer);
  return {
    intro: '岚湾银行先用本地规则识别意图，客服和账户页共用一份模拟账本。桌面用概念机演示，窄屏上直接显示操作界面。下方样例不会改动你的记录。',
    paths: [
      {
        key: 'query', label: '查询与追问',
        steps: [
          ['识别意图', '问「近七天的餐饮支出」时，本地程序提取日期和消费类别。遇到不确定的问法，可让云端模型辅助分类。模型没有记账权限。关闭云端辅助仍能查账和办理业务。'],
          ['筛选账单', '按日期、类别和收支方向筛选样例账单。海风咖啡这笔支出符合条件，城市地铁的车费就不计入。'],
          ['记住这次结果', '客服把交易列在卡片里，按显示顺序保留交易编号。追问「第一笔呢」时，就用列表里的第一个编号查明细。'],
          ['切换话题', '再问「有哪些活动」，客服改查活动规则和报名状态。打开活动卡片不会自动报名。'],
        ],
        result: `近七天有 ${meals.length} 笔餐饮支出，合计 ${cash(totals(meals).expenses)}`,
        note: '这些金额来自虚构的演示账户。即使林晓在联系人列表里，客服也无权查询她的余额或账单。',
        action: '试试查账单', href: item.route,
      },
      {
        key: 'transfer', label: '转账与确认',
        steps: [
          ['准备转账卡片', '「给林晓转 200 元」提供了收款人和金额。客服把信息填进卡片，缺少的项目由用户补齐。此时余额不变。'],
          ['核对修改', '把金额改成 20 元，选海湾储蓄卡付款。弹窗列出收款人、付款卡和金额。即使客服识别出了全部信息，也不能代替用户确认。'],
          ['检查操作', '点「确认办理」后，本地程序再次检查收款人、卡片状态、余额和限额。操作编号用来识别重复提交，账本版本变化后需要重新核对。'],
          ['更新状态', '校验通过后，程序以分为单位扣减模拟余额，新增一条支出。账单和回执共用同一编号，可以交叉核对。'],
        ],
        result: `模拟转账 ${cash(transfer.amount)}，余额从 ${cash(before)} 变为 ${cash(ledger.balances.daily)}`,
        note: `这笔模拟转账的回执编号为 ${receipt.id}，不涉及真实资金。重复提交同一笔请求，系统提示「${duplicate.error}」`,
        action: '试试模拟转账', href: item.route + '?flow=transfer',
      },
    ],
  };
}

function football(item) {
  const answer = (state, text) => submitTextTurn(item.id, state, text);
  const first = answer(startTextDemo(item.id), '先回防，再传球');
  const shot = answer(first, '自己射门');
  const pass = answer(reviseFootballAnswer(shot), '传给队友');
  const finished = ['护球等机会', '稳住比分', '和队友配合'].reduce(answer, pass);
  return {
    intro: '在五个比赛回合里，你扮演蓝队 8 号。文字和语音共用 19 段动作回放，覆盖 13 个选项和 6 种自由回答。比分随剧情变化，球风只看你怎么选。',
    paths: [
      {
        key: 'score', label: '五题计分',
        steps: [
          ['判断先后', `第一题输入「${first.answers[0].text}」。程序按顺序找第一个明确动作，给「${first.answers[0].label}」加 1 分。`],
          ['按题记录', '浏览器按题保存原话、识别出的动作和得分类别。只回答「选第二个」时，就查这一题的选项。含糊的回答不计分。'],
          ['撤回再算', `第二题把「${shot.answers[1].text}」改为「${pass.answers[1].text}」。程序移除旧答案并重新计分，这题只给团队协作加 1 分。`],
          ['比较四类得分', '后三题依次选择护球等机会、稳住比分、和队友配合。程序统计协作、防守、进攻、冷静四类动作出现的次数。'],
        ],
        result: '这五个选择会得到什么结果？',
        note: finished.text,
        action: '自己答五题', href: item.route,
      },
      {
        key: 'call', label: '教练来电',
        steps: [
          ['确认接听', '来电邀请显示在网页里。点击接听后，确认请求和加入 LiveKit 房间同时进行。两项都成功后，才传输麦克风声音。'],
          ['区分答应和答题', 'Deepgram Nova-3 把语音转成文字。Leo 先问「现在方便吗」。第一题的球场在接听前就能看到，回答「可以」或「没有问题」才开始答题。'],
          ['确定题号', '文字和语音共用五道题和同一套选项。「第二个」按当前题计分，没听清就重问，不换画面。答完后可以让 GPT-6.3 Astra 解读结果。额度不足时改用 DeepSeek V4.1 Flash。'],
          ['播报下一句', 'ElevenLabs 用普通话男声合成 Leo 的回复，通过 WebRTC 播放。等教练确认，网页按题号和第一个明确动作选一段静音回放。即使同一句话分段传来，也只播一次。'],
        ],
        result: '「现在不方便」不会算作一次选择',
        note: '拒绝邀请会结束问答。点战术路线只做预览。动画加载失败时会显示跑位示意，教练仍能继续提问。文字版可以听预先录好的题目，也能改选。',
        action: '查看教练来电', href: item.callRoute,
      },
    ],
  };
}

function companion(item) {
  return {
    intro: 'LiveKit 负责传递声音和消息。浏览器用收到的语音驱动小关的口型，省去了等待整段视频生成的时间。',
    paths: [
      {
        key: 'call', label: '通话与打断',
        steps: [
          ['确认通话对象', '服务端签发通话凭证。浏览器加入 LiveKit 房间，核对助手身份和本次通话编号，确认是小关后再发送消息。'],
          ['接收问题', '文字直接送到助手。只有用户主动开麦，才会发送麦克风音频，由 Deepgram Nova-3 转成文字。'],
          ['生成语音', `默认通过 LiveKit 调用 ${dialogueName(astra)}，也可选择由服务端直连 ${dialogueName(flash)}。ElevenLabs 将回复合成语音，边合成边播放。`],
          ['处理插话', '开麦插话、点「打断小关」或发送新消息，都可以中止上一段回答。关麦只关闭自己的声音，小关会继续说完。'],
        ],
        result: '挂断后，不再播放或采集声音',
        note: '浏览器停止采集和播放，退出房间并通知服务端结束通话。迟到的消息按通话编号过滤，避免上一通的答复混进来。',
        action: '和小关聊聊', href: item.route,
      },
      {
        key: 'motion', label: '动作与口型',
        steps: [
          ['准备人物动作', '用 LivePortrait 制作倾听、点头等 9 段动作。每一帧都有同一头部姿态下的 9 种口型，方便说话时切换。'],
          ['分析说话声', 'Web Audio 只分析小关传回的声音。浏览器每 20 毫秒取一次频谱，用两个小模型分别估算发音动作和双唇闭合的时机。'],
          ['逐帧混合口型', '每段人物动作都是每秒 45 帧。相邻两帧之间，浏览器继续按声音更新嘴部，在同一张底图上逐帧混合口型。说「妈妈」时双唇短暂闭合，下巴和嘴角不必跟着猛收。'],
          ['跟随停顿', '播放前留出约 85 毫秒，提前估算接下来的口型。自然停顿时嘴唇逐渐合上。用户打断时，网页立即静音并清除上一句的口型预测。'],
        ],
        result: '口型能跟随声音的变化，发音细节仍可能有偏差',
        note: '小关根据声音估算口型，没有逐个识别音素。设备不支持音频处理器时，改用音量和频谱估算。点「点头」可以单独试动作，无需建立通话。',
        action: '试试小关的动作', href: item.route + '?flow=motion',
      },
    ],
  };
}

const definitions = new Map([
  ['bank', bank], ['companion', companion], ['football', football], ['ai-sources', podcast],
]);

export function architectureFor(item) {
  return definitions.get(item?.id)?.(item) ?? null;
}
