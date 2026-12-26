import { Articulation } from './articulation.js';

export class ReplyAudio {
  constructor(blocked) {
    this.context = new AudioContext({ latencyHint: 'interactive' });
    this.output = this.context.createGain();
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
    this.source.connect(this.output);
    this.lips = new Articulation(this.context, this.source);
    this.blocked(this.context.state !== 'running');
  }

  silence(muted) {
    this.output.gain.value = muted ? 0 : .88;
  }

  sample() {
    if (this.output.gain.value > 0) return this.lips?.sample();
  }

  detach() {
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
