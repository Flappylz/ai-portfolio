import test from 'node:test';
import assert from 'node:assert/strict';
import { gestures, requestGesture, lipShape, nextPose, canvasPainter } from '../src/companion/motion.js';
import { CompanionSession, companionRequest } from '../src/companion/session.js';
import { companionMethod, companionMetadata, maxMessage } from '../runtime/agent/companion-profile.mjs';
import { astra, flash } from '../runtime/agent/voice-profile.mjs';
import { companionProject } from '../src/data/projects.js';
import { companionView } from '../src/companion/view.js';
import { projectsView } from '../src/reading.js';
import { frameClock } from '../src/companion/frame-clock.js';

test('公开页面与说明使用相同的五个动作和会话限制', () => {
  const html = companionView(companionProject);
  const detail = projectsView('companion');
  for (const [name, label] of Object.entries(gestures)) {
    assert.ok(html.includes('data-pose="' + name + '">' + label + '<'));
    assert.ok(detail.includes('「' + label + '」'));
    assert.equal(requestGesture(label), name);
  }
  assert.ok(html.includes('maxlength="' + maxMessage + '"'));
  assert.doesNotMatch(html, /摄像头权限|自动开麦|文字模拟|挥手|比心/);
});

test('否定、引用和讨论动作含义时不自动表演', () => {
  for (const [message, pose] of [['眨一只眼吧', 'wink'], ['别摇头，点一下头吧', 'nod'],
    ['能微笑吗', 'smile'], ['请你摇摇头', 'no'], ['小关，请凑近一点', 'closer']]) {
    assert.equal(requestGesture(message), pose);
  }
  for (const message of ['不要眨眼', '别点头', '他在摇头', '点头是什么意思', '你会挥手吗', '笑话',
    '不用靠近', '请问如何识别微笑', '我在点头', '点头之交', '你会比心吗']) assert.equal(requestGesture(message), undefined);
});

test('没有声音就用原始表情，发音强度切换到对应邻近口型', () => {
  assert.deepEqual(lipShape(), [-1, -1, 0]);
  assert.deepEqual(lipShape({ energy: 0, open: 1 }), [-1, -1, 0]);
  assert.deepEqual(lipShape({ energy: .8, open: .18, round: .65, wide: 0 }), [-1, 4, 1]);
  assert.deepEqual(lipShape({ energy: .9, open: .21, round: 0, wide: .6 }), [-1, 3, 1]);
  assert.deepEqual(lipShape({ energy: 1, open: 1, round: 0, wide: 0 }), [1, 2, 1]);
  assert.equal(nextPose('thinking', 'listen', 0), 'think');
  assert.equal(nextPose('speaking', 'listen', 0), 'speak');
  assert.equal(nextPose('hearing', 'listen', 0), 'nod');
});

test('说话时只取同一帧的口型区，安静时不画嘴部补丁', t => {
  const draws = [];
  const make = () => {
    const ctx = { setTransform() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }),
      drawImage(...args) { draws.push(args); } };
    return { getContext: () => ctx };
  };
  t.after(() => { delete globalThis.document; });
  globalThis.document = { createElement: make };
  const paint = canvasPainter(make());
  const frame = {};
  paint(frame);
  assert.deepEqual(draws, [[frame, 0, 0, 512, 512, 0, 0, 512, 512]]);
  draws.length = 0;
  paint(frame, { energy: .9, round: .8, wide: 0, open: .5 });
  assert.deepEqual(draws[1], [frame, 512, 336, 256, 168, 0, 0, 256, 168]);
  assert.deepEqual(draws[2], [frame, 768, 336, 256, 168, 0, 0, 256, 168]);
  assert.deepEqual(draws.at(-1).slice(1), [128, 208]);
});

test('确认网页请求在共享签发服务后选中小关并锁定用户选的模型', () => {
  for (const [requested, model] of [[undefined, astra], ['unknown', astra], [flash, flash]]) {
    const data = companionMetadata(companionRequest(requested));
    assert.equal(data.scenario, 'companion');
    assert.equal(data.fastModel, model);
    assert.equal(data.slowModel, model);
    assert.equal(data.voiceConfig.maxCallTime, 180);
    assert.equal(data.voiceConfig.allowInterruption, true);
    assert.equal(data.voiceConfig.groundedFastPath, false);
  }
});

test('没入会不能发消息；打断、结束、迟到的音轨和旧消息均有边界', async t => {
  const calls = [], commands = [];
  const session = new CompanionSession({});
  const old = globalThis.fetch;
  t.after(() => { globalThis.fetch = old; });
  globalThis.fetch = async url => { calls.push(url); return new Response(null, { status: 200 }); };
  await assert.rejects(session.command('greet'), /NO_ROOM/);
  Object.assign(session, {
    base: 'https://test.invalid', session: { sessionId: 'test' }, joined: true, agent: 'voice',
    room: { disconnect: async () => calls.push('disconnect'), localParticipant: {
      publishTrack: async () => calls.push('publish'),
      unpublishTrack: async () => calls.push('unpublish'),
      performRpc: async ({ destinationIdentity, method, payload }) => {
        assert.equal(destinationIdentity, 'voice');
        assert.equal(method, companionMethod);
        commands.push(JSON.parse(payload));
        return commands.length === 3 ? 'limit' : 'stopped';
      },
    } },
  });
  await session.command('text', '第一题');
  await session.command('interrupt');
  await assert.rejects(session.command('text', '第二题'), /LIMIT/);
  assert.deepEqual(commands.map(x => [x.type, x.seq]), [['text', 1], ['interrupt', 2], ['text', 3]]);
  await session.publish({ stop: () => calls.push('stop') });
  session.close();
  session.close();
  await session.publish({ stop: () => calls.push('stale') });
  await assert.rejects(session.command('text', '过期'), /NO_ROOM/);
  assert.deepEqual(calls, ['publish', 'stop', 'unpublish', 'disconnect', 'https://test.invalid/api/voice/end', 'stale']);
});

test('重复启动和暂停不会留下独立刷帧任务', t => {
  let id = 0;
  const pending = new Set();
  t.after(() => { delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; });
  globalThis.requestAnimationFrame = () => { pending.add(++id); return id; };
  globalThis.cancelAnimationFrame = handle => pending.delete(handle);
  const clock = frameClock(() => {});
  clock.start();
  clock.start();
  assert.equal(pending.size, 1);
  clock.stop();
  clock.stop();
  assert.equal(pending.size, 0);
});

test('画面字幕只认本轮输出音轨，打断后忽略迟到的字和访客语音', async () => {
  const captions = [];
  const session = new CompanionSession({ onEvent: event => captions.push(event.text) });
  session.audioId = 'voice';
  session.agent = 'xiaoguan';
  const stream = id => ({
    info: { attributes: { 'lk.transcribed_track_id': id } },
    async *[Symbol.asyncIterator]() {
      yield '换个';
      yield '问题';
      session.captionEpoch++;
      yield '迟到的声音';
    },
  });
  await session.captionStream(stream('voice'), 'visitor');
  await session.captionStream(stream('mic'), 'xiaoguan');
  await session.captionStream(stream('voice'), 'xiaoguan');
  session.close();
  await session.captionStream(stream('voice'), 'xiaoguan');
  assert.deepEqual(captions, ['换个', '换个问题']);
});

test('中文整段到达也从第一句显示，静音不向后跳，打断时立刻清空', async () => {
  const { CaptionTrack } = await import('../src/companion/captions.js');
  let line;
  const track = new CaptionTrack(text => { line = text; });
  track.update('你先说说最近一次产品决策。什么证据让你改变了想法？');
  for (let i = 0; i < 160; i++) track.sample(i / 30, 0);
  assert.equal(line, '你先说说最近一次产品决策。');
  for (let i = 160; i < 250; i++) track.sample(i / 30, .55);
  assert.equal(line, '什么证据让你改变了想法？');
  track.clear();
  assert.equal(line, '');
});
