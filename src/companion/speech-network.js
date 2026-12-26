// Streaming inference for the six continuous articulators. 25 ms of mono
// audio, 20 ms hop. No words, phoneme lexicon, user samples or native runtime.
export const hop = 320;
export const sampleRate = 16000;
export const lookAhead = 3;
const size = 512, bins = 40, windowSize = 400;
const width = 48, scales = [1, 2, 4, 8];
const mean = [.063, .037, .069, .30, .111, .048];
const scale = [.054, .039, .074, .201, .084, .037];
const vector = n => new Float32Array(n);
const from = (n, fn) => Float32Array.from({ length: n }, (_, i) => fn(i));
const windowFn = from(windowSize, i => .5 - .5 * Math.cos(2 * Math.PI * i / (windowSize - 1)));
const cosine = from(size / 2, i => Math.cos(2 * Math.PI * i / size));
const sine = from(size / 2, i => -Math.sin(2 * Math.PI * i / size));
const reversed = Uint16Array.from({ length: size }, (_, i) => {
  let v = 0;
  for (let bit = 1; bit < size; bit *= 2) v = 2 * v + Number(Boolean(i & bit));
  return v;
});

function filters() {
  const low = Math.log1p(60 / 700), high = Math.log1p(7400 / 700);
  const hz = i => 700 * Math.expm1(low + i / (bins + 1) * (high - low));
  return Array.from({ length: bins }, (_, i) => {
    const l = hz(i), m = hz(i + 1), r = hz(i + 2);
    const start = Math.ceil(l * size / sampleRate);
    const count = Math.ceil(r * size / sampleRate) - start;
    const weights = from(count, k => {
      const f = (start + k) * sampleRate / size;
      return Math.min((f - l) / (m - l), (r - f) / (r - m));
    });
    return { start, weights };
  });
}

const bank = filters();

export class SpeechFeatures {
  samples = vector(windowSize);
  real = vector(size);
  imag = vector(size);
  bands = vector(bins);

  push(pcm) {
    const { samples, real, imag, bands } = this;
    samples.copyWithin(0, hop);
    samples.set(pcm, windowSize - hop);
    let sum = 0;
    real.fill(0);
    imag.fill(0);
    for (let i = 0; i < windowSize; i++) {
      real[reversed[i]] = samples[i] * windowFn[i];
      sum += samples[i] * samples[i];
    }
    this.level = 10 * Math.log10(1e-12 + sum / windowSize);
    for (let half = 1; half < size; half *= 2) {
      const block = half * 2, stride = size / block;
      for (let base = 0; base < size; base += block) {
        for (let i = base, k = 0; i < base + half; i++, k += stride) {
          const j = i + half;
          const a = real[j] * cosine[k] - imag[j] * sine[k];
          const b = imag[j] * cosine[k] + real[j] * sine[k];
          real[j] = real[i] - a;
          imag[j] = imag[i] - b;
          real[i] += a;
          imag[i] += b;
        }
      }
    }
    for (let i = 0; i <= size / 2; i++) real[i] = real[i] * real[i] + imag[i] * imag[i];
    for (let b = 0; b < bins; b++) {
      const { start, weights } = bank[b];
      let power = 1e-7;
      for (let k = 0; k < weights.length; k++) power += weights[k] * real[start + k];
      bands[b] = 10 * Math.log10(power);
    }
    return bands;
  }
}

function layer(weights, input, output, offset) {
  const end = offset + input * output;
  return x => {
    let p = offset;
    for (let i = 0; i < output; i++) {
      let value = weights[end + i];
      for (let j = 0; j < input; j++) value += x[j] * weights[p++];
      x[input + i] = value;
    }
  };
}

// Four causal dilated blocks retain only the previous 30 feature steps.
// Storage is allocated once, outside the 50 Hz inference loop.
export class SpeechNetwork {
  constructor(weights, logits = false) {
    this.logits = logits;
    if (weights.length !== 30102 || !weights.every(Number.isFinite)) throw Error('Invalid speech weights');
    let offset = 0;
    const makeLayer = (input, output) => {
      const predict = layer(weights, input, output, offset);
      offset += (input + 1) * output;
      return predict;
    };
    this.input = makeLayer(bins, width);
    this.blocks = scales.map(d => ({
      d, history: Array.from({ length: d * 2 }, () => vector(width)),
      transform: makeLayer(width * 3, width),
    }));
    this.output = makeLayer(width, mean.length);
    this.buffer = vector(width * 4);
    this.prediction = vector(mean.length);
    this.reset();
  }

  reset() {
    this.time = 0;
    const silence = vector(bins).fill(-70);
    for (let j = 0; j < 30; j++) this.predict(silence);
  }

  predict(mel) {
    const { buffer: x, prediction } = this;
    for (let i = 0; i < bins; i++) x[i] = Math.max(-2.6, Math.min(2.6, (mel[i] + 18) / 20));
    this.input(x);
    for (let i = 0; i < width; i++) x[i] = Math.max(0, x[bins + i]);
    for (const { d, history, transform } of this.blocks) {
      const earlier = history[this.time % history.length];
      x.copyWithin(2 * width, 0, width);
      x.set(earlier);
      x.set(history[(this.time + d) % history.length], width);
      for (let i = 0; i < width; i++) earlier[i] = x[2 * width + i];
      transform(x);
      for (let i = 0; i < width; i++) x[i] = .65 * x[2 * width + i] + Math.max(0, x[3 * width + i]);
    }
    this.time++;
    this.output(x);
    for (let i = 0; i < mean.length; i++) prediction[i] = this.logits ? x[width + i] : x[width + i] * scale[i] + mean[i];
    return prediction;
  }
}
