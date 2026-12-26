// Dedicated clock for embedded views that report a visible page but deliver
// no animation frames. Sleep on one private word; it is never shared with
// the document. Let the main thread acknowledge each tick before the next
// so a slow page cannot build up a queue of stale draws.
let word;
try {
  const memory = typeof SharedArrayBuffer === 'function' ? new SharedArrayBuffer(4) :
    new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer;
  word = new Int32Array(memory, 0, 1);
} catch { /* Conventional timer if the platform has no blocking worker waits. */ }
const beat = 1000 / 60;
let target = performance.now();
self.onmessage = () => {
  const now = performance.now();
  if (target < now - beat) target = now;
  const delay = Math.max(0, target - now);
  target += beat;
  if (word) {
    Atomics.wait(word, 0, 0, delay);
    self.postMessage(null);
  } else setTimeout(() => self.postMessage(null), delay);
};
