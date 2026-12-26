import { loadSpeech, ReplyMotion, replyDelay } from './speech-motion.js';
import { Articulation } from './articulation.js';

export class ReplyAudio {
  constructor(blocked) {
    this.context = new AudioContext({ latencyHint: 'interactive' });
    this.output = this.context.createGain();
    // Compile and warm off the connection path. Never wait for portrait
    // assets before answering, joining the room or playing the first word.
    this.loading = Boolean(this.context.audioWorklet && globalThis.AudioWorkletNode);
    void loadSpeech(this.context).then(model => {
      this.loading = false;
      if (this.context.state === 'closed' || !model) return;
      this.model = model;
      this.startMotion();
    });
    this.silence(false);
    this.output.connect(this.context.destination);
    this.context.onstatechange = () => {
      if (this.context.state !== 'closed') blocked(this.context.state !== 'running');
    };
    this.blocked = blocked;
    this.resume();
  }

  resume() {
    const context = this.context;
    // Called in the click/submit handler, before awaiting network or mic.
    void context.resume().catch(() => { if (context.state !== 'closed') this.blocked(true); });
  }

  attach(track) {
    this.detach();
    // Chromium may leave a remote MediaStreamTrack silent until it has a
    // media sink. The only audible output is the Web Audio gain below.
    this.sink = document.createElement('audio');
    this.sink.muted = true;
    this.track = track;
    track.attach(this.sink);
    this.source = this.context.createMediaStreamSource(new MediaStream([track.mediaStreamTrack]));
    this.startMotion();
    // If the stream wins the race, use the analyser immediately and let
    // the model join on its own silent branch. The audible path must stay
    // connected and keep the same delay, even during the very first word.
    let audible = this.source;
    if (this.motion || this.loading) {
      this.delay = this.context.createDelay(.2);
      this.delay.delayTime.value = replyDelay;
      audible = this.source.connect(this.delay);
    }
    audible.connect(this.output);
    this.lips = new Articulation(this.context, audible);
    this.blocked(this.context.state !== 'running');
  }

  startMotion() {
    if (!this.model || !this.source || this.motion) return;
    try {
      this.motion = new ReplyMotion(this.context, this.source, this.model);
      if (this.muted) this.motion.reset(true);
    } catch { /* The analyser remains active if a worklet cannot start. */ }
  }

  silence(muted) {
    if (Boolean(this.muted) !== muted) this.motion?.reset(muted);
    this.muted = muted;
    this.output.gain.value = muted ? 0 : .88;
  }

  sample() {
    if (this.output.gain.value > 0) {
      const shape = this.motion?.sample();
      this.driver = shape ? 'neural' : 'acoustic';
      return shape || this.lips?.sample();
    }
  }

  detach() {
    this.motion?.dispose();
    this.motion = null;
    this.delay?.disconnect();
    this.delay = null;
    this.lips?.dispose();
    this.lips = null;
    this.source?.disconnect();
    this.track?.detach(this.sink);
    this.track = this.source = this.sink = null;
  }

  close() {
    this.silence(true);
    this.context.onstatechange = null;
    this.detach();
    void this.context.close().catch(() => {});
  }
}
