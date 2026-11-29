# 冯良泽 · AI 产品经理

中文优先的 AI 产品作品集，展示 Agent、实时语音、解决方案和智能硬件产品能力。

首页介绍产品定位与三项简历经历，并提供脱敏 PDF 下载。作品页按问题、判断、取舍和指标拆解两个通话案例与一个数字人实验。两个 LiveKit 通话 Demo 使用真实语音链路，电子女友实验使用可玩的 Sandbox 舞台。

两个 LiveKit 通话场景使用一屏式 Voice Agent 控制台，按 Inbound / Outbound 展示拨号、来电、接听、WebRTC 状态、partial transcript、知识库命中和事件轨迹。高级语音设置支持语言、音色、模型、输出格式、稳定性、相似度、风格和速度；Live 模式通过服务端 ElevenLabs 流式 TTS，前端不要求体验者输入 Key。

每个通话页内置 RTC 架构、业务流程、知识库、指标和事件日志。页面使用原创的抽象产品视觉，不依赖既有项目截图。

公开页面支持 `LIVE` 和 `SANDBOX` 两种运行模式。Live 模式由 LiveKit / Agent / ElevenLabs 服务端提供真实会话和指标；连接或麦克风不可用时，访客可以进入明确标记为 `SANDBOX / SIMULATED` 的文字演示，使用浏览器语音预览。实时通话只展示来源于本次会话的观测字段。

## 本地运行

```bash
npm install
npm run dev
```

## 构建与检查

```bash
npm run check
npm run build
```

## 公开入口

- GitHub Pages：`https://flappylz.github.io/ai-portfolio/`
- Codex Sites：`https://fengliangze-ai-portfolio.wellsfung.chatgpt.site/`
- Voice runtime：`https://fengliangze-ai-voice-runtime-kv.760871196.workers.dev/`（Cloudflare Worker edge proxy；Trace 使用真实 Workers KV，语音会话转发到 LiveKit / ElevenLabs runtime，失败时前端明确降级 Sandbox）

本轮视觉与交互依赖保持轻量，使用 IBM Plex Sans / Mono 字体和已审核的 shadcn/ui 设计规则。页面仍是 Vanilla JavaScript，未引入 React 组件树或未使用的 UI 依赖。

## 生产运行时

`runtime/agent/` 是实际的 LiveKit Agents Node Worker：它使用 LiveKit 推理 STT/LLM、ElevenLabs 流式 TTS、Silero VAD、知识库查询和人工转接工具，并把 partial/final transcript、模型、状态和指标通过 LiveKit Data Track 回传给前端。

```bash
cd runtime/agent
npm ci
npm run check
lk agent dev
```

生产部署需要在 LiveKit Agent Worker 和 Voice runtime 中配置同一组 `LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`LIVEKIT_AGENT_ID`；ElevenLabs 使用 `ELEVENLABS_API_KEY` 和各场景 Voice ID。Worker 若配置名为 `TRACE_KV` 的 Durable KV binding，Trace 会跨 Worker isolate 保留；未配置时页面会明确显示 `worker_memory` / Sandbox 边界。

## 发布

- `main` 分支保存源码、内容和检查脚本。
- GitHub Actions 运行 `npm run check`、`npm run build`，并将 `dist/` 作为 GitHub Pages 发布工件。
- Codex Sites 使用同一份源码做公开镜像；Codex Cloud 负责构建和验证，不作为永久服务器。

公开站点使用脱敏或模拟数据，不在浏览器中放 API Key、Token、客户数据或内部链接。

## 电子女友 Companion runtime

`#/apps/companion` 默认在浏览器内完成一套可操作的 `SANDBOX / SIMULATED` 流程。它包括对话、动作队列、浏览器语音播报、字幕和事件轨迹，不需要任何云端密钥。静态 GitHub Pages 和 Codex Sites 因此可以在没有后端的情况下保持可玩。

如需启用 Vidu S2 Live，使用 [runtime/companion/.env.example](runtime/companion/.env.example) 配置服务端环境变量，再启动 Node 适配层：

```bash
COMPANION_PORT=8792 node runtime/companion/server.mjs
```

服务端提供 `/api/companion/session`、`/api/companion/chat`、`/api/companion/action` 和 `/api/companion/events`。`VIDU_API_KEY`、`VIDU_AVATAR_ID` 和 `VIDU_MODEL` 只在服务端读取。缺少任一项时，session 接口会返回 Sandbox 模式和明确的降级原因，页面不会白屏或伪装成 Live。

无密钥回归验证使用：

```bash
npm run companion:check
```

该检查会验证 Sandbox session、NDJSON 文本流、动作事件、WebSocket 回放，以及 `strictLive` 在缺少凭据时返回结构化错误。

Vidu 使用 S2 Avatar Real-time Edition。Worker 通过 `/live/s_avatar/realtime` 创建会话并代理 App WebSocket，浏览器拿到短期 AliRTC 凭证后还需要加载 AliRTC Web SDK 才能发布麦克风和订阅数字人音视频。参考 [Vidu S2 Avatar Real-time parameters](https://platform.vidu.com/vidu-stream/doc/s2-avatar/realtime/parameters) 和 [AliRTC Web 基础流程](https://help.aliyun.com/en/document_detail/126167.html)。

前端使用 `src/companion/client.js` 作为可选传输层。静态站点未设置 `VITE_COMPANION_RUNTIME_URL` 时仍使用本地 Sandbox。部署独立运行时后，可将该变量指向运行时的公开 HTTPS 地址，浏览器只获得短期会话信息，不会接触 Vidu API Key。
