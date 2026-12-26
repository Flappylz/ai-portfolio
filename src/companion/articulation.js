// Continuous mouth shapes from the remote voice, without buffering playback.
// These are acoustic cues, not a transcript or a categorical phoneme recognizer.
const rest = () => ({ open: 0, round: 0, wide: 0, energy: 0 });
const channels = ['open', 'round', 'wide', 'energy'];
const ramp = (lo, hi, x) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
const db = power => 10 * Math.log10(power);

// AnalyserNode uses a Blackman window and reports half the spectrum in dB.
// Double the one-sided power and compensate for the window's mean square.
const powerScale = 2 / (0.42 ** 2 + (0.5 ** 2 + 0.08 ** 2) / 2);

export class ArticulationFilter {
  constructor(sampleRate, fftSize = 2 ** Math.round(Math.log2(sampleRate * 0.023))) {
    this.fftSize = fftSize;
    this.edges = [90, 380, 680, 1180, 1510, 1910, 3100, 4700, 8000]
      .map(hz => Math.min(fftSize / 2, Math.ceil(hz * fftSize / sampleRate)));
    this.bands = new Float64Array(this.edges.length - 1);
    this.reset();
  }

  reset() {
    this.peak = -26;
    this.pose = rest();
    this.lastTime = undefined;
    return this.pose;
  }

  // Pass the same dB bins as getFloatFrequencyData and a clock in seconds.
  sample(spectrum, time) {
    if (time === this.lastTime) return this.pose;
    const dt = this.lastTime == null ? 1 / 60 : Math.max(0, time - this.lastTime);
    this.lastTime = time;
    const { bands, edges } = this;
    let power = 0;
    for (let b = 0; b < bands.length; b++) {
      let sum = 0;
      for (let i = edges[b]; i < edges[b + 1]; i++) {
        const value = spectrum[i];
        if (Number.isFinite(value)) sum += 10 ** (value / 10);
      }
      bands[b] = sum;
      power += sum;
    }

    // Follow speech volume, with an absolute floor so silence and a quiet
    // noise bed cannot turn into full-strength motion during long pauses.
    const level = db(powerScale * power);
    this.peak = Math.max(level, -26, this.peak - dt * 8);
    const energy = ramp(-53, -40, level) * ramp(this.peak - 31, this.peak + 2, level);
    const next = rest();
    if (energy > 0) {
      const [, low, jaw, middle, upper, front, bright, high] = bands;
      // Broad formant regions tolerate pitch variation. Strong middle bands
      // suggest 啊, a low second formant 乌/哦, and higher resonances 衣.
      const jawCue = ramp(-23, -6, db(jaw / power));
      const midLevel = db((middle + upper) / power);
      const midCue = ramp(-29, -9, midLevel) *
        Math.max(ramp(-38, -22, db(upper / power)), ramp(-17, -8, midLevel));
      const lowCue = ramp(-23, -9, db((low + jaw) / power));
      const treble = bright + high * 0.5;
      const frontCue = ramp(-35, -18, db((front + treble) / power));
      const hiss = ramp(0.25, 0.85, (front + bright + high) / power);
      // For closed vowels, rounding (鱼 vs 衣) moves upper resonances lower.
      const closed = 1 - ramp(-32, -15, db((jaw + middle + upper) / power));
      const spread = ramp(-7, 2, db(treble / (front + 1e-20)));
      const closeWide = closed * spread * ramp(-41, -23, db(treble / power));
      const closeRound = closed * (1 - spread) * ramp(-36, -21, db(front / power));
      const round = Math.max(closeRound, lowCue * (1 - midCue) * (1 - frontCue * 0.6)) * (1 - closeWide);
      const wide = Math.max(closeWide, frontCue * (1 - midCue * 0.8) * (1 - lowCue * 0.7)) * (1 - closeRound);
      next.open = energy * (1 - hiss * 0.8) * Math.min(1, 0.09 + 0.39 * jawCue + 0.53 * midCue + 0.1 * wide);
      next.round = energy * round;
      next.wide = energy * wide * (1 - hiss * 0.5);
      next.energy = energy;
    }

    // Exponential slewing in audio time, independent of the display refresh rate.
    const attack = Math.exp(-dt / 0.018);
    const release = Math.exp(-dt / (energy ? 0.034 : 0.023));
    for (const key of channels) {
      const delta = this.pose[key] - next[key];
      next[key] += delta * (delta > 0 ? release : attack);
      if (next[key] < 0.005) next[key] = 0;
    }
    // Opposing lip shapes share one range even during a fast 乌 → 衣 transition.
    const width = next.round + next.wide;
    if (width > next.energy) {
      next.round *= next.energy / width;
      next.wide *= next.energy / width;
    }
    this.pose = next;
    return next;
  }
}

export class Articulation {
  constructor(audioContext, mediaStreamSource) {
    this.context = audioContext;
    this.source = mediaStreamSource;
    this.filter = new ArticulationFilter(audioContext.sampleRate);
    this.analyser = audioContext.createAnalyser();
    this.analyser.fftSize = this.filter.fftSize;
    this.analyser.smoothingTimeConstant = 0; // The filter handles attack and release.
    this.spectrum = new Float32Array(this.analyser.frequencyBinCount);
    this.source.connect(this.analyser);
  }

  sample() {
    if (!this.source || this.context.state !== 'running') return this.filter.reset();
    this.analyser.getFloatFrequencyData(this.spectrum);
    return this.filter.sample(this.spectrum, this.context.currentTime);
  }

  dispose() {
    if (!this.source) return;
    try {
      this.source.disconnect(this.analyser);
    } catch (error) {
      // A room teardown can disconnect all branches before the display stops.
      if (error.name !== 'InvalidAccessError') throw error;
    }
    this.source = null;
    this.analyser = null;
    this.context = null;
    this.filter.reset();
  }
}
