import test from 'node:test';
import assert from 'node:assert/strict';
import { ReplyAudioCache } from '../runtime/agent/reply-audio-cache.mjs';
import { agentFailure, dialogueModel, inferenceOptions } from '../runtime/agent/voice-profile.mjs';

test('托管通话只用已验证的模型，兼容旧签发服务，并保留回复长度和工具设置', () => {
  assert.equal(dialogueModel('openai/gpt-6.1-sol'), 'openai/gpt-4.1-mini');
  assert.equal(dialogueModel('openai/gpt-4.1'), 'openai/gpt-4.1');
  assert.equal(dialogueModel('openai/gpt-4o-mini'), 'openai/gpt-4o-mini');
  assert.deepEqual(inferenceOptions({ maxOutputTokens: 21, temperature: 0, parallelToolCalls: false }), {
    max_tokens: 21, temperature: 0, parallel_tool_calls: false
  });
});

test('语音助手说明是识别、回答还是合成失败，保留可否重试，不传供应商错误详情', () => {
  for (const [type, code] of [
    ['stt_error', 'SPEECH_RECOGNITION_UNAVAILABLE'], ['tts_error', 'SPEECH_OUTPUT_UNAVAILABLE'],
    ['llm_error', 'REPLY_UNAVAILABLE'], ['other', 'AGENT_UNAVAILABLE'],
  ]) {
    assert.deepEqual(agentFailure({ type, error: new Error('private'), recoverable: true }), { code, recoverable: true });
  }
});

function fixture() {
  let sink;
  let count = 0;
  const cache = new ReplyAudioCache({
    stream() {
      count++;
      const audio = new ReadableStream({ start(controller) { sink = controller; } });
      return {
        updateInputStream() {},
        [Symbol.asyncIterator]: () => audio[Symbol.asyncIterator](),
        close() { try { sink.close(); } catch {} }
      };
    }
  });
  return { cache, count: () => count, speak: frame => sink.enqueue({ frame }) };
}

test('开场白在入会期间合成，同一通话只合成一次。不同通话不共用音色和缓存', async () => {
  const a = fixture();
  a.cache.warm('你好');
  const ready = a.cache.waitForOpening('你好');
  a.cache.warm('你好');
  a.speak(1);
  await ready;
  const entry = a.cache.get('你好');
  assert.equal(a.count(), 1);
  assert.equal(fixture().cache.get('你好'), null);
  assert.equal(a.cache.get('你'), null);
  const reader = a.cache.read(entry).getReader();
  assert.deepEqual(await reader.read(), { value: 1, done: false });
  a.speak(2);
  assert.equal((await reader.read()).value, 2);
  await reader.cancel();
  a.cache.close();
});

test('开场白合成未返回时停止等待，允许正常播报', async () => {
  const { cache } = fixture();
  cache.warm('你好');
  await cache.waitForOpening('你好', 5);
  assert.equal(cache.entries.size, 0);
  cache.close();
});
