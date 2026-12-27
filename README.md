# 冯良泽 · AI 产品经理

[打开作品集](https://fengliangze.pages.dev/) · [下载简历](https://fengliangze.pages.dev/resume/fengliangze-ai-product-manager.pdf?v=c75f0af4)

首页的「作品」收录四款应用。每件作品都能直接体验、查看案例或跳到技术架构。案例保留设计取舍和验证记录，AI 实验课有独立入口。旧目录 `#/apps` 和 `#/projects` 都会回到首页，应用、案例详情和架构流程的原链接继续可用。

展示名称集中维护在 `src/data/product-names.js`。应用与案例共用名称。调整名字时保持路由、业务 ID、节目标题和实测对话原文不变，同时更新验证记录和独立站的分享预览。更换作品封面后，在装有 Swift 和苹方字体的 macOS 上运行 `npm run generate:share`，按首页顺序生成分享卡并更新缓存版本。

- [AI播客](https://fengliangze.pages.dev/#/projects/ai-sources)以 12 月 15 日晨报为例，附 12 条原始更新。[站内应用](https://fengliangze.pages.dev/#/apps/ai-sources)和[独立播放器](https://fengliangze.pages.dev/podcast/)共用播放器，收听和生成播客与课程相互独立。
- [小关面对面](https://fengliangze.pages.dev/#/projects/companion)可打字或开麦聊天。浏览器用回复音轨驱动口型，整脸换帧之间仍可重绘嘴部。查看[同一段面试回复的口型对照](https://fengliangze.pages.dev/evidence/companion/#motion)。
- [球风鉴定所](https://fengliangze.pages.dev/#/projects/football)有文字和实时语音两种入口，使用同一套五轮比赛场景。13 个标准选项和 6 种自由回答各有一段静音动作，确认后可跳过或回看。文字版可以改选，实时通话需要浏览器的麦克风权限。
- [对话式银行](https://fengliangze.pages.dev/#/projects/bank)使用本地模拟账本。客服可以查账、领券、提交待确认的转账。用户可以只用本机规则。云端分类服务只接收经过筛选的一句提问和类别标签，不能访问账本。所有金额均以分计算，提交前重新校验余额、限额、卡状态和操作编号。
- [AI 实验课](https://fengliangze.pages.dev/#/course)改编自《Builder Lab · 两周 AI 实战课》，共十堂互动课，含一套摸底题和 30 道随堂题。课程使用脱敏的实验记录和本地模拟数据，学习进度只保存在当前浏览器。

[产品方法](https://fengliangze.pages.dev/#/method)有四组内容，每组 8 问。每一问都可复制链接，旧的分组地址会打开该组第一问。题目、案例及相关的验证材料可以相互对照。

## 技术架构

每个案例都有两条可分享的实现流程。从应用或案例选择「技术架构」，就能逐步查看实现。例如[模拟转账](https://fengliangze.pages.dev/#/projects/bank?view=architecture&flow=transfer)会分别演示修改金额、确认、记账和处理重复请求。

- `src/data/architecture.js` 维护各流程说明。模拟账本、球风计分和应用共用同一份实现。
- `src/architecture.js` 渲染步骤和结果。切换步骤不会打断正在播放的音频，也不会发起语音通话或生成播客。
- 调整声线、模型或示例数据后，运行 `npm run check`。从案例进入实际应用，完成示例操作，再点击「技术架构」核对当前流程。

## 怎样复核课程实验

[第 1 课](https://fengliangze.pages.dev/#/course?day=01)回放三次模型调用的缓存记录。[第 9 课](https://fengliangze.pages.dev/#/course?day=09)比较重试、修改标题和主动新建同名任务。两项实验都不需要密钥，也不会访问真实任务库。复核 [验证记录](https://fengliangze.pages.dev/evidence/builder/)时，用 `npm run records:builder` 更新页面和 JSON。`npm run check` 会重新计算结果并与公开记录比对。

## 怎样核对晨报里的说法

在节目单里按标题或日期查找，手机点右上方的「节目单」。点放大镜搜索本期讲稿。查找时播放会继续，点中一句才会跳转。只有能对上单条视频或章节时，讲稿才会写「本句来源」或「本章来源」。整期的参考视频列在「原始来源」，手机点「来源」即可查看。

打开[12 月 12 日晨报](https://fengliangze.pages.dev/#/apps/ai-sources/daily/2026-12-12)，展开「节目资料」（手机点「简报」），点「从 01:13 听这段对话」。两位主播用报名页举例，讨论怎样看出哪个版本更好用。展开「阅读当期简报全文和引用」可以核对资料，也能单独下载原始讲稿。

往期晨报的导读保存在 `src/sources/issue-copy.js`。课程在独立的 `src/builder/` 中维护。音频跳转按本期字幕中的原话和录音时间定位。更换录音后若找不到那句话，页面只显示简报。新节目的标题、讲稿和引用以当期资料为准。

## 主题播客遇到等待时

录音室提供三段真实晨报开场，点「用作选题」可改写问题。提交主题后，可查找讲稿、回听或下载 MP3。本次访问只在播放器内存中保留最近三期，刷新或离开 AI 播客便清空。制作失败不会替换已有录音。

选题页会先查询今天还可以生成几次。读取余量和试听都不占次数，提交时服务端会再核对一次。如果额度已经用完，仍可播放晨报。

同一网络已有任务或全站暂时没有空位时，页面会保留原主题和声线，最多等候约三分钟。只有服务端明确返回尚未受理且允许稍后提交时才自动重发。等待时可以取消。开始写稿后，即使连接中断，浏览器也不会擅自再生成一期。配音临时限流由服务端在同一个任务内处理。两个入口共用每日额度，每个网络 5 次、全站 20 次，北京时间零点重置。排队不计次，内部重试不重复计次。

## 本地开发

```bash
npm install
npm run dev
```

## 构建与检查

```bash
npm run check
npm run build
npm run companion:check
```

## 公开部署

主站和独立播放器部署在同一个 Cloudflare Pages 项目。浏览器从同域读取节目目录、音频、语音接口和银行客服。Pages Functions 用服务绑定连接播客、银行意图识别和语音备用服务，语音主入口仅转发指定的通话接口。密钥留在原有服务端。

小关的口型对照和面试实录支持按发音定位。两个 MP4 请求经 Pages Functions 读取本站静态文件，完整播放直接传输，浏览器只请求部分字节时返回对应片段。替换视频后要检查内容长度与 `206` 响应，并在正式域名验证「外卖」能从 4.2 秒开始播放、「百分之二十」能从 7.2 秒开始播放。

```bash
npm run check
npm run build:pages
cd runtime/pages
wrangler pages deploy --project-name fengliangze --branch preview
# 核对预览站的播客、客服、两个语音入口和下载文件后再发布
wrangler pages deploy --project-name fengliangze --branch main
```

`main` 上已有的 GitHub Pages 流程只维护旧链接跳转和文件下载。旧二维码、作品深链接和栏目书签会保留路径、查询参数与片段。替换简历后同步文件摘要和缓存版本，域名变化时需要重新生成两处二维码。

站点使用 Vanilla JavaScript、Vite 和原生 CSS。首页使用本地字体和响应式 WebP 图像。进入语音页时，浏览器同时加载 LiveKit 客户端、检查两个服务入口，并预热信令连接。页面只选一个可用入口处理本次通话。文字体验不会发起这些请求。点击拨号或接听且设备成功开启后才创建会话。教练来电的接听确认和入会同时进行，两者都成功才传输麦克风声音。

## 同步播放器

晨报节目单以线上公开目录为准。新增或替换晨报录音后，可在装有 FFmpeg 的机器上运行下列命令，用已发布的录音更新标题、时长、首章时码和波形索引。打包时无需读取媒体目录。

```bash
node scripts/index-podcast.mjs /path/to/ai-big-bang/public
```

播放器把每段录音等分为 144 个时间窗，按实际音频能量绘制波形。没有录音索引或音频路径、时长不匹配时，保留普通进度条。自选主题的波形由浏览器分析已收到的 MP3，不会再次请求音频。桌面和手机的播放进度、搜索和来源均使用同一份节目数据。

`src/sources/` 同时服务于作品集与独立播放器。`npm run build:player` 在 `output/standalone` 输出独立入口及样式。在 AI 播客项目运行 `node scripts/sync-ui.mjs /path/to/output/standalone` 同步界面，单独检查归档后再发布。原站点继续提供音频、文稿和节目目录。课程单独维护，播放器不展示课程入口。案例引用固定日期，应用默认打开最新一期。网站提供简历预览和下载，联系方式只保留在 PDF 里。

## 生产运行时

`runtime/agent/` 是运行在 LiveKit Cloud 的 Node 语音助手。生产镜像使用 LiveKit Inference，默认由 Deepgram Nova-3 识别语音，GPT-6.3 Astra 回答和核验，ElevenLabs 合成声音。GPT 额度不足或请求受限时，本次通话改用 DeepSeek V4.1 Flash，已开始的回答和工具调用不会重复。当前部署中 Astra 由 LiveKit Inference 提供。Flash 使用单独配置的服务端密钥直连 DeepSeek，未配置时才经 LiveKit Inference。切换语言模型无法替代语音连接和识别服务。固定开场白在助手入会时合成，按当次配置缓存，仍可被打断。模型名单见 `runtime/agent/voice-profile.mjs`。

在「实时指标」查看从点击到检测到助手声音的累计时间。麦克风授权时间计入其中，设备扬声器播放延迟不计。不同阶段会并行，不能相加。这些数据只保留在当前页面，与每轮对话的服务端响应耗时分开显示。测试时还要让助手听完一句问题并作答，不能仅凭开场白或健康检查判断通话可用。

```bash
cd runtime/agent
npm ci
npm run check
lk agent dev
```

生产部署需要在 LiveKit Agent Worker 和 Voice runtime 中配置同一组 `LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`LIVEKIT_AGENT_ID`；ElevenLabs 使用 `ELEVENLABS_API_KEY` 和各场景 Voice ID。Worker 若配置名为 `TRACE_KV` 的 Durable KV binding，Trace 会跨 Worker isolate 保留；未配置时页面会明确显示 `worker_memory` / Sandbox 边界。

## 演示范围

小关先向语音服务确认角色和模型，随后才发送文字或发布麦克风。动作素材和口型的测试方法见[验收记录](runtime/companion/ACCEPTANCE.md)。语音服务不可用时，球风鉴定所可直接切换到本地文字测试。
