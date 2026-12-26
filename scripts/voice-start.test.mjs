import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmVoiceModels, effectiveModels } from '../src/voice-models.js';
import { ReplyAudioCache } from '../runtime/agent/reply-audio-cache.mjs';
import { agentFailure, astra, flash, dialogueModel, dialogueName, inferenceOptions } from '../runtime/agent/voice-profile.mjs';

import {
  callError, callProgress, findVoiceRuntime, joinRoom, openCallInputs, prepareVoice, startClock, warmSignaling, watchFirstSound,
} from '../src/voice-runtime.js';

test('托管通话使用新的模型名单，并兼容旧签发服务', () => {
  for (const old of ['openai/gpt-6.1-sol', 'openai/gpt-4.1-mini', 'openai/gpt-4o-mini', 'unknown/model', undefined]) {
    assert.equal(dialogueModel(old), 'openai/gpt-6.3-astra');
  }
  assert.equal(dialogueModel(flash), 'deepseek-ai/deepseek-v4.1-flash');
  assert.equal(dialogueName(flash), 'DeepSeek V4.1 Flash');
  assert.equal(dialogueName(astra), 'GPT-6.3 Astra');
  assert.deepEqual(inferenceOptions(astra, { maxOutputTokens: 512, temperature: 1 }), {
    max_completion_tokens: 512, reasoning_effort: 'low'
  });
  assert.deepEqual(inferenceOptions(flash, { maxOutputTokens: 1024, reasoning: { effort: 'low' } }), {
    max_tokens: 1024, thinking: { type: 'disabled' }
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

const nextTick = () => new Promise(resolve => setImmediate(resolve));
const health = () => Response.json({ ok: true, config: { livekit: true, elevenlabs: true } });
const primary = 'https://voice.example';

test('进入语音页面就加载 SDK，备用服务就绪时取消慢请求，整个过程不申请会话', async t => {
  const clients = [];
  const slow = Promise.withResolvers();
  const sdk = Promise.withResolvers();
  let loading = false;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.ok(url.endsWith('/api/health') && !options.method && !options.body);
    clients.push([url, options.signal]);
    return url.startsWith(primary) ? slow.promise : Promise.resolve(health());
  });
  const ready = prepareVoice(primary, new AbortController().signal, () => {
    loading = true;
    return sdk.promise;
  });
  assert.equal(loading, true);
  assert.equal(clients.length, 2);
  await nextTick();
  assert.equal(clients[0][1].aborted, true);
  sdk.resolve();
  assert.equal((await ready) + '/api/health', clients[1][0]);
  slow.resolve(health());
});

test('健康检查遇到 HTTP 失败、缺少实时语音配置或路由取消时不显示已接通', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async url => url.startsWith(primary)
    ? Response.json({ ok: true, config: { livekit: false, elevenlabs: true } })
    : new Response(null, { status: 500 }));
  assert.equal(await findVoiceRuntime(primary, controller.signal), '');
  const pending = prepareVoice(primary, controller.signal, async () => {});
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('只有麦克风真正就绪才申请凭证，拒绝、设备失败和中途取消不创建会话', async () => {
  const device = Promise.withResolvers();
  let count = 0;
  const call = openCallInputs({
    current: () => true, microphone: () => device.promise, issue: async () => ++count,
  });
  await nextTick();
  assert.equal(count, 0);
  device.resolve({});
  assert.equal(await call, 1);
  assert.equal(count, 1);
  const issue = async () => assert.fail('unexpected session');
  assert.equal(await openCallInputs({ current: () => true, microphone: async () => null, issue }), null);
  let stopped = false;
  assert.equal(await openCallInputs({
    current: () => false, microphone: async () => ({ stop: () => { stopped = true; } }), issue,
  }), null);
  assert.equal(stopped, true);
});

test('预连接只在语音页添加匿名提示，退出即清理', async t => {
  let hint;
  const saved = globalThis.document;
  globalThis.document = {
    head: { append(node) { hint = node; } },
    createElement(tag) { assert.equal(tag, 'link'); return { remove() { hint = undefined; } }; },
  };
  t.after(() => { if (saved) globalThis.document = saved; else delete globalThis.document; });
  const controller = new AbortController();
  warmSignaling('https://signal.example', controller.signal);
  assert.equal(hint.rel, 'preconnect');
  assert.equal(hint.crossOrigin, 'anonymous');
  assert.equal(hint.href, 'https://signal.example');
  controller.abort();
  assert.equal(hint, undefined);
});

test('接听确认与入会同时开始，两者都成功后才能发布音轨，拒绝接听则停止', async () => {
  for (const ok of [true, false]) {
    let sent = false;
    const log = [];
    const answer = Promise.withResolvers();
    const start = joinRoom({
      connect: async () => { log.push('join'); },
      confirm: () => { log.push('confirm'); return answer.promise; },
    }).then(() => { sent = true; });
    assert.deepEqual(log, ['join', 'confirm']);
    await nextTick();
    assert.equal(sent, false);
    if (ok) {
      answer.resolve();
      await start;
      assert.equal(sent, true);
    } else {
      answer.reject(new Error('refused'));
      await assert.rejects(start, /refused/);
      assert.equal(sent, false);
    }
  }
});

test('首声计时只记首次事件。授权、入会、接听、识别失败分别说明', () => {
  let at = 1000;
  const clock = startClock(() => at);
  const step = () => callProgress(clock.times, 'outbound');
  assert.match(step(), /麦克风/);
  clock.mark('mic');
  assert.match(step(), /创建/);
  clock.mark('credential');
  assert.match(step(), /房间/);
  clock.mark('room');
  assert.match(step(), /确认/);
  clock.mark('answer');
  assert.match(step(), /Leo/);
  assert.equal(clock.times.sound, undefined);
  at = 3640;
  assert.equal(clock.mark('sound'), 2640);
  at = 9000;
  assert.equal(clock.mark('sound'), 2640);
  assert.match(callError('SPEECH_RECOGNITION_UNAVAILABLE'), /识别/);
  assert.match(callError('SPEECH_OUTPUT_UNAVAILABLE'), /播放/);
});

function incomingTrack(t) {
  const original = globalThis.MediaStreamTrackProcessor;
  const state = { stopped: 0, closed: 0, cancelled: 0, hits: 0 };
  let sink;
  const copy = { stop() { state.stopped++; } };
  const track = { clone: () => copy, stop() { assert.fail('do not stop the live track'); } };
  globalThis.MediaStreamTrackProcessor = class {
    constructor(opts) {
      state.source = opts.track;
      this.readable = new ReadableStream({
        start(controller) { sink = controller; },
        cancel() { state.cancelled++; },
      });
    }
  };
  t.after(() => {
    if (original) globalThis.MediaStreamTrackProcessor = original;
    else delete globalThis.MediaStreamTrackProcessor;
  });
  state.frame = sample => sink.enqueue({
    numberOfFrames: 2,
    copyTo(buf) { buf.set([0, sample]); },
    close() { state.closed++; },
  });
  state.stop = watchFirstSound(track, () => state.hits++);
  t.after(state.stop);
  assert.equal(state.source, copy);
  return state;
}

test('首声检测不依赖屏幕刷新，忽略无声帧和微弱底噪，命中后只释放副本', async t => {
  const probe = incomingTrack(t);
  probe.frame(0);
  probe.frame(0.001);
  await nextTick();
  assert.equal(probe.hits, 0);
  probe.frame(-0.1);
  await nextTick();
  assert.equal(probe.hits, 1);
  assert.equal(probe.closed, 3);
  assert.equal(probe.stopped, 1);
  assert.equal(probe.cancelled, 1);
});

test('挂断或切换通话后，已在传输的帧不会计到下一通电话', async t => {
  const probe = incomingTrack(t);
  probe.frame(0.24);
  probe.stop();
  probe.stop();
  await nextTick();
  assert.equal(probe.hits, 0);
  assert.equal(probe.closed, 1);
  assert.equal(probe.cancelled, 1);
  assert.equal(probe.stopped, 1);
});

test('默认通话无需额外网络请求，即使签发端仍返回旧模型也以助手上报为准', async () => {
  let sent = 0;
  const handshake = confirmVoiceModels('sid', { fastModel: astra, slowModel: astra }, {
    performRpc() { sent++; },
  });
  assert.equal(handshake.manual, false);
  await handshake.joined({ sessionId: 'sid', fastModel: astra }, { isAgent: true });
  assert.equal(await handshake.wait(), undefined);
  assert.equal(sent, 0);
  const switched = effectiveModels({ type: 'model_fallback', fastModel: flash, slowModel: flash, modelSource: 'livekit_inference' },
    { fastModel: astra, slowModel: astra, asrModel: 'deepgram/nova-3', voiceId: 'demo' });
  assert.equal(switched.fastModel, flash);
  assert.equal(switched.slowModel, flash);
  assert.equal(switched.asrModel, 'deepgram/nova-3');
  assert.equal(switched.modelSource, 'LiveKit Inference');
  assert.equal(switched.switched, true);
});

test('手选模型只对当前房间的助手发一次确认，确认消息只含会话与模型', async () => {
  const sent = [];
  const choice = { fastModel: flash, slowModel: astra, voiceConfig: { systemPrompt: 'private' } };
  const handshake = confirmVoiceModels('sid', choice, {
    async performRpc(data) {
      sent.push(data);
      return JSON.stringify({ fastModel: flash, slowModel: astra, modelSource: 'livekit_inference' });
    },
  });
  assert.equal(handshake.manual, true);
  const ready = handshake.wait();
  const participant = { isAgent: true, identity: 'voice' };
  const event = { sessionId: 'sid', fastModel: astra, slowModel: astra };
  await handshake.joined({ ...event, sessionId: 'stale' }, participant);
  await handshake.joined(event, { ...participant, isAgent: false });
  assert.equal(sent.length, 0);
  await handshake.joined(event, participant);
  await handshake.joined(event, participant);
  const received = await ready;
  assert.equal(received.fastModel, flash);
  assert.equal(received.slowModel, astra);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].destinationIdentity, 'voice');
  assert.deepEqual(JSON.parse(sent[0].payload), { sessionId: 'sid', fastModel: flash, slowModel: astra });
});

test('冷启动时助手晚于 12 秒进房，仍能在通话时限内确认手选的 Flash', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const choices = { fastModel: flash, slowModel: flash };
  const handshake = confirmVoiceModels('sid', choices, {
    async performRpc({ responseTimeout }) {
      assert.equal(responseTimeout, 4500);
      return JSON.stringify({ ...choices, modelSource: 'deepseek_api' });
    },
  });
  const ready = handshake.wait();
  t.mock.timers.tick(14500);
  await handshake.joined({ sessionId: 'sid', fastModel: astra, slowModel: astra }, { isAgent: true, identity: 'voice' });
  const confirmed = await ready;
  assert.equal(confirmed.fastModel, flash);
  assert.equal(confirmed.modelSource, 'deepseek_api');
});

test('通话超时断开后立即结束确认，迟到的助手不能再发起模型切换', async () => {
  let sent = 0;
  const handshake = confirmVoiceModels('sid', { fastModel: flash, slowModel: flash }, {
    async performRpc() { sent++; },
  });
  const ready = handshake.wait();
  handshake.cancel();
  await assert.rejects(ready, /MODEL_CONFIRMATION_FAILED/);
  await handshake.joined({ sessionId: 'sid', fastModel: astra, slowModel: astra }, { isAgent: true, identity: 'voice' });
  assert.equal(sent, 0);
});

test('签发服务已识别手选模型时不用二次确认。拒绝、取消、超时或错误回复均阻止传输', async () => {
  const choices = { fastModel: flash, slowModel: flash };
  const event = { sessionId: 'sid', ...choices };
  const participant = { isAgent: true };
  const okay = confirmVoiceModels('sid', choices, {});
  await okay.joined(event, participant);
  assert.equal(await okay.wait(), event);
  for (const mode of ['cancel', 'timeout', 'wrong', 'malformed', 'rejected']) {
    const handshake = confirmVoiceModels('sid', choices, {
      async performRpc() {
        if (mode === 'timeout') throw new Error('timeout');
        if (mode === 'malformed') return '{';
        return JSON.stringify(mode === 'wrong' ? { fastModel: astra, slowModel: flash } : null);
      }
    });
    if (mode === 'cancel') handshake.cancel();
    else await handshake.joined({ ...event, fastModel: astra }, participant);
    await assert.rejects(handshake.wait(), /MODEL_CONFIRMATION_FAILED/);
  }
});
