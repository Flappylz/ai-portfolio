# LiveKit 配置与上线清单

公开通话使用现有的 LiveKit Cloud 项目。短期凭证服务负责签发房间令牌，语音助手的生产镜像使用 `VOICE_MODEL_SERVICE=livekit`，由 LiveKit Inference 提供语音识别和对话模型。音色和语音合成仍由 ElevenLabs 提供。下面的自托管步骤适用于另建环境。

默认由 GPT-6.3 Astra 回答和核验。收到模型配额或限流错误时，助手在本次通话中改用 DeepSeek V4.1 Flash，已输出的内容和工具调用不重放。下一通按网页所选模型重新开始。设置里的手动选择由已入会的访客向助手确认，旧凭证里的模型名不能作为实际调用证据。查验时以通话中返回的 `llmModel` 和 `slowLlmModel` 为准，固定开场白和预设规则不会触发对话模型。

目前 Astra 经过 LiveKit Inference，Flash 使用语音助手服务端的 `DEEPSEEK_API_KEY` 直连 DeepSeek。若部署环境没有这个密钥，Flash 也经 LiveKit Inference。请勿把它写进网页、通话参数、版本库或普通日志。该密钥只供语言模型使用，实时连接和识别仍需 LiveKit 可用。

## 1. 本机开发验证

macOS 可以直接安装开源 LiveKit Server 和 CLI：

\`\`\`bash
brew install livekit livekit-cli
livekit-server --dev
\`\`\`

开发模式固定使用 \`devkey / secret\`，只用于本机验证，不能填入公开站点。另开终端生成测试 Token：

\`\`\`bash
lk token create --dev --join --room local-test --identity local-visitor
\`\`\`

## 2. 生产 Server：自托管路径

LiveKit Server 是开源的，但公网 WebRTC 仍需要一台带公网 IP 的 Linux VM、域名、可信 TLS 证书和 UDP 端口。最省事的官方路径是：

\`\`\`bash
docker pull livekit/generate
docker run --rm -it -v "$PWD:/output" livekit/generate
\`\`\`

生成器会输出 \`docker-compose.yaml\`、\`livekit.yaml\`、Caddy 配置和初始化脚本。把主域名和 TURN 域名解析到 VM 后，在 VM 上执行生成的初始化脚本。

防火墙至少放行：

\`\`\`text
80/tcp
443/tcp
7881/tcp
3478/udp
50000-60000/udp
\`\`\`

最终得到：

\`\`\`text
LIVEKIT_URL=wss://livekit.example.com
LIVEKIT_API_KEY=<livekit.yaml 中生成的 key>
LIVEKIT_API_SECRET=<livekit.yaml 中生成的 secret>
\`\`\`

\`livekit.yaml\`、API secret、证书和 \`.env\` 不要提交到 GitHub。

## 3. 生产 Server：LiveKit Cloud 路径

如果不想维护 VM，可以在 LiveKit Cloud 创建一个 Project。Project Settings 中会提供：

\`\`\`text
WSS URL
API Key
API Secret
\`\`\`

Cloud 方案不需要自己维护 SFU、TLS、TURN 和扩容；自托管方案则完全由自己控制。

## 4. Agent Worker

Agent Worker 必须连接同一个 LiveKit Project，并注册一个固定的 Agent Name。用官方 CLI 初始化 Node Agent：

\`\`\`bash
lk agent init fengliangze-voice --lang node --install
\`\`\`

Worker 的运行时 Secret 至少包括：

\`\`\`text
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
ELEVEN_API_KEY
\`\`\`

\`ELEVEN_API_KEY\` 是 LiveKit ElevenLabs 插件约定的变量名；如果代码统一使用 \`ELEVENLABS_API_KEY\`，就在 Worker 启动时映射成 \`ELEVEN_API_KEY\`。TTS 需要 Text to Speech 权限；如果 Agent 自己使用 ElevenLabs STT，还要额外开启 Speech to Text 权限。

Node Agent 使用 ElevenLabs TTS 插件时，依赖 \`@livekit/agents-plugin-elevenlabs\`，模型建议 \`eleven_flash_v2_5\`，并显式配置 voice ID、language、stability、similarity、style、speed 和 chunk schedule。

更新已有助手时，先核对项目、助手 ID 和当前版本。只从 `runtime/agent/` 发布。新版本显示 Running 后再用真实房间复查，避免把切换期间的旧实例当作新版。

```bash
lk agent status --project "<project>" --id "<agent>"
lk agent deploy --project "<project>" --id "<agent>"
lk agent status --project "<project>" --id "<agent>"
```

自托管时，把同一个 Agent 容器部署到 VM、Kubernetes 或其他容器平台，并让它通过 WebSocket 注册到自托管 LiveKit Server。

## 5. 填到哪个地方

### Voice Runtime Site

写入 Codex Site「冯良泽AI Voice Runtime」的生产环境变量：

\`\`\`text
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
LIVEKIT_AGENT_ID
\`\`\`

我已经把新的 ElevenLabs TTS secret 写入这个 Site 的 \`ELEVENLABS_API_KEY\` Secret Store，并完成真实流式 TTS 验证。

### Agent Worker

把上面三项 LiveKit 凭据、Agent 自己需要的模型/工具凭据和 ElevenLabs 凭据写入 Agent 的 Secret Store。不要把它们写进 GitHub、前端构建产物、URL 或浏览器 LocalStorage。

## 6. 验收顺序

\`\`\`bash
curl -sS 'https://fengliangze-ai-voice-runtime-kv.760871196.workers.dev/api/health?probe=1'
\`\`\`

该探针只检查合成服务。两个场景都需要实际验证以下步骤。

1. 进入语音页，确认未主动请求麦克风。切换到文字体验后不应建立会话。
2. 点击拨号或接听。只有成功打开麦克风才会拿到通话凭证。教练来电应同时开始确认接听和入会，任何一步失败都要关闭麦克风、退出房间并提供文字体验。
3. 核对 `agent_joined` 报告的识别、对话和合成模型。在「实时指标」查看各阶段的累计时间。仅有远端音轨不能证明已经收到人声。
4. 用测试语音提出问题，检查最终转写和下一轮回答。若开场正常但随即结束，先查语音识别错误与推理服务可用性，再查网络。日志里不要写入访问令牌、密钥或真实用户录音。
5. 挂断后检查麦克风已关闭、会话结束。再测拒绝权限、接听过程中取消、断线和快速重拨。
