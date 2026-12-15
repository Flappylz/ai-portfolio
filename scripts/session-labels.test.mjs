import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companionLabel, eventTitle, voiceHeadline, voiceSessionLabels } from '../src/session-labels.js';

test('拨号和接听分别提示权限，通话前后不显示实时传输', () => {
  const show = (voiceCallStatus, extra) => voiceSessionLabels({ voiceCallStatus, ...extra }, 'outbound');
  assert.equal(voiceSessionLabels({ voiceCallStatus: 'idle' }, 'inbound').mic, '拨号时申请麦克风权限');
  assert.deepEqual(show('ringing'), { transport: '等待接听', mic: '接听时申请麦克风权限' });
  assert.equal(show('connecting', { voiceApiState: 'requesting microphone permission' }).mic, '等待麦克风权限');
  assert.equal(show('connected', { voiceApiState: 'microphone publish failed' }).mic, '麦克风未开启');
  assert.deepEqual(show('connected', { voiceLocalTrack: true, voiceMuted: true }),
    { transport: '实时传输（WebRTC）', mic: '麦克风已静音' });
  assert.equal(show('connected', { voiceLocalTrack: true }).mic, '麦克风已开启');
  assert.deepEqual(show('ended', { voiceLocalTrack: true }), { transport: '已断开', mic: '麦克风已关闭' });
  assert.deepEqual(show('connected', { runtimeMode: 'sandbox' }), { transport: '文字模拟', mic: '文字演示无需麦克风' });
});

test('小满等待文字时不显示聆听，关闭朗读时不显示讲话', () => {
  const ready = { status: 'listening', mode: 'sandbox', mic: false };
  assert.equal(companionLabel(ready), '等待消息');
  assert.equal(companionLabel({ ...ready, mic: true }), '聆听中');
  const reply = { ...ready, status: 'speaking' };
  assert.equal(companionLabel(reply), '已回复');
  assert.equal(companionLabel({ ...reply, narration: true }), '讲话中');
  assert.equal(companionLabel({ ...reply, mode: 'live' }), '讲话中');
  assert.equal(companionLabel({ ...ready, status: 'ended' }), '已结束');
});

test('来电和拨号说清楚谁在通话，断线时不再提示用户发言', () => {
  const carrier = (voiceCallStatus, voiceStatus = 'idle') => voiceHeadline({ voiceCallStatus, voiceStatus }, 'inbound');
  const football = (voiceCallStatus, voiceStatus = 'idle') => voiceHeadline({ voiceCallStatus, voiceStatus }, 'outbound');
  assert.match(carrier('idle'), /拨号.*小岚/);
  assert.match(football('ringing'), /教练 Leo.*通话/);
  assert.match(carrier('connected', 'listening'), /正在听/);
  assert.match(football('error', 'speaking'), /文字体验/);
  assert.equal(football('ended', 'speaking'), '通话已结束');
  assert.equal(carrier('connecting', 'reconnecting'), '正在重新连接');
});

test('同一个事件在文字模拟里不暗示开麦，语音日志保留原始代码以便排查', () => {
  assert.equal(eventTitle('speech_started', 'sandbox'), '收到消息');
  assert.match(eventTitle('speech_started'), /开口/);
  assert.equal(eventTitle('listening', 'sandbox'), '等待消息');
  assert.equal(eventTitle('action_completed', 'sandbox'), '演示完成');
  assert.equal(eventTitle('handoff'), '收到转人工请求');
  assert.equal(eventTitle('new_runtime_event'), 'new_runtime_event');
  assert.equal(eventTitle('__proto__'), '__proto__');
});
