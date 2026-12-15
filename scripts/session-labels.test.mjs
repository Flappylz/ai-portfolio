import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companionLabel, voiceSessionLabels } from '../src/session-labels.js';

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
