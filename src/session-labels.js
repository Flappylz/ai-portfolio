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
