// Tap only the incoming reply. The audible path never crosses a JS thread.
// Web Audio supplies mono (and a low-pass filter before decimation). Carry
// fractional phase over render blocks, including on 44.1 kHz devices.
class ReplyChannel extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.next = 0;
    this.last = 0;
    this.packet = new Float32Array(320);
    this.index = 0;
  }

  process(inputs, outputs) {
    const data = inputs[0][0];
    if (!data) return true;
    const packet = this.packet;
    for (let i = 0; i < data.length; i++) {
      while (this.next <= i) {
        const mix = 1 - (i - this.next);
        packet[this.index++] = this.last + mix * (data[i] - this.last);
        if (this.index === packet.length) {
          // Structured cloning copies the short buffer immediately.
          this.port.postMessage({ pcm: packet, end: currentTime + (this.next + this.step) / sampleRate });
          this.index = 0;
        }
        this.next += this.step;
      }
      this.last = data[i];
    }
    this.next -= data.length;
    return true;
  }
}
registerProcessor('reply-channel', ReplyChannel);
