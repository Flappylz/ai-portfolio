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

import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { rounds } from '../runtime/agent/football-rounds.mjs';
import { coachTrack, coachVoice, coachTts, createCoachReader } from '../src/coach-audio.js';
import { voiceScenarios } from '../src/data/projects.js';
import { startTextDemo, submitTextTurn, reviseFootballAnswer } from '../src/text-demo.js';

test('Leo 初次进入即使用场景普通话男声，五个场景、改选、报告匹配随站点发布的音频', async () => {
  const football = voiceScenarios.find(item => item.id === 'football');
  assert.equal(football.defaultVoiceId, coachVoice.id);
  assert.equal(football.defaultVoiceName, coachVoice.name);
  assert.equal(coachVoice.language, 'zh');
  assert.equal(football.voiceGender, 'male');
  assert.equal(coachTts, 'eleven_v4_turbo');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /voiceId: voiceScenarios\.find\(item => item\.id === state\.voiceScenario\)\.defaultVoiceId/);
  assert.doesNotMatch(main, /speechSynthesis|SpeechSynthesisUtterance|EXAVITQu4vr4xnSDxMaL/);
  const names = new Set();
  for (const [action, track] of [['回防','defense'], ['射门','attack'], ['配合','team'], ['冷静','pressure']]) {
    let session = startTextDemo('football');
    for (let i = 1; i <= 5; i++) {
      assert.equal(coachTrack(session), 'play-' + i);
      names.add(coachTrack(session));
      session = submitTextTurn('football', session, action);
    }
    assert.equal(coachTrack(session), track);
    names.add(track);
    assert.equal(coachTrack(reviseFootballAnswer(session, 2)), 'play-2');
  }
  const tied = ['回防', '射门', '回防', '进攻', '和队友配合'].reduce(
    (state, action) => submitTextTurn('football', state, action), startTextDemo('football'));
  assert.equal(coachTrack(tied), 'mixed');
  names.add('mixed');
  assert.equal(coachTrack({ id: 'football.declined', done: true }), null);
  assert.equal(names.size, 10);
  for (const name of names) {
    const audio = await readFile(new URL('../public/assets/leo/' + name + '.mp3', import.meta.url));
    assert.ok(audio.length > 20000 && (audio.readUInt16BE(0) >> 5 === 2047 || audio.toString('ascii',0,3) === 'ID3'), name);
  }
});

test('Leo 五道题绑定已核对的实况题干、声线和随站录音', async () => {
  // Update a digest only after checking the new spoken prompt against its live question.
  const verified = [
    '161d3076a2addd22639c31e57cfe035e5c998211014ca1c0f22c6be4d628542e',
    '9f3424d435b934864c31463c6cc59f6f38e3556e2220d96671ef399899a88e6b',
    '98e68ddef545ed5f8877a91ddfc66cfa79b590dc1890461e7d55df842a00b9c4',
    '1beb35abf8b396e933bfe117585593c82e57386ec6514de6c557d842ce9d1504',
    '4b964221bc30b1d00ddcfa032eca6724fba0f6ce81cc112175f798edf12df003',
  ];
  assert.equal(rounds.length, verified.length);
  let session = startTextDemo('football');
  for (const [index, { question }] of rounds.entries()) {
    const name = coachTrack(session);
    assert.equal(name, 'play-' + (index + 1));
    assert.ok(session.text.endsWith(question));
    const mp3 = await readFile(new URL('../public/assets/leo/' + name + '.mp3', import.meta.url));
    const prompt = JSON.stringify([coachVoice.id, coachTts, question]);
    const digest = createHash('sha256').update(prompt).update(mp3).digest('hex');
    assert.equal(digest, verified[index], name + ' 的题干、声线或录音已变更，请重新核听');
    session = submitTextTurn('football', session, session.choices[0]);
  }
});

test('改题、离开和快速连点停止旧音频，旧事件不会覆盖下一段', async () => {
  const plays = [];
  const reader = createCoachReader(url => {
    const audio = { url, play() {}, pause() { audio.paused = true; }, removeAttribute() {}, load() {} };
    plays.push(audio);
    return audio;
  });
  const btn = () => ({
    label: {}, querySelector() { return this.label; },
    addEventListener(key, fn) { this[key] = fn; }, setAttribute(key,val) { this[key] = val; },
  });
  const first = btn(), second = btn(), initial = startTextDemo('football');
  reader.bind(first, initial);
  await first.click();
  assert.equal(first['aria-pressed'], 'true');
  reader.bind(second, submitTextTurn('football', initial, '回防'));
  assert.equal(plays[0].paused, true);
  await second.click();
  assert.match(plays[1].url, /play-2.mp3$/);
  plays[0].onended();
  assert.equal(second['aria-pressed'], 'true');
  await second.click();
  assert.equal(second['aria-pressed'], 'false');
  assert.equal(plays[1].paused, true);
  await second.click();
  plays[2].onerror();
  assert.equal(second.label.textContent, '重试播放');
  await second.click();
  reader.stop();
  assert.equal(plays[3].paused, true);
});

test('Leo 的语音通话随教练的问题切换球场，重复识别、打断、用户引用题号不会跳题', async () => {
  const { nextCoachRound, coachMatch } = await import('../src/coach-match.js');
  let round = 0;
  const hear = event => { round = nextCoachRound(round, event); return round; };
  assert.equal(hear({ type: 'agent_joined' }), 0);
  assert.equal(hear({ type: 'knowledge_hit', code: 'football.declined' }), 0);
  assert.equal(coachMatch(0), null);
  assert.equal(hear({ type: 'final_transcript', text: '第五题，怎么选？' }), 0);
  const shots = ['turnover', 'counter', 'press', 'lead', 'miss', 'whistle'];
  for (let i = 0; i < shots.length; i++) {
    const code = i === 0 ? 'consent' : i === 5 ? 'result' : 'round_' + i;
    const event = { type: 'knowledge_hit', code: 'football.' + code };
    assert.equal(hear(event), i + 1);
    assert.equal(hear(event), i + 1);
    assert.equal(hear({ type: 'tts_text', role: 'user', text: '第五题，上一题' }), i + 1);
    assert.equal(hear({ type: 'tts_text', interrupted: true, text: '第五题，等下' }), i + 1);
    assert.equal(hear({ type: 'knowledge_hit', code: 'football.consent' }), i + 1);
    const pitch = coachMatch(round);
    assert.ok(pitch.image.includes('/football/' + shots[i] + '.webp'));
    assert.ok(pitch.title && pitch.cue && pitch.scores.includes('蓝队'));
  }
  assert.equal(nextCoachRound(1, { type: 'tts_text', text: '你会自己射门。' + rounds[2].question }), 3);
  assert.equal(nextCoachRound(3, { type: 'tts_text', text: '你想守住领先优势。' + rounds[4].question }), 5);
  assert.equal(nextCoachRound(2, { type: 'tts_text', text: '第 4 题，比赛还剩几分钟。' }), 4);
  assert.equal(nextCoachRound(4, { type: 'tts_text', text: '五道题里，你有两次选择突破。你的球风偏主动进攻型。' }), 6);
});

test('来电或切走网页暂停 Leo 时，恢复读题按钮，旧音频不会自己续播', async () => {
  let clip;
  const reader = createCoachReader(() => {
    clip = { play() {}, paused: false, pause() { this.paused = true; },
      removeAttribute(key) { this.cleared = key; }, load() {} };
    return clip;
  });
  const button = { label: {}, querySelector() { return this.label; },
    addEventListener(k, fn) { this[k] = fn; }, setAttribute(k, value) { this[k] = value; } };
  reader.bind(button, startTextDemo('football'));
  await button.click();
  const previous = clip;
  previous.pause();
  previous.onpause();
  assert.equal(button.label.textContent, '听教练读题');
  assert.equal(button['aria-pressed'], 'false');
  assert.equal(previous.cleared, 'src');
  await button.click();
  previous.onerror();
  previous.onpause();
  assert.equal(button['aria-pressed'], 'true');
  reader.stop();
  assert.ok(clip.paused);
});

test('公开的通话样本从同意开场到报告按五个不同场景推进', async () => {
  const record = JSON.parse(await readFile(new URL('../public/evidence/football/observations.json', import.meta.url)));
  const current = record.runs[0];
  const { nextCoachRound } = await import('../src/coach-match.js');
  const { plays, fullTime } = await import('../src/football/scenes.js');
  assert.equal(current.speaker, coachVoice.name);
  assert.equal(current.tts, coachTts);
  assert.equal(current.turns.length, 6);
  let round = 0;
  const scenes = [...plays, fullTime];
  for (const turn of current.turns) {
    round = nextCoachRound(round, { type: 'knowledge_hit', code: turn.event });
    assert.equal(scenes[round - 1].shot, turn.shot);
    assert.equal(nextCoachRound(round, { type: 'tts_text', text: turn.reply }), round);
  }
  assert.equal(round, 6);
  assert.ok(current.cleanup.sessionEnded);
  const bytes = await readFile(new URL('../public/evidence/football/leo-result.wav', import.meta.url));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.equal(bytes.readUInt32LE(24), 16000);
});

test('用新录音的内容指纹更新缓存，回访者能听到第三题和第五题的新台词', async () => {
  const urls = [];
  const reader = createCoachReader(url => {
    urls.push(url);
    return { play() {}, pause() {}, removeAttribute() {}, load() {} };
  });
  let session = startTextDemo('football');
  for (const n of [1, 2, 3, 4, 5]) {
    if (n === 3 || n === 5) {
      const button = {
        querySelector() { return {}; },
        addEventListener(key, fn) { this[key] = fn; },
        setAttribute() {},
      };
      reader.bind(button, session);
      await button.click();
      const url = new URL(urls.at(-1), 'https://test.invalid/');
      const relative = 'assets/leo/play-' + n + '.mp3';
      assert.ok(url.pathname.endsWith('/' + relative));
      const mp3 = await readFile(new URL('../public/' + relative, import.meta.url));
      assert.equal(url.searchParams.get('v'), createHash('sha256').update(mp3).digest('hex').slice(0, 8));
    }
    session = submitTextTurn('football', session, session.choices[0]);
  }
  assert.equal(urls.length, 2);
  reader.stop();
});

test('Leo 邀请时只预取首图，省流量模式和失效的上一题不额外下载', async t => {
  const { warmNextPlay, coachMatch } = await import('../src/coach-match.js');
  const images = [];
  const connection = { saveData: true };
  for (const [key, value] of Object.entries({
    navigator: { connection },
    Image: class {
      dataset = {};
      constructor() { images.push(this); }
      async decode() { this.decoded = true; }
    },
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]);
  }
  warmNextPlay(0, null);
  assert.equal(images.length, 0);
  connection.saveData = false;
  warmNextPlay(0, null);
  warmNextPlay(0, null);
  warmNextPlay(1, null);
  assert.equal(images.length, 1);
  const opening = images[0];
  assert.equal(opening.fetchPriority, 'low');
  assert.ok(opening.decoded);
  assert.match(opening.src, /turnover\.webp$/);
  assert.ok(coachMatch(1).image.includes('sizes="' + opening.sizes + '"'));
  assert.ok(coachMatch(1).image.includes('srcset="' + opening.srcset + '"'));
  opening.onerror();
  warmNextPlay(0, null);
  assert.equal(images.length, 2);
  let loaded;
  const view = { sizes: '96vw', isConnected: true, addEventListener(type, f) { loaded = f; } };
  warmNextPlay(1, view);
  assert.equal(images.length, 2);
  view.isConnected = false;
  loaded();
  assert.equal(images.length, 2);
  warmNextPlay(1, { sizes: '96vw', isConnected: true, complete: true });
  assert.equal(images.length, 3);
  assert.equal(images[2].sizes, '96vw');
  assert.match(images[2].src, /counter\.webp$/);
});

test('实测录音、公开逐轮记录和五个场景仍与教练当前的问法对应', async () => {
  const { browserRun } = JSON.parse(await readFile('public/evidence/football/observations.json', 'utf8'));
  const { plays, fullTime } = await import('../src/football/scenes.js');
  assert.equal(browserRun.inputCount, 6);
  assert.equal(browserRun.speechSegments, 7);
  assert.equal(browserRun.speaker, coachVoice.name);
  assert.equal(browserRun.tts, coachTts);
  assert.equal(browserRun.cleanup.track, 'ended');
  assert.equal(browserRun.cleanup.endStatus, 200);
  assert.equal(browserRun.turns.length, 6);
  for (const [index, { reply, shot }] of browserRun.turns.entries()) {
    assert.equal(shot, [...plays, fullTime][index].shot);
    if (index < rounds.length) assert.ok(reply.endsWith(rounds[index].question), '请重新核对已更新的球场问法');
  }
  const { excerpt } = browserRun;
  const bytes = await readFile('public/evidence/football/' + excerpt.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), excerpt.sha256);
  assert.equal(bytes.readUInt32LE(24), excerpt.sampleRate);
  const { projectsView } = await import('../src/reading.js');
  const html = projectsView('football');
  assert.ok(html.includes(browserRun.turns[2].reply));
  assert.ok(html.includes(excerpt.file));
});

test('同组输入的两次通话都保留，长句复测录音与对话判定一致', async () => {
  const { splitAnswerCheck: sample } = JSON.parse(await readFile('public/evidence/football/observations.json', 'utf8'));
  const { groundedReply } = await import('../runtime/agent/grounded-replies.mjs');
  assert.equal(sample.before.events.filter(event => event === 'football.retry_2').length, 2);
  assert.equal(sample.before.report, false);
  const { after, excerpt } = sample;
  assert.equal(after.turns.length, 6);
  assert.equal(after.events.at(-1), 'football.result');
  assert.equal(after.speaker, coachVoice.name);
  const turns = [];
  for (const [i, turn] of after.turns.entries()) {
    turns.push(turn.caption);
    const reply = groundedReply({ turns, language: 'zh', scenario: 'football' });
    assert.equal(reply.id, after.events[i]);
    assert.equal(reply.text, turn.coach);
  }
  const bytes = await readFile('public/evidence/football/' + excerpt.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), excerpt.sha256);
  assert.equal(bytes.readUInt32LE(24), excerpt.sampleRate);
  const page = await readFile('evidence/football/index.html', 'utf8');
  assert.ok(page.includes(excerpt.file) && page.includes('id="pass"'));
  const { projectsView } = await import('../src/reading.js');
  assert.ok(projectsView('football').includes('evidence/football/#pass'));
});
