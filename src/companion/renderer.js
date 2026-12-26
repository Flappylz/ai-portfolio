import { frameClock } from './frame-clock.js';
import { ClipBank, decodeClip } from './decoder.js';
import { canvasPainter, gestures, nextPose } from './motion.js';

export class Portrait {
  constructor(canvas, { sample, onError, onGesture, onRate, signal }) {
    this.canvas = canvas;
    this.paint = canvasPainter(canvas);
    this.bank = new ClipBank(signal);
    this.signal = signal;
    this.sample = sample;
    this.onError = onError;
    this.onGesture = onGesture;
    this.onRate = onRate;
    this.phase = 'idle';
    this.step = 0;
    this.total = 0;
    this.clock = frameClock(now => {
      if (signal.aborted || this.paused || document.hidden) return;
      try { this.animate(now); } catch { this.recover(!this.native); }
    });
    document.addEventListener('visibilitychange', () => this.wake(), { signal });
    signal.addEventListener('abort', () => this.release(), { once: true });
    void this.start();
  }

  async start() {
    this.failed = false;
    try {
      this.want = '';
      const clip = await this.bank.load('listen');
      if (this.signal.aborted) return;
      this.upcoming(this.want || clip.name);
      this.wake();
      // Only the visible portrait is critical. Defer the rest and avoid
      // downloading the entire repertoire on a metered connection.
      if (!navigator.connection?.saveData) {
        for (const name of ['wink', 'nod', 'rest', 'speak', 'smile', 'think', 'no', 'closer']) {
          if (this.signal.aborted) return;
          await this.bank.load(name).catch(() => {});
        }
      }
    } catch {
      if (!this.signal.aborted) this.recover(false);
    }
  }

  release() {
    this.clock.stop();
    this.current?.close();
    this.next?.close();
    this.next = this.current = null;
  }

  recover(native) {
    this.release();
    if (native && !this.native) {
      this.native = true;
      void this.start();
    } else {
      this.failed = true;
      this.pending = this.want = '';
      this.onGesture('');
      this.onError();
    }
  }

  wake() {
    this.previous = this.measured = null;
    if (this.paused || document.hidden) {
      this.clock.stop();
      this.current?.pause?.();
    } else if (!this.failed) this.clock.start();
  }

  pause(value) {
    this.paused = value;
    this.wake();
  }

  async gesture(name) {
    if (this.failed || !Object.hasOwn(gestures, name)) return;
    this.pending = name;
    this.onGesture(name);
    try {
      await this.bank.load(name);
      if (this.pending !== name || this.signal.aborted) return;
      this.want = name;
      this.upcoming(name);
      this.pause(false);
    } catch {
      if (this.signal.aborted || this.pending !== name) return;
      this.pending = null;
      this.onGesture('');
      this.onError(name);
    }
  }

  upcoming(name) {
    if (this.next?.info.name === name) return;
    const info = this.bank.ready.get(name) || this.bank.ready.get('listen');
    if (!info) return;
    this.next?.close();
    this.next = decodeClip(info, this.native, retry => this.recover(retry));
    this.preparedAt = performance.now();
  }

  animate(now) {
    const delta = this.previous == null ? 0 : Math.min(.09, (now - this.previous) / 1000);
    this.previous = now;
    let speed = 1;
    if (this.current) {
      const left = this.current.info.duration - this.time;
      if (this.want && this.next?.ready) {
        // All clips meet at neutral. Finish a gesture before switching;
        // shorten only the lead-out of an idle pose to keep actions prompt.
        if (!this.explicit && this.time < .12) this.time = this.current.info.duration;
        else speed = this.explicit ? 1.5 : Math.min(3, 1 + left * 2.75);
      }
      this.time += delta * speed;
      if (!this.next && left < .5) this.upcoming(this.want || nextPose(this.phase, this.current.info.name, this.step));
    }
    if (this.next && !this.next.ready && now - this.preparedAt > 3200) return this.recover(!this.native);
    if ((!this.current || this.time >= this.current.info.duration) && this.next?.ready) {
      this.current?.close();
      this.current = this.next;
      this.next = null;
      this.time = 0;
      speed = 1;
      this.step++;
      this.lastIndex = -1;
      this.explicit = Boolean(this.want);
      if (this.want) {
        this.pending = this.want = '';
        this.onGesture(this.current.info.name);
      } else if (!this.pending) this.onGesture('');
      this.canvas.dataset.pose = this.current.info.name;
    }
    if (!this.current) return;
    const frame = this.current.take(this.time, speed);
    if (!frame) return;
    const shape = this.sample();
    if (this.current.needsPull || this.lastIndex !== this.current.index || shape?.energy || this.wasSpeaking) {
      this.paint(frame, shape);
    }
    const index = this.current.index;
    const changed = index != null && this.lastIndex !== index;
    this.wasSpeaking = Boolean(shape?.energy);
    // Count only newly presented decoded frames. No credit for display
    // callbacks, lip-only redraws, dropped frames or a stalled decoder.
    if (changed) {
      this.lastIndex = index;
      this.total++;
      if (!this.canvas.dataset.live) this.canvas.dataset.live = 'true';
      if (this.measured == null) {
        this.measured = now;
        this.base = this.total;
      } else if (now - this.measured >= 2000) {
        this.onRate(Math.round(1000 * (this.total - this.base) / (now - this.measured)));
        this.measured = now;
        this.base = this.total;
      }
    }
  }
}
