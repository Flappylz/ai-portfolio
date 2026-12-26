import clips from './clips.json' with { type: 'json' };
import { asset } from '../template.js';

// Each sample in a clip contains a full portrait and eight lower-face
// shapes for the same head pose. H.264 has no B frames and one IDR per second.
// Keep compressed bytes, not hundreds of decoded textures, between actions.
export class ClipBank {
  constructor(signal) {
    this.signal = signal;
    this.pending = new Map();
    this.ready = new Map();
  }

  load(name) {
    if (!clips[name]) return Promise.reject(new Error('NO_CLIP'));
    if (this.pending.has(name)) return this.pending.get(name);
    const clip = clips[name];
    const task = fetch(asset('assets/xiaoguan/' + name + '.mp4?v=' + clip.rev), {
      signal: AbortSignal.any([this.signal, AbortSignal.timeout(18000)]),
    }).then(async response => {
      if (!response.ok) throw new Error('VIDEO_UNAVAILABLE');
      const data = new Uint8Array(await response.arrayBuffer());
      const offsets = [clip.start];
      for (const size of clip.lengths) offsets.push(offsets.at(-1) + size);
      if (data.length !== offsets.at(-1)) throw new Error('VIDEO_INCOMPLETE');
      const info = { ...clip, data, offsets, name, duration: clip.lengths.length / clip.fps };
      this.ready.set(name, info);
      return info;
    }).catch(error => {
      this.pending.delete(name);
      throw error;
    });
    this.pending.set(name, task);
    return task;
  }
}

class FrameQueue {
  constructor(info, fail) {
    this.info = info;
    this.frames = [];
    this.next = 0;
    const [offset, size] = info.config;
    const description = info.data.subarray(offset, offset + size);
    const profile = [...description.slice(1, 4)].map(n => n.toString(16).padStart(2, '0')).join('');
    this.decoder = new VideoDecoder({
      output: frame => {
        if (this.closed) frame.close();
        else this.frames.push(frame);
      },
      error: () => { if (!this.closed) fail(); },
    });
    this.decoder.configure({ codec: 'avc1.' + profile, description,
      codedWidth: 1408, codedHeight: 1024, optimizeForLatency: true });
    this.fill(0);
  }

  fill(index) {
    const { data, offsets, fps, lengths } = this.info;
    while (this.next < Math.min(index + 9, lengths.length)) {
      const i = this.next++;
      this.decoder.decode(new EncodedVideoChunk({
        type: i % fps ? 'delta' : 'key',
        timestamp: Math.round(i * 1e6 / fps),
        data: data.subarray(offsets[i], offsets[i + 1]),
      }));
      if (this.next === lengths.length) void this.decoder.flush().catch(() => {});
    }
  }

  get ready() { return this.frames.length > 0; }

  take(seconds) {
    const fps = this.info.fps;
    const index = Math.floor(seconds * fps);
    this.fill(index);
    while (this.frames.length && this.frames[0].timestamp <= Math.round(index * 1e6 / fps)) {
      this.last?.close();
      this.last = this.frames.shift();
    }
    return this.last;
  }

  get index() { return Math.round(this.last.timestamp * this.info.fps / 1e6); }

  close() {
    this.closed = true;
    if (this.decoder.state !== 'closed') this.decoder.close();
    this.last?.close();
    this.frames.forEach(frame => frame.close());
    this.frames.length = 0;
  }
}

// WebCodecs is unavailable on some mobile browsers and non-secure previews.
// The native path still draws from a decoded frame, never a CSS animation.
class NativeFrames {
  constructor(info, fail, present) {
    this.info = info;
    this.present = present;
    this.generation = 0;
    this.presentedIndex = this.serial = -1;
    const player = this.player = document.createElement('video');
    player.playsInline = player.muted = true;
    player.preload = 'auto';
    player.onerror = fail;
    player.src = URL.createObjectURL(new Blob([info.data], { type: 'video/mp4' }));
    player.load();
    this.fail = fail;
  }
  get ready() { return this.player.readyState >= 2; }
  // Subscribe only while this clip is playing. Do not wait for a media
  // clock bucket or a polling tick to consume a newly submitted picture.
  watch() {
    const video = this.player, generation = this.generation;
    if (!video.requestVideoFrameCallback || !this.present) return;
    const receive = (now, metadata) => {
      if (generation !== this.generation) return;
      schedule();
      this.present(this, now, metadata);
    };
    const schedule = () => {
      try { this.ticket = video.requestVideoFrameCallback(receive); }
      catch { this.ticket = null; } // Keep the independent pull clock.
    };
    schedule();
  }
  take(seconds, rate) {
    const video = this.player;
    if (video.paused && !video.ended && !this.playing) {
      this.playing = true;
      const generation = this.generation;
      this.watch();
      void video.play().catch(() => { if (generation === this.generation) this.fail(); });
    }
    if (video.playbackRate !== rate) video.playbackRate = rate;
    return video;
  }
  get ended() { return this.player.ended; }
  get playhead() { return this.player.currentTime; }
  // These clips are constant frame rate. Round the actual presentation
  // timestamp (including truncated microseconds) to its calibration row.
  sampleAt(mediaTime) {
    const index = Number.isFinite(mediaTime) ? Math.round(mediaTime * this.info.fps)
      : Math.floor(this.playhead * this.info.fps); // geometry estimate only
    return Math.max(0, Math.min(this.info.lengths.length - 1, index));
  }
  pause() {
    this.generation++;
    if (this.ticket != null) this.player.cancelVideoFrameCallback?.(this.ticket);
    this.ticket = null;
    this.playing = false;
    this.player.pause();
  }
  close() {
    this.player.onerror = null;
    this.pause();
    URL.revokeObjectURL(this.player.src);
    this.player.removeAttribute('src');
    this.player.load();
  }
}

export function decodeClip(info, native, fail, present) {
  if (!native && globalThis.VideoDecoder && globalThis.EncodedVideoChunk) {
    try { return new FrameQueue(info, () => fail(true)); } catch { /* Try native decoder. */ }
  }
  return new NativeFrames(info, () => fail(false), present);
}
