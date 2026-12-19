// Transport, microphone permission and conversational state can change independently.
export function voiceSessionLabels({ runtimeMode, voiceCallStatus, voiceApiState,
  voiceLocalTrack, voiceMuted }, direction) {
  if (runtimeMode === 'sandbox') return { transport: '文字模拟', mic: '文字演示无需麦克风' };
  const transport = {
    idle: '待接通', ringing: '等待接听', connecting: '建立连接中',
    connected: '实时传输（WebRTC）', ended: '已断开', error: '连接异常',
  }[voiceCallStatus] || '待接通';
  let mic = direction === 'outbound' ? '接听时申请麦克风权限' : '拨号时申请麦克风权限';
  if (voiceCallStatus === 'ended') mic = '麦克风已关闭';
  else if (voiceLocalTrack) mic = voiceMuted ? '麦克风已静音' : '麦克风已开启';
  else if (voiceApiState === 'requesting microphone permission') mic = '等待麦克风权限';
  else if (['connecting', 'connected', 'error'].includes(voiceCallStatus)) mic = '麦克风未开启';
  return { transport, mic };
}

export function companionLabel({ status, mic, narration, mode }) {
  if (status === 'listening' && !mic) return '等待消息';
  if (status === 'speaking' && mode === 'sandbox' && !narration) return '已回复';
  return {
    idle: '待机', listening: '聆听中', thinking: '思考中', speaking: '讲话中', ended: '已结束',
  }[status] || '待机';
}

// Keep event codes intact in the trace, and describe them for readers of the demo.
const eventTitles = {
  session_created: '已创建会话', token_issued: '已获得通话凭证', ice_checking: '正在检查网络',
  ringing: '等待接听', call_answered: '已接听', dialing: '正在拨号', connecting: '正在连接',
  room_joined: '已连接语音服务', agent_joined: '语音助手已接通', audio_track_ready: '音频已就绪',
  model_fallback: 'GPT 额度不足或请求受限，已切换到 DeepSeek V4.1 Flash',
  listening: '等待你说话', speech_started: '检测到你开口', speech_stopped: '检测到停顿',
  partial_transcript: '正在转写', final_transcript: '转写完成', thinking: '正在准备回复',
  knowledge_hit: '找到相关规则', tool_call: '调用工具', handoff: '收到转人工请求',
  tts_started: '开始合成语音', tts_first_byte: '收到第一段音频', tts_text_delta: '正在更新字幕',
  tts_text: '回复内容', speaking: '正在播放回复', audio: '收到音频',
  barge_in: '检测到插话', interrupted: '已打断播报', reconnecting: '正在重新连接',
  ended: '会话结束', metrics: '更新通话指标', error: '通话异常',
  deep_started: '开始核验信息', deep_result: '核验完成', deep_result_used: '已采用核验结果',
  deep_error: '暂时无法核验', emotion_detected: '识别情绪', demographics_detected: '识别说话人特征',
  browser_tts_start: '浏览器开始朗读', browser_tts_error: '朗读失败', assistant_subtitle: '小满的字幕',
  user_transcript: '你的发言', mic_unavailable: '麦克风不可用', live_unavailable: '实时服务不可用',
  mic: '麦克风状态', media_playing: '正在播放音视频', rtc_state: '连接状态',
  track_received: '收到媒体', rtc_connected: '已建立连接', control_error: '操作未完成',
  action_accepted: '已收到动作指令', action_queued: '等待演示', action_started: '开始演示', action_completed: '演示完成',
  user_speech_end: '你说完了', agent_speech_start: '小满开始说话', assistant_transcript: '小满的回复',
};

// The companion uses the same event schema for buttons, typing and microphone
// input. Text alone does not imply a microphone or a speech service was used.
const localEventTitles = {
  speech_started: '收到消息', thinking_started: '正在准备回复', listening: '等待消息',
  tts_started: '准备朗读', speaking: '回复已就绪', sandbox_ready: '文字模拟已就绪',
};

export function eventTitle(type, companionMode = '') {
  if (companionMode === 'sandbox' && Object.hasOwn(localEventTitles, type)) return localEventTitles[type];
  return Object.hasOwn(eventTitles, type) ? eventTitles[type] : type || '会话事件';
}

export function voiceHeadline({ runtimeMode, voiceCallStatus, voiceStatus }, direction) {
  if (voiceCallStatus === 'ended') return '通话已结束';
  if (runtimeMode === 'sandbox') return '文字模拟对话';
  if (direction === 'outbound' && voiceCallStatus === 'ringing') return '教练 Leo 邀请你通话';
  if (voiceCallStatus === 'error') return '通话连接异常，可以切换到文字体验';
  if (voiceStatus === 'reconnecting') return '正在重新连接';
  if (voiceCallStatus === 'connecting') return '正在连接语音服务';
  if (voiceStatus === 'listening') return '正在听你说';
  if (voiceStatus === 'thinking') return '正在准备回答';
  if (voiceStatus === 'speaking') return '助手正在说话';
  return voiceCallStatus === 'connected' ? '已接通，可以说话了' : '点「拨号」联系小岚';
}
