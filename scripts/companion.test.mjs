import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gestures, requestGesture, lipShape, lipMixer, nextPose, canvasPainter } from '../src/companion/motion.js';
import { displayTranscript } from '../src/companion/dialogue.js';
import { CompanionSession, companionRequest } from '../src/companion/session.js';
import { companionMethod, companionMetadata, maxMessage } from '../runtime/agent/companion-profile.mjs';
import { astra, flash } from '../runtime/agent/voice-profile.mjs';
import { companionProject } from '../src/data/projects.js';
import { companionView, starters } from '../src/companion/view.js';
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

test('通话状态与两个操作可区分，开麦和打字共用隐私说明', () => {
  const html = companionView(companionProject);
  assert.match(html, /role="status" data-xm-status>麦克风已关闭</);
  assert.match(html, /data-xm-end hidden>.*<span data-xm-end-label>结束通话<\/span><\/button>/);
  assert.match(html, /data-xm-stop hidden>打断小关<\/button>/);
  assert.match(html, /id="xm-mic-hint">关麦只关闭你的声音。.*打断小关/);
  for (const [, message] of starters) assert.ok(html.includes(message));
  const group = html.match(/<div class="xm-commands" role="group"[^>]*aria-describedby="([^"]+)">([\s\S]*?)<\/form>/);
  assert.ok(group && html.includes('id="' + group[1] + '"'));
  assert.match(group[2], /data-xm-mic>[\s\S]*data-xm-form>[\s\S]*data-xm-input aria-label="给小关发消息".*enterkeyhint="send"/);
});

test('手机保留状态栏，话题和记录排在通话控件之后，输入框有滚动余量', async () => {
  const css = await readFile(new URL('../src/companion/stage.css', import.meta.url), 'utf8');
  const phone = css.split('@media(max-width: 740px), (max-height: 600px) {')[1];
  assert.doesNotMatch(phone, /\.xm-top\s*\{[^}]*display:\s*none/);
  assert.match(phone, /\.xm-center\s*\{[^}]*order:\s*1\b/);
  assert.match(phone, /\.xm-conversation\s*\{[^}]*reading-flow:\s*flex-visual/);
  assert.match(phone, /\[data-xm-input\]\s*\{[^}]*scroll-margin-block:/);
  assert.doesNotMatch(css, /\.xm-commands\s*\{[^}]*position:\s*(fixed|sticky|absolute)/);
  assert.match(css, /\.xm-frame\s*\{[^}]*aspect-ratio:\s*3\s*\/\s*4/);
  assert.match(css, /\.xm-overlay\s*\{[^}]*grid-area:\s*1 \/ 1 \/ 2 \/ 2/);
  assert.doesNotMatch(css, /\.xm-overlay\s*\{[^}]*position:\s*absolute/);
  assert.match(phone, /\.xm-gestures button\s*\{[^}]*min-width:\s*76px/);
});

test('数字人声明、沉浸和暂停随画面定位，窄屏不再把角标移到动作栏', async () => {
  const html = companionView(companionProject);
  const frame = html.match(/<div class="xm-frame">([\s\S]*?)<\/div>\s*<\/div>/)?.[1];
  assert.ok(frame);
  assert.match(frame, /data-xm-screen[\s\S]*class="xm-badge">AI 数字人<\/span>/);
  assert.match(frame, /data-expand-field="companion" aria-label="沉浸模式" aria-pressed="false"/);
  assert.match(frame, /data-xm-motion aria-label="暂停画面"/);
  const css = await readFile(new URL('../src/companion/stage.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.xm-overlay\s*\{[^}]*grid-area:\s*1\s*\/\s*2/);
  assert.match(css, /\.xm-frame\s*\{[^}]*display:\s*grid/);
  const landscape = css.split('@media(min-width: 568px) and (max-height: 600px) {')[1];
  assert.match(landscape, /\.xm-layout\s*\{[^}]*grid-template-columns:/);
  assert.match(landscape, /\[data-field-view="wide"\] \.xm-frame\s*\{[^}]*75svh/);
});

test('语音记录只清理分句起点的重复主语，保留叠字、语气、引语和正常代词', () => {
  assert.equal(displayTranscript('你你能当面试官吗？'), '你能当面试官吗？');
  assert.equal(displayTranscript('我我想试试，我们我们可以聊聊吗？'), '我想试试，我们可以聊聊吗？');
  for (const sentence of ['你明早有空吗？', '你陪我练一道题吗？', '我想想，好好聊聊。', '不不不，慢慢来。', '嗯嗯，哈哈哈！',
    '他说“你你能”听起来很奇怪。', '你你我我', '对对对，就是这个。', '我，我想问个问题。']) {
    assert.equal(displayTranscript(sentence), sentence);
  }
});

test('否定、引用和讨论动作含义时不自动表演', () => {
  for (const [message, pose] of [['眨一只眼吧', 'wink'], ['别摇头，点一下头吧', 'nod'],
    ['能微笑吗', 'smile'], ['请你摇摇头', 'no'], ['小关，请凑近一点', 'closer']]) {
    assert.equal(requestGesture(message), pose);
  }
  for (const message of ['不要眨眼', '别点头', '他在摇头', '点头是什么意思', '你会挥手吗', '笑话',
    '不用靠近', '请问如何识别微笑', '我在点头', '点头之交', '你会比心吗']) assert.equal(requestGesture(message), undefined);
});

function distribution(shape) {
  const values = Array(9).fill(0);
  if (!shape) values[0] = 1;
  else shape.ids.forEach((id, i) => { values[id] = shape.weights[i]; });
  return values;
}

test('静音、圆唇、展唇与张口各自对应本帧的正确视图', () => {
  assert.equal(lipMixer()(undefined, 0), null);
  assert.equal(lipMixer()({ energy: 0, open: 1 }, 0), null);
  for (const [i, [x, y]] of [[0,0], [.19,0], [.43,0], [.68,0], [1,0],
    [.10,1], [.42,1], [.81,.85], [.41,-1]].entries()) {
    const mapped = distribution(lipShape(x, y));
    assert.ok(mapped[i] > .99999);
  }
  assert.equal(nextPose('thinking', 'listen', 0), 'think');
  assert.equal(nextPose('speaking', 'listen', 0), 'speak');
  assert.equal(nextPose('hearing', 'listen', 0), 'nod');
});

test('整个发音空间连续，跨过任意相邻三角形时不会跳回闭口', () => {
  for (let j = -20; j <= 20; j++) {
    let previous = distribution(lipShape(0, j / 20));
    for (let i = 1; i <= 400; i++) {
      const next = distribution(lipShape(i / 400, j / 20));
      assert.ok(next.every(v => v >= 0 && v <= 1));
      assert.ok(Math.abs(next.reduce((s,v) => s + v) - 1) < 1e-5);
      assert.ok(next.every((v,k) => Math.abs(v - previous[k]) <= .026));
      previous = next;
    }
  }
});

test('很小的音色变化不会跳动，打断后下颌连续收回，安静时不再绘制口型', () => {
  const mix = lipMixer();
  const pose = { energy: .8, open: .4, round: .36799, wide: .14 };
  for (let i = 0; i < 30; i++) mix(pose, i * 16);
  const before = distribution(mix(pose, 480));
  const after = distribution(mix({ ...pose, round: .36801 }, 496));
  assert.ok(after.every((value, i) => Math.abs(value - before[i]) < .001));
  const change = distribution(mix({ ...pose, round: .72, wide: 0 }, 512));
  assert.ok(change[6] > after[6] && change[6] < .72);
  assert.ok(mix(undefined, 528));
  assert.equal(mix(undefined, 692), null);
});

test('同一时长的下颌动作与刷新率无关', () => {
  const pose = { energy: .9, open: .28, round: .7, wide: .1 };
  function run(fps) {
    const mix = lipMixer();
    mix(pose, 0);
    for (let i = 1; i < fps / 15; i++) mix(pose, i * 1000 / fps);
    return distribution(mix(pose, 1000 / 15));
  }
  const baseline = run(30);
  for (const fps of [45, 60, 120]) assert.ok(run(fps).every((w, i) => Math.abs(w - baseline[i]) < 1e-6));
});

test('没有 WebGL 的浏览器保持高清全脸，嘴唇和下巴都取自同一帧', t => {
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
  assert.equal(paint(frame, undefined, 0), false);
  assert.deepEqual(draws, [[frame, 0, 0, 768, 1024, 0, 0, 768, 1024]]);
  draws.length = 0;
  assert.equal(paint(frame, { energy: .9, round: .8, wide: 0, open: .5 }, 128), true);
  assert.ok(draws.length > 12);
  assert.equal(draws.filter(([image]) => image === frame).length, 2);
  const atlas = draws[2][0];
  assert.equal(atlas.width, 1408);
  assert.equal(atlas.height, 1024);
  for (const [image, x, y, w, h] of draws.slice(2, -2)) {
    assert.equal(image, atlas);
    // The gentle onset includes the neutral mouth crop from the same frame.
    const neutral = x >= 192 && y >= 416 && x + w <= 608.01 && y + h <= 744.01;
    const pose = x >= 768 && y >= 0 && x + w <= 1408.01 && y + h <= 1024.01;
    assert.ok(w > 0 && h > 0 && (neutral || pose));
  }
  assert.ok(draws.slice(2, -2).some(([,x]) => x >= 768));
  assert.ok(draws.slice(2, -2).some(([,x]) => x < 768));
  assert.deepEqual(draws.at(-1).slice(1), [192, 416]);
  draws.length = 0;
  for (let i = 1; i <= 6; i++) {
    assert.equal(paint(frame, { energy: 1, round: .7, open: .34, touch: 1 }, 128 + 22*i), true);
  }
  // The decoder import stays cached even when both lip and cheek
  // textures are needed for the same frame.
  assert.equal(draws.filter(([image]) => image === frame).length, 6);
  assert.ok(draws.filter(args => args.length === 9)
    .every(args => args[3] >= 0 && args[4] >= 0 && args[7] >= 0 && args[8] >= 0));
  draws.length = 0;
  assert.equal(paint(frame, undefined, 400), false);
  assert.equal(draws.length, 1);
  paint.close();
});

test('逐帧的牙齿、嘴唇和下颌网格没有翻面，索引与每段影片一一对应', async () => {
  const { JawMesh, elements, project, vertexCount } = await import('../src/companion/jaw.js');
  const path = p => new URL('../' + p, import.meta.url);
  const clips = JSON.parse(await readFile(path('src/companion/clips.json'), 'utf8'));
  const info = JSON.parse(await readFile(path('src/companion/jaw.json'), 'utf8'));
  const bytes = await readFile(path('public/assets/xiaoguan/jaw-mesh.bin'));
  const mesh = new JawMesh(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length/2));
  assert.throws(() => new JawMesh(new Int16Array(3)));
  const buffer = new Float32Array(vertexCount * 9);
  let start = 0;
  for (const [name,[offset,count]] of Object.entries(info.spans)) {
    assert.equal(offset, start);
    assert.equal(count, clips[name].lengths.length);
    for (let i = 0; i < count; i++) {
      const points = mesh.at(name, i);
      for (let k = 0; k < 9; k++) {
        project(buffer, points, { ids: [k,k,k], weights: [1,0,0] });
        for (let j = 0; j < elements.length; j += 3) {
          const a = elements[j] * 9, b = elements[j+1] * 9, c = elements[j+2] * 9;
          const area = (buffer[b] - buffer[a]) * (buffer[c+1] - buffer[a+1])
            - (buffer[c] - buffer[a]) * (buffer[b+1] - buffer[a+1]);
          if (!(area < 0)) assert.fail([name,i,k,j,area].join('/'));
        }
      }
    }
    start += count;
  }
  assert.deepEqual(Object.keys(info.spans).sort(),Object.keys(clips).sort());
});

test('关麦只停止本地音轨，打断才向小关发送 interrupt', async () => {
  const session = new CompanionSession({});
  const events = [];
  const track = { stop() { events.push('stop'); } };
  Object.assign(session, { joined: true, session: { sessionId: 'test' }, track,
    room: { localParticipant: {
      unpublishTrack: async t => { assert.equal(t, track); events.push('unpublish'); },
      performRpc: async ({ payload }) => { events.push(JSON.parse(payload).type); return 'stopped'; },
    } },
  });
  session.stopMic();
  assert.equal(session.joined, true);
  assert.equal(session.track, null);
  assert.deepEqual(events, ['stop', 'unpublish']);
  await session.command('interrupt');
  assert.deepEqual(events, ['stop', 'unpublish', 'interrupt']);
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

test('闭双唇时保留圆唇、嘴角和下巴的运动，不突然切回静息微笑', async () => {
  const { JawMesh, elements, project, vertexCount } = await import('../src/companion/jaw.js');
  const path = p => new URL('../' + p, import.meta.url);
  const { spans } = JSON.parse(await readFile(path('src/companion/jaw.json'), 'utf8'));
  const bytes = await readFile(path('public/assets/xiaoguan/jaw-mesh.bin'));
  const mesh = new JawMesh(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2));
  const open = new Float32Array(vertexCount * 9);
  const sealed = new Float32Array(open.length);
  const skin = new Float32Array(vertexCount * 7);
  const mix = lipMixer();
  let shape;
  for (let i = 0; i < 36; i++) {
    shape = mix({ open: .34, energy: 1, round: .65, touch: i >= 29 ? 1 : 0 }, i * 1000 / 45);
  }
  assert.ok(shape.pose);
  assert.equal(shape.ids[0], 0);
  assert.ok(shape.weights[0] > .98);
  for (const [name, [, count]] of Object.entries(spans)) {
    for (let frame = 0; frame < count; frame++) {
      const points = mesh.at(name, frame);
      project(open, points, shape.pose);
      project(sealed, points, shape, skin);
      assert.equal(skin[6], 0); // lip midline
      assert.equal(skin[7*5 + 6], 0); // lip corner
      assert.ok(skin[7*6 + 6] > 8); // chin
      for (const v of [2, 3, 4, 5, 6, 7, 43, 52, 61]) {
        for (let i = 0; i < 6; i++) assert.equal(skin[7*v + i], open[9*v + 2 + i]);
      }
      // Commissures and chin must stay put. The lips have to touch.
      for (const point of [4, 5, 6]) {
        assert.equal(open[point * 9], sealed[point * 9]);
        assert.equal(open[point * 9 + 1], sealed[point * 9 + 1]);
      }
      const gap = v => (v[1] - v[10]) * 164;
      assert.ok(gap(sealed) > 0 && gap(sealed) < gap(open), name + ' ' + frame);
      for (let j = 0; j < elements.length; j += 3) {
        const a = elements[j] * 9, b = elements[j + 1] * 9, c = elements[j + 2] * 9;
        const area = (sealed[b] - sealed[a]) * (sealed[c + 1] - sealed[a + 1])
          - (sealed[c] - sealed[a]) * (sealed[b + 1] - sealed[a + 1]);
        assert.ok(area < 0);
      }
    }
  }
});

test('解码跟随视频结束信号换轨，静听时高刷屏不重复采样', async () => {
  const { Portrait } = await import('../src/companion/renderer.js');
  const portrait = Object.create(Portrait.prototype);
  const painted = [];
  let closed = false, samples = 0;
  const next = {
    info: { name: 'speak', duration: 2 }, ready: true, index: 0, sampleIndex: 0,
    take() { return {}; },
  };
  Object.assign(portrait, {
    current: { info: { duration: 2 }, ended: true, close() { closed = true; } },
    next, canvas: { dataset: {} }, time: .5, step: 1, total: 0, previous: 22,
    onGesture() {}, sample() { samples++; },
    paint(frame, motion, now, name, index) { painted.push([name, index]); return false; },
  });
  portrait.animate(42);
  assert.ok(closed);
  assert.equal(portrait.current, next);
  assert.equal(portrait.canvas.dataset.pose, 'speak');
  for (const t of [48, 54, 62, 68, 72]) portrait.animate(t);
  assert.equal(samples, 1);
  assert.equal(portrait.total, 1);
  next.index = next.sampleIndex = 1;
  portrait.animate(74);
  assert.equal(samples, 2);
  assert.equal(portrait.total, 2);
  assert.deepEqual(painted, [['speak', 0], ['speak', 1]]);
});

test('重读、短闭唇和迟到的元音都保留过渡，停止后不带着上一轮的嘴形重新开口', () => {
  const poses = [0, .19, .43, .68, 1, .10, .42, .81, .41];
  const opening = shape => shape
    ? shape.weights.reduce((sum,w,i) => sum + w * poses[shape.ids[i]], 0) : 0;
  for (const fps of [30, 45, 60, 90, 120, 144]) {
    const mix = lipMixer(), step = 1000 / fps;
    const ah = { open: .7, energy: 1, round: .23 };
    let t = 0, prior = 0;
    for (; t < 240; t += step) {
      const next = opening(mix(ah, t));
      assert.ok(next >= prior - .00001);
      assert.ok(next - prior <= Math.max(1000 / 60, step) * .006 + .00001);
      prior = next;
    }
    assert.ok(prior > .52);
    const mark = t;
    for (; t < mark + 100; t += step) {
      const next = opening(mix({ ...ah, touch: 1 }, t));
      assert.ok(next <= prior + .0001);
      assert.ok(prior - next < .008 * step);
      prior = next;
    }
    assert.ok(prior < .035, fps + ' Hz did not close');
    const release = opening(mix(ah, t));
    assert.ok(release >= prior && release - prior <= step * .006 + .0001);
    assert.equal(mix(undefined, t + 190), null);
    assert.ok(opening(mix(ah, t + 1000)) <= .1);
  }
});

test('低刷只补算两次显示之间真实经过的口型，闭唇和松开与 120 Hz 同时刻一致', () => {
  const slow = lipMixer(), reference = lipMixer();
  const vowel = { open: .58, round: .2, energy: .84 };
  for (let i = 0; i < 24; i++) {
    reference(vowel, i * 1000 / 120);
    slow(vowel, i * 1000 / 120);
  }
  const start = 23 * 1000 / 120;
  for (let j = 0; j < 6; j++) {
    const poses = [0, 1, 2, 3].map(i => ({ ...vowel, touch: j === 0 && i >= 1 ? 1 : 0 }));
    let expected;
    for (let i = 0; i < 4; i++) expected = reference(poses[i], start + (4*j+i+1) * 1000/120);
    const real = slow({ ...poses[3], history: poses.slice(0, 3) }, start + (j+1) * 1000/30);
    assert.ok(distribution(expected).every((n,i) => Math.abs(n-distribution(real)[i]) < 1e-6));
  }
});

test('后台计时器被节流时能出首帧，正常刷新到达后立即释放备用时钟，挂起后丢弃迟到消息', t => {
  let now = 0, raf = null, worker;
  const draws = [], clocks = [];
  const stub = (key, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  };
  stub('document', { hidden:false });
  stub('requestAnimationFrame', cb => { raf = cb; return 1; });
  stub('cancelAnimationFrame', () => { raf = null; });
  stub('performance', { now: () => now });
  stub('Worker', class {
    constructor() { worker = this; clocks.push(this); }
    postMessage() {}
    terminate() { this.disposed = true; }
  });
  const clock = frameClock(time => draws.push(time));
  t.after(() => clock.stop());
  clock.start();
  now = 11;
  worker.onmessage();
  assert.deepEqual(draws, [11]);
  now = 17;
  raf();
  assert.ok(worker.disposed);
  const stale = worker;
  now = 38;
  stale.onmessage();
  assert.deepEqual(draws, [11, 17]);
  clock.stop();
  now = 51;
  clock.start();
  now = 79;
  stale.onmessage();
  assert.equal(draws.at(-1), 51);
  worker.onmessage();
  assert.equal(draws.at(-1), 79);
  clock.stop();
  assert.ok(clocks.every(item => item.disposed));
  assert.equal(raf, null);
});
