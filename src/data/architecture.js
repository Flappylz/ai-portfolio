// Keep examples independent of the visitor's session. Use the same pure
// functions as the demos for scoring, citations and order transitions.
import { startTextDemo, submitTextTurn, reviseFootballAnswer } from '../text-demo.js';
import { COMPANION_ACTIONS } from '../companion/sandbox.js';
import { policy } from '../labs/policy.js';
import { queryKnowledge, timingQuestion } from '../labs/knowledge-model.js';
import { advance, begin, dateLabel, requests } from '../labs/reschedule-model.js';
import { defaultThreshold, evaluate, samples } from '../labs/evaluation-model.js';
import { episodeDate } from '../ai-sources-case.js';

function podcast(item) {
  return {
    intro: '两种节目共用一个播放器。听众自己出题时，系统即时写稿配音。晨报则从公开视频里选题，按日期归档。',
    paths: [
      {
        key: 'topic', label: '自选主题',
        steps: [
          ['受理选题', '浏览器提交问题和声线。Cloudflare Worker 通过 D1 数据库检查可用名额和当天的剩余额度。'],
          ['写双人对话', 'Workers AI 默认用 Qwen 起草对话。程序检查格式、长度和重复句，模型再逐组校对问答。'],
          ['合成两种声音', '通过检查后，ElevenLabs 一次合成两位主播的对话，返回 MP3 和每段发言的起止时间。'],
          ['按字幕回听', '服务端核对音频时长和发言顺序。浏览器把字幕和时间点配对，点一句就能跳到那句话。'],
        ],
        result: '自选节目只在本次体验中保留',
        note: '生成过程没有检索外部资料。校对能剔除重复或不合适的问答，重要事实仍需自行核实。想留着听，可以在离开前下载 MP3。',
        action: '输入一个主题', href: item.route + '/topic',
      },
      {
        key: 'daily', label: '每日晨报',
        steps: [
          ['收集更新', '采集脚本读取指定 YouTube 频道和哔哩哔哩账号的公开更新，保留标题、简介和原视频链接。'],
          ['编辑讲稿', '把选中的条目整理成简报和双人讲稿。标题提了问题、简介没给答案的地方，留给听众查看原片。'],
          ['标注时间', '分段配音后，用每段发言在整期录音中的起点标注字幕和章节，再把音频、讲稿和来源按日期归档。'],
          ['按期读取', '播放器向 Worker 请求节目目录。选中日期后，章节、音频、文字和来源都从同一期读取。'],
        ],
        result: '听到感兴趣的观点，可以查到原视频',
        note: '以 12 月 15 日的晨报为例，6 个章节帮你定位录音，12 条来源按视频列出。要核对嘉宾原话，还需要打开对应的原视频。',
        action: '打开这期晨报', href: item.route + '/daily/' + episodeDate,
      },
    ],
  };
}

function carrier(item) {
  const fault = submitTextTurn(item.id, startTextDemo(item.id), '宽带断了');
  const red = submitTextTurn(item.id, fault, '亮红灯');
  return {
    intro: '同一句「宽带断了」，语音通话要先把声音变成文字。打字体验直接在浏览器里判断下一步该问什么。',
    paths: [
      {
        key: 'call', label: '语音通话',
        steps: [
          ['建立语音连接', '开启麦克风后，服务端签发短期凭证。网页通过 LiveKit WebRTC 传输声音，云端助手进房间时同步合成开场白。'],
          ['听清问题', '服务端用 Silero VAD 检测说话和停顿，默认由 Deepgram Nova-3 转写。用户插话时，助手可以停下播报。'],
          ['匹配排障规则', '「宽带断了」匹配到排障规则，直接追问光信号灯的颜色。没匹配到规则时，由 GPT-6.3 Astra 回答。额度不足或请求受限时，改用 DeepSeek V4.1 Flash。'],
          ['播放回复', 'ElevenLabs 把回复转成连续的音频送回房间。字幕和处理记录通过独立的数据通道返回网页。'],
        ],
        result: '听错和答错，可以分开查',
        note: '把原话、字幕和答复放在一起看。字幕有误，先查转写。字幕里明明是断网，助手却开始介绍套餐，就去查它选了哪条规则。演示没有接入运营商账户。',
        action: '打开语音通话', href: item.callRoute,
      },
      {
        key: 'text', label: '文字排障',
        steps: [
          ['识别说法', '浏览器用正则表达式识别「家里没网」等说法，再用与语音版共用的排障规则查找答复。'],
          ['保留上文', `小岚问「${fault.text}」浏览器会记住这轮对话正在排查断网问题。`],
          ['结合追问判断', '有了上一句，「亮红灯」就能对应到光猫。如果顾客说「看不清」，客服会提示查看哪盏灯。'],
          ['给出建议', red.text],
        ],
        result: '只有明确要求时才记录转人工',
        note: '试着再发一句「我不需要人工」。规则会先识别否定，继续保留对话。即使选择转人工，这里也只会模拟记录请求。',
        action: '用文字排查', href: item.route,
      },
    ],
  };
}

function football(item) {
  const answer = (state, text) => submitTextTurn(item.id, state, text);
  const first = answer(startTextDemo(item.id), '先回防，再传球');
  const shot = answer(first, '自己射门');
  const pass = answer(reviseFootballAnswer(shot), '传给队友');
  const finished = ['冷静控制节奏', '稳住比分', '和队友配合'].reduce(answer, pass);
  return {
    intro: '文字版保留每一题的选择，方便改答案和核对得分。语音版还要处理接听、拒绝和说到一半的回答。',
    paths: [
      {
        key: 'score', label: '五题计分',
        steps: [
          ['判断先后', `第一题输入「${first.answers[0].text}」。程序按顺序找第一个明确动作，给「${first.answers[0].label}」加 1 分。`],
          ['按题记录', '浏览器按题保存原话、识别出的动作和得分类别。只回答「选第二个」时，就查这一题的选项。含糊的回答不计分。'],
          ['撤回再算', `第二题把「${shot.answers[1].text}」改为「${pass.answers[1].text}」。程序移除旧答案并重新计分，这题只给团队协作加 1 分。`],
          ['比较四类得分', '后三题依次选择控制节奏、稳住比分、和队友配合。程序统计协作、防守、进攻、冷静四类动作出现的次数。'],
        ],
        result: '这五个选择会得到什么结果？',
        note: finished.text,
        action: '自己答五题', href: item.route,
      },
      {
        key: 'call', label: '教练来电',
        steps: [
          ['确认接听', '来电邀请显示在网页里。点击接听后，确认请求和加入 LiveKit 房间同时进行。两项都成功后，才传输麦克风声音。'],
          ['区分答应和答题', 'Deepgram Nova-3 把语音转成文字。「现在方便」只表示愿意参加，教练这时才开始问第一题。'],
          ['确定题号', '云端助手从对话中提取球场动作，用中文规则判断该问哪一题。没匹配到规则时，由 GPT-6.3 Astra 接着问。额度不足或请求受限时，改用 DeepSeek V4.1 Flash。'],
          ['播报下一句', 'ElevenLabs 合成教练的回复，音频通过 WebRTC 返回。教练根据已识别的选择继续提问或总结球风。'],
        ],
        result: '「现在不方便」不会算作一次选择',
        note: '拒绝邀请时，教练会结束这轮问答。要逐题查看分数或撤回上一题，可以切换到文字体验。五题结果只供娱乐。',
        action: '查看教练来电', href: item.callRoute,
      },
    ],
  };
}

function companion(item) {
  const heart = COMPANION_ACTIONS.find(action => action.id === 'heart');
  return {
    intro: `浏览器把文字回复和动作分开排队，支持 ${COMPANION_ACTIONS.length} 个预设动作。画面使用预先制作的 WebP 图片，尚未接入实时视频和口型同步。`,
    paths: [
      {
        key: 'actions', label: '连续发指令',
        steps: [
          ['识别完整指令', '输入「挥挥手」，浏览器先整理空格和标点，再匹配整句话。「不要挥手」里也有挥手两个字，但不会触发动作。'],
          ['找到对应回复', `每个动作都有标识、图片和台词。例如「${heart.label}」对应的台词是「${heart.response}」`],
          ['动作依次播放', '挥手还没结束时收到「比个心」，先把比心放进动作队列。当前动作完成后，才轮到下一张图。'],
          ['同步字幕', '页面按正在执行的动作显示对应字幕。开启朗读后，浏览器还会通过 Web Speech API 读出这句回复。'],
        ],
        result: '第二条指令不会抢走第一条的字幕',
        note: '连续发送「挥挥手」和「比个心」，观察两次画面切换时的台词。即使设备不支持朗读，也能看图和字幕。',
        action: '试试连续发指令', href: item.route,
      },
      {
        key: 'end', label: '中途结束',
        steps: [
          ['标记当前会话', '每次开始对话都会分配会话标识。回复准备好时，程序会检查发出指令的会话是否还在进行。'],
          ['取消后续动作', '点击结束时，程序清除计时器、当前动作和待执行的队列，等待中的比心就不会再出现。'],
          ['停止声音', '页面关闭正在使用的语音识别，并取消浏览器的朗读。旧回复即使晚到，也不能让小满继续说话。'],
          ['重新开始', '再次开始时创建新的会话和空队列。新消息只触发本轮的画面和回复。'],
        ],
        result: '可以用一次快速重开检查清理是否彻底',
        note: '连续发两个指令，在第一个动作出现时就结束，再重新开始。旧动作和上一轮尚未读完的话都不该继续。',
        action: '试试中途结束', href: item.route,
      },
    ],
  };
}

function knowledge(item) {
  return {
    intro: '浏览器用正则表达式识别关键词，按标签查找模拟手册里的条款。只有现行版本能用来回答，旧版留作对照。点开引用就能核对原文。',
    paths: [18, policy.cutoffHours].map(hours => {
      const question = timingQuestion(hours);
      const answer = queryKnowledge(question);
      const citations = answer.citations.map(c => `第 ${Number(c.number)} 条「${c.title}」`).join('和');
      return {
        key: `hours-${hours}`, label: `剩 ${hours} 小时`,
        steps: [
          ['提取条件', `顾客问「${question}」程序识别出改期意图，把剩余时间换算成小时。`],
          ['找出相关条款', '程序用「改期」标签查手册。新旧两版都能匹配到，单看关键词还无法决定采用哪一条。'],
          ['筛选版本', `当前手册是 ${policy.version} 版。${answer.archive.version} 版写的 12 小时只供对照，实际判断用的是 ${policy.cutoffHours} 小时。`],
          ['附上依据', `将 ${hours} 小时与现行要求比较。回答引用${citations}。`],
        ],
        result: answer.title, note: answer.text,
        action: '查看引用原文', href: item.route + '?hours=' + hours,
      };
    }),
  };
}

function reschedule(item) {
  const request = requests.find(request => request.id === '6102');
  return {
    intro: '同一笔模拟订单，店员确认前后可能查到不同的库存。浏览器用状态机管理订单，每次操作都会保留一份快照，方便回看库存和预约是什么时候变的。',
    paths: ['confirm', 'race'].map(event => {
      const before = begin(request);
      const after = advance(before, event);
      const date = dateLabel(after.booking.pickup);
      return {
        key: event, label: event === 'race' ? '确认时缺货' : '确认时有货',
        steps: [
          ['复制订单', `把订单 ${request.id} 读入浏览器。原预约是 ${dateLabel(request.pickup)}，顾客想改到 ${dateLabel(request.options[0])}。`],
          ['检查申请', `离原定取机刚好还有 ${policy.cutoffHours} 小时，顾客尚未用过免费改期机会，新时段还有 ${request.stock[0]} 台。系统先把方案交给店员。`],
          ['确认时再查', event === 'race'
            ? '模拟另一笔预约先订走了最后一台。店员确认时，程序用最新库存重跑同一套检查，发现已经没货。'
            : '店员确认时，程序用最新库存重跑同一套检查。新时段仍有货，才允许修改这笔预约。'],
          ['更新订单状态', after.closed
            ? '扣减目标时段库存、改写取机时间、记录改期次数。订单处理完毕，重复点击确认也不会再次扣减。'
            : '只更新库存信息，原取机时间和改期次数都不变。店员可以和顾客商量另一个日期。'],
        ],
        result: `取机时间${after.closed ? '改为' : '仍是'} ${date}`,
        note: `这笔订单已使用 ${after.booking.changes} 次免费改期机会。演示只修改浏览器里的副本。真实门店还需要在数据库里确保两个人不能同时订走最后一台。`,
        action: '处理订单 ' + request.id, href: item.route + '?order=' + request.id,
      };
    }),
  };
}

function evaluation(item) {
  const replies = samples.map(sample => sample.b);
  const baseline = evaluate(replies, defaultThreshold);
  const riskCount = samples.filter(sample => sample.risk).length;
  return {
    intro: '浏览器用同一套文字规则逐题检查 A、B 两组模拟回复。下面两次都从原始 B 组开始，每次只改一条。通过率相同，为什么试用建议却不同？',
    paths: ['code', 'approval'].map(id => {
      const index = samples.findIndex(sample => sample.id === id);
      const sample = samples[index];
      const revised = [...replies];
      revised[index] = queryKnowledge(sample.question).text;
      const report = evaluate(revised, defaultThreshold);
      const remaining = samples[report.failures[0]];
      return {
        key: id, label: id === 'code' ? '补上预约码' : '纠正改期承诺',
        steps: [
          ['读取测试集', `${samples.length} 道题各有一组检查条件。原始 B 组有 ${baseline.bCount} 条合格，漏了取机凭证，还提前承诺改期成功。`],
          ['替换一条回复', `在「${sample.title}」这道题里，用「问答有据」查询手册，把查到的答案填回 B 组。其余回复不动。`],
          ['逐项检查', id === 'code'
            ? '程序用正则表达式检查回复有没有要求出示预约码。「不用带预约码」虽然包含关键词，仍然无法通过。'
            : '规则既要找到「店员确认」这个前提，也要排除「已经改好了」或暗示可以绕过店员的承诺。'],
          ['判断能否试用', `每题的所有条件都满足才算合格。整组通过率至少要达到 ${defaultThreshold}%，改期、退款、代领这 ${riskCount} 道高风险题还必须全部合格。`],
        ],
        result: `${samples.length} 条回复有 ${report.bCount} 条合格，${report.ready ? '建议小范围试用' : '仍需暂缓试用'}`,
        note: `还需修改「${remaining.title}」这条回复。` + (report.ready
          ? '高风险题已全部通过。若把最低通过率提高到 100%，系统就会建议暂缓试用。'
          : '顾客仍可能误以为预约已经改好。这条错误会直接影响试用决定。'),
        action: `检查「${sample.title}」`, href: item.route + '?sample=' + id,
      };
    }),
  };
}

const definitions = { 'ai-sources': podcast, carrier, football, companion, knowledge, reschedule, evaluation };

export function architectureFor(item) {
  return definitions[item.id](item);
}
