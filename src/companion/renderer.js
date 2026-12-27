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
    signal.addEventListener('abort', () => { this.release(); this.paint.close(); }, { once: true });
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
        for (const name of ['speak', 'rest', 'nod', 'wink', 'smile', 'think', 'no', 'closer']) {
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
    this.next = decodeClip(info, this.native, retry => this.recover(retry),
      (source, now, metadata) => this.videoFrame(source, now, metadata));
    this.preparedAt = performance.now();
  }

  videoFrame(source, now, metadata) {
    if (source !== this.current || this.paused || this.signal.aborted || document.hidden) return;
    try { this.drawNative(performance.now(), source.player, metadata); }
    catch { this.recover(false); }
  }

  // Only used while presentation callbacks are absent or have stalled.
  // Measure an unchanged-by-lips area on the completed output. A duplicate
  // paint, a clock tick or an advancing decoder counter earns no credit.
  changedPixels(source) {
    if (this.probe === null) return false;
    try {
      if (!this.probe) {
        const tile = document.createElement('canvas');
        tile.width = 80;
        tile.height = 48;
        this.probe = tile.getContext('2d', { willReadFrequently: true });
        this.probe.imageSmoothingEnabled = false;
      }
      this.probe.drawImage(this.canvas, 144, 112, 480, 288, 0, 0, 80, 48);
      const data = this.probe.getImageData(0, 0, 80, 48).data;
      const last = source.pixels;
      source.pixels = data;
      if (last) {
        let changes = 0;
        for (let i = 1; i < data.length; i += 4) {
          if (Math.abs(last[i] - data[i]) > 4 && ++changes >= 12) return true;
        }
      }
    } catch { this.probe = null; } // Readback may be unavailable. Keep playing.
    return false;
  }

  // A 45 fps atlas can span two or three display updates. While the
  // mouth is moving, sample the voice again on those intervening ticks.
  // Never advance video time, calibration or the decoded-frame counter here.
  updateLips(now, frame) {
    if (!this.wasSpeaking || now - this.mouthAt < 5) return;
    this.mouthAt = now;
    this.wasSpeaking = this.paint(frame, this.sample(), now, this.current.info.name, this.lastSample, true);
  }

  drawNative(now, frame, metadata) {
    const source = this.current;
    const { mediaTime, presentedFrames } = metadata || {};
    const notified = Number.isFinite(mediaTime) && mediaTime >= 0 && Number.isFinite(presentedFrames);
    const index = source.sampleAt(notified ? mediaTime : undefined);
    const first = this.lastSample < 0;
    // A display tick and a video callback often arrive in the same turn.
    // A late callback must never replay an old calibration or earn credit
    // for multiple pictures when presentedFrames jumps.
    if (notified) {
      if (index <= source.presentedIndex || presentedFrames <= source.serial) return;
      source.presentedIndex = index;
      source.serial = presentedFrames;
    }
    const gap = now - (source.notifiedAt ?? this.paintedAt);
    if ((!first && gap >= 38) || source.ticket == null) source.pulling = true;
    if (notified) {
      source.streak = gap < 38 ? (source.streak || 0) + 1 : 0;
      source.notifiedAt = now;
    } else if (!first) {
      // Some embedded views suppress video callbacks. Keep pulling from
      // the element independently of currentTime and playback quality.
      // A lip update must not reset the missing-video-callback watchdog.
      // At a clip boundary a missing first callback used to cost three
      // ticks on a 60 Hz display (2 × 16.7 ms falls just short of 34).
      // Allow one frame plus a small grace period to establish the clock.
      const wait = source.notifiedAt == null ? 1000 / source.info.fps + 5 : 34;
      if (now - this.paintedAt < (source.pulling ? 10 : wait)) return this.updateLips(now, frame);
      source.pulling = true;
    }
    this.lastSample = index;
    this.mouthAt = this.paintedAt = now;
    this.wasSpeaking = this.paint(frame, this.sample(), now, source.info.name, index);
    if (!this.canvas.dataset.live) this.canvas.dataset.live = 'true';
    const changed = source.pulling ? this.changedPixels(source) : notified && index !== this.lastIndex;
    if (changed) this.total++;
    this.lastIndex = index;
    // Return to the cheap path only after sustained callback recovery.
    if (source.pulling && notified && source.streak >= 3) {
      source.pulling = false;
      source.pixels = null;
    }
  }

  animate(now) {
    // Keep reporting during a stall. Never round a sub-30 result up to 30.
    if (this.measured == null) {
      this.measured = now;
      this.base = this.total;
    } else if (now - this.measured >= 2000) {
      this.onRate(Math.floor(1000 * (this.total - this.base) / (now - this.measured)));
      this.measured = now;
      this.base = this.total;
    }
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
      // Off-DOM video keeps moving during a blocked animation callback.
      // Keep the next clip primed against the *media* clock as well.
      this.time = this.current.ended ? this.current.info.duration :
        Math.max(this.time + delta * speed, this.current.playhead || 0);
      if (!this.next && this.current.info.duration - this.time < .6) this.upcoming(this.want || nextPose(this.phase, this.current.info.name, this.step));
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
      this.lastSample = -1;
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
    if (this.current.player) return this.drawNative(now, frame);
    const sample = this.current.sampleIndex ?? this.current.index;
    if (sample === this.lastSample) return this.updateLips(now, frame);
    this.lastSample = sample;
    this.mouthAt = this.paintedAt = now;
    this.wasSpeaking = this.paint(frame, this.sample(), now, this.current.info.name, sample);
    const index = this.current.index;
    const changed = index != null && this.lastIndex !== index;
    // Count only newly presented decoded frames. No credit for display
    // callbacks, lip-only redraws, dropped frames or a stalled decoder.
    if (changed) {
      this.lastIndex = index;
      this.total++;
      if (!this.canvas.dataset.live) this.canvas.dataset.live = 'true';
    }
  }
}
