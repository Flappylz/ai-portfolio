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
