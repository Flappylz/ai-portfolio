import { footballSpeech } from '../runtime/agent/football-rounds.mjs';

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
  browser_tts_start: '浏览器开始朗读', browser_tts_error: '朗读失败',
};

export function eventTitle(type, scenario) {
  if (scenario === 'football' && type === 'agent_joined') return 'Leo 已接通';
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
  if (voiceStatus === 'speaking') return direction === 'outbound' ? 'Leo 正在说话' : '助手正在说话';
  if (direction === 'outbound' && voiceCallStatus === 'idle') return '等待接听';
  return voiceCallStatus === 'connected' ? '已接通，可以说话了' : '点「拨号」联系小岚';
}

// The football invitation and readiness check can overlap. Announce just the
// current step, keeping the action and the microphone disclosure separate.
export function footballCallLabels(state, { probing, progress, active, ready }) {
  const { mic, transport } = voiceSessionLabels(state, 'outbound');
  const checking = probing && !active && state.voiceCallStatus === 'ringing';
  const headline = checking ? '正在检查语音服务'
    : (active && progress) || (state.voiceCallStatus === 'ringing' ? transport : voiceHeadline(state, 'outbound'));
  const permission = state.voiceApiState === 'requesting microphone permission' && !state.voiceLocalTrack;
  return {
    headline, canAnswer: ready && !probing && !active,
    micHint: state.voiceCallStatus === 'ended' ? '麦克风已关闭。再次接听时会申请麦克风权限。'
      : !active ? '实时语音通话，点「接听」后申请麦克风权限。'
      : permission ? '请在浏览器中允许使用麦克风。' : mic,
  };
}

// Each final_transcript is a segment, not necessarily a whole answer.
// A coach response closes the turn even when it asks about the same play.
export function captureCoachInput(state, event) {
  if (event.type === 'final_transcript' && (!event.role || event.role === 'user')) {
    const part = (event.transcript || event.text || '').trim();
    if (!part) return;
    const previous = state.coachInput;
    const pending = previous && !previous.closed;
    const round = pending ? previous.round : (state.coachRound || 0) - 1;
    const raw = pending ? previous.raw : '';
    // Some providers send the full phrase after a shorter final segment.
    const joined = part.startsWith(raw) ? part : raw + ' ' + part;
    state.coachInput = { raw: joined, round, closed: false, text: footballSpeech(joined, round) };
  } else if (state.coachInput && !event.interrupted && ['knowledge_hit', 'tts_text_delta', 'tts_text'].includes(event.type)) {
    state.coachInput.closed = true;
  }
}

export function footballCaptionLines(state) {
  if (!state.voiceSubtitleVisible) return [];
  const input = state.coachInput;
  let user = state.voicePartial || input?.text || state.voiceConversation.findLast(item => item.role === 'user')?.text;
  if (state.voicePartial && input && !input.closed && !user.startsWith(input.raw)) {
    user = footballSpeech(input.raw + ' ' + user, input.round);
  }
  return [
    { role: 'user', speaker: state.voicePartial ? '你 · 正在转写' : '你', text: user },
    { role: 'assistant', speaker: 'Leo', text: state.voiceTtsPartial || state.voiceTtsText },
  ].filter(line => typeof line.text === 'string' && line.text.trim());
}
