import { asset } from '../template.js';
import { SpeechFeatures, SpeechNetwork, lookAhead } from './speech-network.js';

const hopSeconds = .020;
const centerDelay = .0125 + lookAhead * hopSeconds;
export const replyDelay = centerDelay + .012;
const unit = x => Math.min(1, Math.max(0, x));
const neutral = () => ({ open: 0, round: 0, wide: 0, energy: 0 });
const sampleKeys = ['open', 'round', 'wide', 'energy'];

// Resolve a short labial seal independently of jaw height. A person can
// bring their lips together without snapping the whole jaw shut. The first
// two classes are bilabial stops and nasals, respectively.
export function sealConfidence(logits) {
  const max = Math.max(...logits);
  let contact = 0, sum = 0;
  for (let i = 0; i < logits.length; ++i) {
    const p = Math.exp(logits[i] - max);
    if (i < 2) contact += p;
    sum += p;
  }
  return contact / sum;
}

let pending;
export function warmSpeech() {
  if (!pending) {
    pending = fetch(asset('assets/xiaoguan/mandarin-v2.bin'), { signal: AbortSignal.timeout(8000) })
      .then(async r => {
        if (!r.ok) throw Error('Speech model unavailable');
        const bytes = await r.arrayBuffer();
        if (bytes.byteLength !== 2 * 30102 * 4) throw Error('Incomplete speech model');
        return new Float32Array(bytes);
      })
      .catch(() => { pending = null; return null; });
  }
  return pending;
}

// Learned articulators, in the order used when training: lower jaw, closure,
// pucker, lower lip, upper lip, stretch. Openness and mouth width are separate.
// The energy envelope gates quiet gaps; it does not drive the jaw.
export function articulationPose([jaw, closure, pucker, lower, upper, stretch], energy, air = 0) {
  // Rounded vowels involve closure and forward projection together. Keep
  // them distinct from a bilabial stop, which seals the lip boundaries.
  const seal = unit((closure - .092) / .060);
  const opening = .55 * (jaw - .015) / .155 + .28 * (lower - .03) / .55 +
    .19 * (upper - .025) / .215 - .22 * (closure - .01) / .115;
  const width = (pucker - .042) / .145 - (stretch - .034) / .085;
  const amount = unit(energy * 1.5);
  // A rounded fricative (e.g. sh) can look like lip contact to the
  // expression model, yet there is continuous high-frequency airflow.
  // Keep a small gap only with independent acoustic and visual evidence.
  const fricative = air * unit((pucker - .082) / .055) * unit((lower - .395) / .145);
  const open = Math.max(unit(opening) * (1 - seal), .205 * fricative) * amount;
  const shape = Math.min(amount, open * 6);
  return {
    open, round: unit(width) * shape, wide: unit(-width) * shape, energy,
  };
}

function interpolate(a, b, t) {
  const pose = {};
  for (const k of sampleKeys) pose[k] = a[k] + (b[k] - a[k]) * t;
  if (a.touch || b.touch) pose.touch = (a.touch || 0) * (1 - t) + (b.touch || 0) * t;
  return pose;
}

// Keep the audio clock throughout. A slow animation frame must not stretch
// or replay speech, and a delayed worklet packet must not reopen a cut turn.
export class SpeechMotion {
  constructor(weights) {
    this.net = new SpeechNetwork(weights.subarray(0, 30102));
    if (weights.length > 30102) this.contact = new SpeechNetwork(weights.subarray(30102), true);
    this.reset();
  }

  reset() {
    this.frames = [];
    this.sampled = undefined;
    this.fft = new SpeechFeatures();
    this.net.reset();
    this.contact?.reset();
    this.previousContact = 0;
    this.level = new Float32Array(lookAhead + 3).fill(-120);
    this.air = new Float32Array(lookAhead + 1);
    this.energy = 0;
    this.peak = -25;
  }

  push(pcm, end) {
    const features = this.fft.push(pcm);
    const face = this.net.predict(features);
    const levels = this.level;
    levels.copyWithin(1, 0, levels.length - 1);
    levels[0] = this.fft.level;
    // A brief bilabial or fricative mustn't end a word. Include one window
    // on either side of the target before deciding a pause is real.
    const level = Math.max(levels[lookAhead - 1] - 3, levels[lookAhead], levels[lookAhead + 1] - 3);
    this.peak = Math.max(-25, this.peak - .18, level);
    const gate = unit((level + 56) / 14) * unit((level - this.peak + 35) / 31);
    this.energy += (gate - this.energy) * (gate > this.energy ? .82 : .38);
    if (this.energy < .006) this.energy = 0;
    // FFT powers from the same 25 ms window. Compare 3–7.4 kHz to
    // broadband energy across the existing lookahead, without extra delay.
    let high = 0, total = 1e-7;
    for (let i = 2; i < 237; i++) {
      const power = this.fft.real[i];
      total += power;
      if (i >= 96) high += power;
    }
    this.air.copyWithin(1, 0);
    this.air[0] = unit((high / total - .045) / .18) * unit((levels[0] + 48) / 19);
    const frame = articulationPose(face, this.energy, Math.max(...this.air));
    if (this.contact) {
      const raw = sealConfidence(this.contact.predict(features));
      // Give isolated low-confidence frames no authority to close the
      // lips. Use the same 20 ms windows and lookahead as the face.
      const confidence = .7 * raw + .3 * this.previousContact;
      const amount = unit((confidence - .38) / .37);
      if (amount && this.energy > .035) frame.touch = amount * amount * (3 - 2 * amount);
      this.previousContact = raw;
    }
    frame.time = end + replyDelay - centerDelay;
    this.frames.push(frame);
    if (this.frames.length > 16) this.frames.shift();
    return frame;
  }

  sample(time) {
    const start = this.sampled;
    this.sampled = time;
    const pose = this.poseAt(time);
    const duration = time - start;
    // A 30/45 Hz display can miss a whole 20 ms model hop. Recover
    // intermediate targets from the existing audio timeline. Never run
    // the network a second time, replay a paused turn or look ahead.
    // Two missed ticks at 60 Hz leave about 50 ms to bridge. lipMixer
    // advances the jaw by at most 34 ms, so take only the most recent
    // 34 ms. Longer suspensions resume at the current pose.
    if (pose?.energy > 0 && duration > .019 && duration < .055) {
      const span = Math.min(duration, .034);
      const steps = Math.ceil(span / .009);
      pose.history = [];
      for (let i = 1; i < steps; i++) pose.history.push(this.poseAt(time - span * (1 - i / steps)));
    }
    return pose;
  }

  poseAt(time) {
    const frames = this.frames;
    if (!frames.length) return;
    const first = frames[0], last = frames.at(-1);
    if (time < first.time) return neutral();
    for (let i = 1; i < frames.length; i++) {
      const b = frames[i];
      if (time > b.time) continue;
      const a = frames[i - 1];
      return interpolate(a, b, unit((time - a.time) / (b.time - a.time)));
    }
    // A delayed worklet should settle to rest. Switching to a completely
    // different analyser for a single late frame caused visible jaw spikes.
    if (time - last.time > .46) return;
    return interpolate(last, neutral(), unit((time - last.time - .03) / .10));
  }
}

export function loadSpeech(context) {
  if (!context.audioWorklet || !globalThis.AudioWorkletNode) return Promise.resolve(null);
  const url = new URL('./channel.worklet.js?no-inline', import.meta.url);
  return Promise.all([context.audioWorklet.addModule(url), warmSpeech()])
    .then(([, weights]) => weights ? new SpeechMotion(weights) : null)
    .catch(() => null);
}

// This is a silent analysis branch of the *remote* track. No user
// microphone connection, PCM storage or upload. Native audio keeps playing
// even if an AudioWorklet is unavailable or its processor fails.
export class ReplyMotion {
  constructor(context, source, model) {
    this.model = model;
    this.context = context;
    this.source = source;
    this.reset(false);
    const tap = this.tap = new AudioWorkletNode(context, 'reply-channel', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: 1, channelCountMode: 'explicit',
    });
    tap.port.onmessage = ({ data: { pcm, end } }) => {
      if (!this.muted && end > this.after && end > context.currentTime - .3) model.push(pcm, end);
    };
    tap.onprocessorerror = () => this.dispose();
    // Two native low-pass sections keep frequencies above 8 kHz out of
    // the decimated signal. The original track bypasses both sections.
    this.filters = [.5412, 1.3066].map(q => {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = Math.min(6920, context.sampleRate * .46);
      filter.Q.value = 20 * Math.log10(q);
      return filter;
    });
    source.connect(this.filters[0]).connect(this.filters[1]).connect(tap);
    tap.connect(context.destination);
  }

  reset(muted) {
    this.muted = muted;
    this.after = this.context.currentTime;
    this.model.reset();
  }

  sample() {
    if (this.muted || !this.tap || this.context.state !== 'running') return;
    const time = this.context.currentTime;
    const heard = this.context.getOutputTimestamp?.().contextTime;
    const presentation = heard > time - .19 && heard <= time ? heard + .012 : time - .012;
    return this.model.sample(presentation);
  }

  dispose() {
    if (!this.tap) return;
    this.muted = true;
    this.tap.port.onmessage = null;
    this.tap.port.close();
    this.tap.onprocessorerror = null;
    this.tap.disconnect();
    for (const filter of this.filters) filter.disconnect();
    this.tap = null;
  }
}
