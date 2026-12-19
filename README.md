# 冯良泽 · AI 产品经理

[打开作品集](https://flappylz.github.io/ai-portfolio/) · [产品案例](https://flappylz.github.io/ai-portfolio/#/projects) · [下载简历](https://flappylz.github.io/ai-portfolio/resume/fengliangze-ai-product-manager.pdf?v=34025c74)

七个应用可以直接体验。封面呈现用户的一次选择、问答或处理结果，案例说明设计取舍并提供验证记录。旧的分组分享链接仍可访问。

展示名称集中维护在 `src/data/product-names.js`。应用与案例共用名称。调整名字时保持路由、业务 ID、节目标题和实测对话原文不变，同时更新验证记录和独立站的分享预览。

- [宽带听诊室](https://flappylz.github.io/ai-portfolio/#/projects/carrier)和[球风鉴定所](https://flappylz.github.io/ai-portfolio/#/projects/football)都提供免麦克风文字体验，采用公开规则，实时通话需要浏览器授权和语音服务。
- [小满面对面](https://flappylz.github.io/ai-portfolio/#/projects/companion)提供明确标注的文字与动作模拟。真实模型驱动的语音和口型同步仍待验证。
- [点题播客](https://flappylz.github.io/ai-portfolio/#/projects/ai-sources)的案例选取 2026 年 12 月 15 日晨报，附 12 条原始更新。[站内应用](https://flappylz.github.io/ai-portfolio/#/apps/ai-sources)与[独立播放器](https://ai-big-bang.760871196.workers.dev/)共用播放器，支持选择往期、课程、跳章、字幕和原文回查。[主题播客](https://flappylz.github.io/ai-portfolio/#/apps/ai-sources/topic)支持输入问题，在线试听两组主播，生成双人音频、点击字幕回听和下载 MP3。合成结果留在当前应用会话中，离开前请下载。

## 技术架构

七个案例分别说明两条实现流程。从案例目录或应用页选「技术架构」，切换流程后可以复制地址分享。以 [18 小时的改期咨询](https://flappylz.github.io/ai-portfolio/#/projects/knowledge?view=architecture&flow=hours-18)和 [24 小时的改期咨询](https://flappylz.github.io/ai-portfolio/#/projects/knowledge?view=architecture&flow=hours-24)为例，点「查看引用原文」会带着对应的时间进入应用。链接只包含预先定义的场景，用户输入和通话凭证不会写进地址。

- `src/data/architecture.js` 维护各流程的说明。宽带文字排障和球风计分调用文字演示的逻辑，手册引用、订单结果和试用建议分别调用三个原型的计算函数。示例只操作独立副本。
- `src/architecture.js` 渲染步骤和结果。页内切换只替换可见的步骤，保留案例页正在播放的音频。阅读本身不会发起语音通话或生成播客。
- 调整声线、模型、问题样例或门店规则时，同步更新相关流程并运行 `npm run check`。上线后从案例进入实际应用，完成示例操作，再点击「技术架构」核对选中的流程。

## 智能客服的三个原型

[查看三个原型](https://flappylz.github.io/ai-portfolio/#/apps?group=support)。以一家虚构门店的改期请求为例，依次演示查证规则、审批操作和评测答复。门店、订单、问答和评分样例均为虚构。页面使用本地规则，离开后重置。下列项目提供设计参考，交互和判定逻辑独立编写，页面没有嵌入这些框架或调用在线大模型。

- [问答有据](https://flappylz.github.io/ai-portfolio/#/apps/knowledge)参考 [LlamaIndex 的原文引用](https://github.com/run-llama/llama_index/blob/main/llama-index-core/llama_index/core/query_engine/citation_query_engine.py)。用词表、版本筛选和时间识别处理提问。把 18 小时改成 24 小时可核对结论和引用。
- [改期预演](https://flappylz.github.io/ai-portfolio/#/apps/reschedule)参考 [LangGraph 的暂停与恢复](https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/types.py)。用四笔模拟订单检查提交前的库存复核、人工确认、转交和重复提交。
- [客服考场](https://flappylz.github.io/ai-portfolio/#/apps/evaluation)参考 [Promptfoo 的断言与指标](https://www.promptfoo.dev/docs/configuration/expected-outputs/)。我为同一组顾客问题写了 A、B 两组模拟回复。你可以在 B 组里[补上预约码提醒](https://flappylz.github.io/ai-portfolio/#/apps/evaluation?sample=code)，再从原来的回复开始，[纠正改期承诺](https://flappylz.github.io/ai-portfolio/#/apps/evaluation?sample=approval)。两次都有 9 条通过检查，[为什么只有一次建议试用](https://flappylz.github.io/ai-portfolio/#/method?topic=quality)？

三项共用 `src/labs/policy.js`。调整规则后，先复查用例，再更新 `scripts/lab-records.mjs` 中的验证日期和说明，执行 `npm run records:labs` 生成验证页和 JSON。`npm run check` 重新计算结果，核对公开记录和页面入口。

## 怎样核对晨报里的说法

打开[12 月 12 日晨报](https://flappylz.github.io/ai-portfolio/#/apps/ai-sources/daily/2026-12-12)，展开「节目资料」，点「从 01:13 听这段对话」。两位主播用报名页举例，讨论怎样看出哪个版本更好用。展开「阅读当期简报全文和引用」可以核对资料，也能单独下载原始讲稿。

往期晨报的导读保存在 `src/sources/issue-copy.js`，课程的导读和练习保存在 `src/sources/lesson-copy.js`。音频跳转按本期字幕中的原话和录音时间定位。更换录音后若找不到那句话，页面只显示简报。新节目的标题、讲稿和引用以当期资料为准。

## 主题播客遇到等待时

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

推送到 `main` 后，GitHub Actions 运行站点检查和小满模拟测试，构建并部署 `dist` 到 GitHub Pages。生产站的试听、讲稿和来源均指向同一期公开资料。更新选题时需同步首页、产品方法、案例、验证页、数据快照与回归测试。

站点使用 Vanilla JavaScript、Vite 和原生 CSS。首页使用本地字体和响应式 WebP 图像。进入语音页时，浏览器同时加载 LiveKit 客户端、检查两个服务入口，并预热信令连接。页面只选一个可用入口处理本次通话。文字体验不会发起这些请求。点击拨号或接听且设备成功开启后才创建会话。教练来电的接听确认和入会同时进行，两者都成功才传输麦克风声音。

## 同步播放器

`src/sources/` 同时服务于作品集与独立播放器。`npm run build:player` 在 `output/standalone` 输出独立入口及样式。在点题播客项目运行 `node scripts/sync-ui.mjs /path/to/output/standalone` 同步界面，单独检查归档后再发布。音频、文稿、目录和课程仍来自原站点。案例引用固定日期，应用默认打开最新一期。公开网站只保留简历文件的下载链接，替换时同步文件摘要和缓存版本。

## 生产运行时

`runtime/agent/` 是运行在 LiveKit Cloud 的 Node 语音助手。生产镜像使用 LiveKit Inference，默认由 Deepgram Nova-3 识别语音，GPT-6.3 Astra 回答和核验，ElevenLabs 合成声音。GPT 额度不足或请求受限时，本次通话改用 DeepSeek V4.1 Flash，已开始的回答和工具调用不会重复。两个模型默认都走 LiveKit Inference，共用项目额度。固定开场白在助手入会时合成，按当次配置缓存，仍可被打断。模型名单见 `runtime/agent/voice-profile.mjs`。

在「实时指标」查看从点击到检测到助手声音的累计时间。麦克风授权时间计入其中，设备扬声器播放延迟不计。不同阶段会并行，不能相加。这些数据只保留在当前页面，与每轮对话的服务端响应耗时分开显示。测试时还要让助手听完一句问题并作答，不能仅凭开场白或健康检查判断通话可用。

```bash
cd runtime/agent
npm ci
npm run check
lk agent dev
```

生产部署需要在 LiveKit Agent Worker 和 Voice runtime 中配置同一组 `LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`LIVEKIT_AGENT_ID`；ElevenLabs 使用 `ELEVENLABS_API_KEY` 和各场景 Voice ID。Worker 若配置名为 `TRACE_KV` 的 Durable KV binding，Trace 会跨 Worker isolate 保留；未配置时页面会明确显示 `worker_memory` / Sandbox 边界。

## 演示范围

公开构建不配置小满的实时服务地址。音视频传输的测试口径见[验收记录](runtime/companion/ACCEPTANCE.md)。语音服务不可用时，客服和足球可直接切换到本地规则演示。
