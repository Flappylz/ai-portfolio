# 小满迁移验收

验收日期 2026-12-05。迁移基线为 `5eaf864`。

## 选型

使用 Mynah 的浏览器访客协议。Mynah 和 LiveTalking 的框架代码均为 Apache-2.0，MuseTalk 代码为 MIT。Mynah 将麦克风 Opus、音视频下行、会话状态、字幕、打断和已烘焙角色动作集成在同一个访客会话中。LiveTalking 加 MuseTalk 也能提供口型推理和动作编排，选择 Mynah 可以直接沿用它的会话与回传协议。所选引擎的权重、训练数据和角色素材仍按各自条款使用。[Mynah 组件许可](https://github.com/honwee/mynah/blob/main/LICENSING.md) [Mynah 访客接口](https://honwee.github.io/mynah/guide/embed.html) [LiveTalking](https://github.com/lipku/LiveTalking) [MuseTalk 许可](https://github.com/TMElyralab/MuseTalk#disclaimerlicense)

本机为 Apple M4、16 GB 统一内存、Metal GPU。原生运行了 Mynah Go `cored`，源码版本为 `9f91446343f893218e1380292815437437a22380`。官方实时部署使用 Linux 和 NVIDIA GPU，文档列出的入门配置是 6 GB 显存，MuseTalk 1.5 加 ASR 的建议档位是 12 GB。Apple Silicon 的原生模型路径需要单独验证。[硬件档位](https://honwee.github.io/mynah/guide/hardware.html)

## 小满形象

作品集卡片与 Sandbox 舞台共用 `public/assets/avatars/companion-xiaoman.jpg`。人物为内置图像生成工具制作的原创虚构成年女性。生成要求为照片级、正脸平视、自然闭唇、无遮挡、柔光与暗玫瑰背景。舞台标注「形象预览」。云端实时会话需用同一人像配置角色并制作动作素材，再验证说话时的唇形和脸部稳定性。

## 验收记录

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| Sandbox 浏览器交互 | 通过 | 文字输入、模拟回复、浏览器实际开始播报、字幕开关、动作反馈、事件流、结束与重新开始 |
| 浏览器布局 | 通过 | Tutti Chrome 1440 和 390 像素宽的 CSS 视口分别通过三个首页入口。测试按钮中心的点击命中与水平溢出，结果见本地 `layout-evidence.json` |
| Mynah WebRTC 传输 | 实测通过 | 浏览器和实际 Mynah `cored` 连接。浏览器发送麦克风 Opus RTP，收到 Opus 音频和 320 × 400 VP8 视频，打开 `chat` 数据通道。一次建连 174 ms。停止本地服务后，舞台显示失败原因并恢复可打字的 Sandbox |
| 回合、动作与打断 | 测试夹具通过 | ASR 与回复由夹具生成，固定音频与纯色帧经真实 WebRTC 传输。动作从黑色待机切为绿色片段再回到黑色。打断立即静音并隐藏讲话画面，收到新的待机帧后恢复画面。挂断关闭 peer、停止麦克风并清空播放器，服务端关闭 gRPC 会话 |
| 小满模型渲染与真实语音回合 | 待验收 | 当前没有支持实时推理的 Mynah avatar、ASR、LLM、TTS 全链路实例。原生权重下载也出现部分传输。实际音频驱动唇形、语义打断和小满角色的模型动作仍待实测 |
| 现有 LiveKit 运营商呼入 | 实测通过 | 麦克风上行、房间及 Agent 建连、欢迎语和字幕。用本地合成中文测试音作为麦克风轨道，取得最终 ASR、Agent 回复、TTS 与 RTC 指标。转写与合成句有出入 |
| 现有 LiveKit 足球人格 | 实测通过 | 接听、房间及 Agent 建连、麦克风上行、远端 TTS 音轨、欢迎语字幕、TTS 首包与 RTT、抖动和丢包指标。以合成中文音频测试，收到最终转写和下一道问题的播报 |

`npm run check`、`npm run build`、`npm run companion:check`、`npm run worker:check` 和 `npm run runtime:check` 已通过。`companion:check` 使用浏览器接口替身验证 Sandbox、Mynah 请求协议、动作错误、信令失败、结束时释放轨道及权限弹窗晚返回等路径。

## 公开演示

作品集仅开放小满的站内模拟，访客可以输入文字和触发动作。真实语音模式需通过模型驱动的唇形、完整语音回合、语义打断及挂断测试后再开放。
