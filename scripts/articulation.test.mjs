import test from 'node:test';
import assert from 'node:assert/strict';
import { Articulation, ArticulationFilter } from '../src/companion/articulation.js';

const neutral = { open: 0, round: 0, wide: 0, energy: 0 };
// Sparse formant spectra in Hz and dB, independent of the analyser bin width.
const vowels = {
  啊: [[230, -29], [850, -29], [1320, -30], [1670, -35]],
  乌: [[230, -29], [590, -30], [840, -50], [3250, -80]],
  哦: [[245, -29], [610, -32], [860, -32], [3800, -65]],
  衣: [[230, -29], [460, -57], [2780, -64], [3580, -45]],
  鱼: [[230, -29], [460, -49], [2350, -46], [3580, -68]],
};

function spectrum(rate, tones = [], gain = 0) {
  const { fftSize } = new ArticulationFilter(rate);
  const data = new Float32Array(fftSize / 2).fill(-Infinity);
  for (const [hz, level] of tones) data[Math.round(hz * fftSize / rate)] = level + gain;
  return data;
}

test('中文元音在不同采样率和音量下保持主要嘴型', () => {
  for (const rate of [16000, 22050, 24000, 44100, 48000, 96000]) {
    for (const [name, shape] of Object.entries({ 啊: 'open', 乌: 'round', 哦: 'round', 衣: 'wide', 鱼: 'round' })) {
      for (const gain of [0, -12]) {
        const filter = new ArticulationFilter(rate);
        const bins = spectrum(rate, vowels[name], gain);
        const pose = filter.sample(bins, 0);
        assert.ok(pose[shape] > 0.3, `${name} onset at ${rate} Hz, ${gain} dB`);
        const steady = filter.sample(bins, 0.12);
        assert.ok(steady[shape] > 0.56);
        assert.equal(Math.max(steady.open, steady.round, steady.wide), steady[shape]);
      }
    }
  }
});

test('静音、直流分量和微弱底噪不会驱动嘴型，齿音保持小开口', () => {
  const filter = new ArticulationFilter(48000);
  const noise = spectrum(48000).fill(-88);
  noise[0] = 0;
  noise[40] = NaN;
  assert.deepEqual(filter.sample(noise, 0), neutral);
  assert.deepEqual(filter.sample(noise, 30), neutral);
  const hiss = filter.sample(spectrum(48000, [[6300, -30]]), 30.12);
  assert.ok(hiss.energy > 0.7 && hiss.open < 0.08);
});

test('按音频时钟防抖，30、60 和 120 Hz 的起音和停顿时长一致', () => {
  function run(fps) {
    const filter = new ArticulationFilter(48000);
    const sound = spectrum(48000, vowels.啊);
    const quiet = spectrum(48000);
    filter.sample(quiet, 0);
    const frames = [];
    for (let frame = 1; frame <= fps / 3; frame++) {
      const pose = filter.sample(frame <= fps / 6 ? sound : quiet, frame / fps);
      assert.deepEqual(filter.sample(quiet, frame / fps), pose);
      if (frame % (fps / 30) === 0) frames.push(pose.open);
    }
    assert.ok(frames[0] > 0.6 && frames[0] < frames[1]);
    assert.ok(frames[5] > 0.08 && frames[5] < 0.3);
    assert.ok(frames[7] < 0.02);
    assert.equal(frames[9], 0);
    return frames;
  }
  const baseline = run(30);
  for (const fps of [60, 120]) {
    run(fps).forEach((value, index) => assert.ok(Math.abs(value - baseline[index]) < 1e-6));
  }
});

test('圆唇与咧口快速切换时不超出混合范围', () => {
  const filter = new ArticulationFilter(44100);
  const bins = ['乌', '衣'].map(v => spectrum(44100, vowels[v]));
  for (let n = 0; n < 120; n++) {
    const pose = filter.sample(bins[n % 2], n / 60);
    for (const weight of Object.values(pose)) assert.ok(weight >= 0 && weight <= 1);
    assert.ok(pose.round + pose.wide <= pose.energy + 1e-6);
  }
});

test('分析支路跟随暂停和恢复，重复销毁不影响播放连接或轨道', () => {
  const branches = new Set(['playback']);
  const analyser = {
    get frequencyBinCount() { return this.fftSize / 2; },
    getFloatFrequencyData(bins) { bins.set(spectrum(48000, vowels.啊)); },
  };
  const context = { sampleRate: 48000, currentTime: 0, state: 'running', createAnalyser: () => analyser };
  const source = {
    connect(target) { branches.add(target); },
    disconnect(target) { assert.ok(branches.delete(target)); },
    mediaStream: { getTracks: () => [{ stop: () => assert.fail('audio track stopped') }] },
  };
  const driver = new Articulation(context, source);
  assert.ok(branches.has(analyser));
  assert.equal(analyser.fftSize, 1024);
  assert.equal(analyser.smoothingTimeConstant, 0);
  assert.ok(driver.sample().open > 0);
  context.state = 'suspended';
  assert.deepEqual(driver.sample(), neutral);
  context.state = 'running';
  assert.ok(driver.sample().open > 0);
  driver.dispose();
  driver.dispose();
  assert.deepEqual(driver.sample(), neutral);
  assert.deepEqual([...branches], ['playback']);
});

import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { SpeechFeatures, SpeechNetwork } from '../src/companion/speech-network.js';
import { SpeechMotion, articulationPose, replyDelay, sealConfidence } from '../src/companion/speech-motion.js';

async function parameters() {
  const file = new URL('../public/assets/xiaoguan/mandarin-v2.bin', import.meta.url);
  const bytes = await readFile(file);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
}

test('浏览器特征和网络与训练端独立计算的基准一致，重置不会残留上轮样本', async () => {
  const params = await parameters();
  assert.throws(() => new SpeechNetwork(params.subarray(0, 30101)));
  const net = new SpeechNetwork(params.subarray(0, 30102));
  const probe = Float32Array.from({ length: 45 * 320 + 80 }, (_, i) =>
    i < 3200 ? 0 : .12 * Math.sin(i * (.06 + .0000003 * i)) + .067 * Math.cos(.35 * i) + .04 * Math.sin(.16 * i));
  // Stored from the offline NumPy / PyTorch reference on this synthetic signal.
  const target = [.0376697, .0407917, .0881065, .2142064, .0011959, .0093368];
  const bands = [9.56711, -7.55112, -29.57050, -69.06416, -69.98418, -69.9992];
  for (let n = 0; n < 2; n++) {
    const fft = new SpeechFeatures();
    let vector, response;
    for (let j = 80; j < probe.length; j += 320) {
      vector = fft.push(probe.subarray(j, j+320));
      response = net.predict(vector);
    }
    assert.ok(response.every((v, i) => Math.abs(v - target[i]) < .00002));
    assert.ok(bands.every((v, i) => Math.abs(v - vector[7*i]) < .002));
    net.reset();
  }
});

test('在 44.1、48 和 96 kHz 的设备上，传给口型网络的是等时长的 16 kHz 单声道', async () => {
  const script = await readFile(new URL('../src/companion/channel.worklet.js', import.meta.url), 'utf8');
  for (const rate of [44100, 48000, 96000]) {
    const packets = [];
    let worklet;
    const context = { sampleRate: rate, currentTime: 0,
      AudioWorkletProcessor: class {
        port = { postMessage({ pcm, end }) { packets.push({ pcm: pcm.slice(), end }); } };
      },
      registerProcessor(name, Worklet) {
        assert.equal(name, 'reply-channel');
        worklet = new Worklet();
      },
    };
    runInNewContext(script, context);
    for (let i = 0; i < rate; i += 128) {
      context.currentTime = i / rate;
      const block = Float32Array.from({ length: Math.min(128, rate - i) }, (_, j) => (i+j) / rate);
      assert.equal(worklet.process([[block]], []), true);
    }
    assert.equal(packets.length, 50);
    packets.forEach(({ pcm, end }, i) => {
      assert.equal(pcm.length, 320);
      assert.ok(Math.abs(end - (i+1) / 50) < 1e-8);
      assert.ok(pcm.every((x, j) => Math.abs(x - (i*320+j)/16000) < .000001));
    });
  }
});

test('发音接近闭口和静音可以区分，丢失分析数据或打断时不会继续说话', async () => {
  const open = articulationPose([.10, .01, .01, .40, .1, .07], .9);
  const closed = articulationPose([.10, .18, .16, .40, .1, .07], .9);
  assert.ok(open.open > .4 && closed.open === 0 && closed.energy === .9);
  assert.ok(open.wide > 0 && open.round === 0);
  const stream = new SpeechMotion(await parameters());
  const silence = new Float32Array(320);
  const pcm = Float32Array.from(silence, (_, i) => Math.sin(i * .09) * .2);
  assert.ok(replyDelay > .06 && replyDelay < .10);
  for (let i = 1; i <= 60; i++) stream.push(i <= 20 ? silence : pcm, i * .02);
  assert.ok(stream.sample(1.19).energy > .5);
  // A temporary missed block should produce silence, not switch drivers.
  for (const t of [1.36, 1.50, 1.63]) {
    const pose = stream.sample(t);
    assert.equal(pose.energy, 0);
    assert.equal(pose.open, 0);
    assert.ok(!pose.touch);
  }
  assert.equal(stream.sample(2), undefined);
  stream.reset();
  assert.equal(stream.sample(1.2), undefined);
  for (let i = 1; i <= 40; i++) stream.push(silence, 1.2 + i * .02);
  assert.deepEqual(stream.sample(2), neutral);
});

test('连续的翘舌擦音保留小开口，同一预测在失去气流或静音时合唇', () => {
  const pose = [.13, .17, .17, .72, .02, .01];
  const hiss = articulationPose(pose, .97, 1);
  assert.ok(hiss.open >= .18 && hiss.open < .22 && hiss.round > .8);
  assert.equal(articulationPose(pose, .97, 0).open, 0);
  assert.equal(articulationPose(pose, 0, 1).open, 0);
  assert.equal(articulationPose([.13, .17, .04, .72, .02, .01], .97, 1).open, 0);
});

import { ReplyAudio } from '../src/companion/audio.js';

test('语音先于口型模型到达时不重接声音，迟到的模型只接管当前回复', async t => {
  const original = new Map();
  function plug(key, value) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  t.after(() => {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const weights = await parameters();
  const branch = () => ({
    links: [], connect(node) { this.links.push(node); return node; }, disconnect() { this.links = []; },
  });
  let finish, worklets = 0;
  plug('fetch', async () => ({ ok: true, arrayBuffer: async () => weights.slice().buffer }));
  plug('document', { createElement() { return {}; } });
  plug('MediaStream', class {});
  plug('AudioWorkletNode', class {
    constructor() {
      worklets++;
      return { ...branch(), port: { close() {} } };
    }
  });
  plug('AudioContext', class {
    currentTime = 1;
    sampleRate = 48000;
    state = 'running';
    destination = {};
    audioWorklet = { addModule: () => new Promise(ok => { finish = ok; }) };
    createGain() { return { ...branch(), gain: {} }; }
    createBiquadFilter() { return { ...branch(), frequency: {}, Q: {} }; }
    createMediaStreamSource() { return branch(); }
    createDelay() { return { ...branch(), delayTime: {} }; }
    createAnalyser() { return { ...branch(), frequencyBinCount: 512, getFloatFrequencyData(buffer) { buffer.fill(-100); } }; }
    async resume() {}
    async close() { this.state = 'closed'; }
  });
  const call = new ReplyAudio(() => {});
  const track = { attach() {}, detach() {} };
  call.attach(track);
  const { delay, output, source } = call;
  assert.equal(delay.delayTime.value, replyDelay);
  call.sample();
  assert.equal(call.driver, 'acoustic');
  call.silence(true);
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(worklets, 1);
  assert.ok(call.motion.muted);
  assert.equal(call.sample(), undefined);
  assert.equal(call.delay, delay);
  assert.equal(call.source, source);
  assert.deepEqual(delay.links, [output, call.lips.analyser]);
  call.silence(false);
  call.startMotion();
  assert.equal(worklets, 1);
  call.close();
  const ended = new ReplyAudio(() => {});
  ended.attach(track);
  ended.close();
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(worklets, 1);
  assert.equal(ended.motion, null);
});

test('闭唇由塞音和鼻音共同预测，强圆唇不会被误读成闭口', () => {
  assert.ok(sealConfidence([12, 0, -2, 0, 0, 0]) > .999);
  assert.ok(sealConfidence([0, 12, 0, 0, 0, 0]) > .999);
  assert.ok(sealConfidence([0, 0, 0, 0, 12, 0]) < .001);
  assert.equal(sealConfidence([1200,1200,1200,1200,1200,1200]), 1/3);
});

test('低刷新从现有 20 毫秒轨迹中找回短音节，长停顿、打断和新回合不重放历史', async () => {
  const motion = new SpeechMotion(await parameters());
  const vowel = { open:.63, round:0, wide:0, energy:.9 };
  const frames = [0, .02, .04, .06, .08, .10, .12].map((time,i) =>
    ({ ...vowel, time, touch:i===1 ? 1 : 0 }));
  motion.frames = frames;
  assert.equal(motion.sample(0).history, undefined);
  const pose = motion.sample(1/30);
  assert.equal(pose.history.length, 3);
  assert.ok(pose.history[1].touch > .8);
  assert.ok(pose.history[1].touch > pose.touch);
  assert.equal(motion.sample(.05).history, undefined);
  assert.equal(motion.sample(.11).history, undefined);
  motion.reset();
  motion.frames = frames;
  assert.equal(motion.sample(.14).history, undefined);
});

test('显示端短暂漏帧时只恢复最近 34 毫秒的发音姿态，不带回更早的闭唇', async () => {
  const motion = new SpeechMotion(await parameters());
  const vowel = { open: .62, round: 0, wide: .1, energy: .8 };
  // A missed 60 Hz frame can be followed by another missed callback.
  // Probe in audio time. The original 10 ms peak should never be replayed.
  const frames = Array.from({ length: 14 }, (_, i) =>
    ({ ...vowel, time: i * .01, touch: i === 1 || i === 4 ? 1 : 0 }));
  motion.frames = frames;
  motion.sample(0);
  const caught = motion.sample(.05);
  assert.equal(caught.history.length, 3);
  assert.ok((caught.history[0].touch ?? 0) < .01);
  assert.ok(caught.history[2].touch > .8);
  for (const [i, at] of [.0245, .033, .0415].entries()) {
    const point = motion.poseAt(at);
    assert.ok(Math.abs((point.touch ?? 0) - (caught.history[i].touch ?? 0)) < .0001);
  }
  assert.equal(motion.sample(.11).history, undefined);
  motion.reset();
  motion.frames = frames;
  assert.equal(motion.sample(.12).history, undefined);
});
