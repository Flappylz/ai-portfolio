export function frameClock(paint) {
  let raf, worker, previous = 0, active = false, alarm, lastRAF = 0, streak = 0;
  function update() {
    const time = performance.now();
    if (active && time - previous > 5) {
      previous = time;
      paint(time);
    }
  }
  function stopWorker() {
    worker?.terminate();
    worker = null;
    clearTimeout(alarm);
  }
  function fallback() {
    if (!active || document.hidden || worker || !globalThis.Worker) return;
    worker = new Worker(new URL('./frame-clock.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = () => {
      if (document.hidden || !active) return stopWorker();
      // Send the acknowledgement before painting to overlap decode and sleep.
      worker?.postMessage(null);
      update();
    };
    worker.onerror = stopWorker;
    worker.postMessage(null);
  }
  function animate() {
    if (!active) return;
    raf = requestAnimationFrame(animate);
    const now = performance.now();
    streak = now - lastRAF < 55 ? streak + 1 : 0;
    lastRAF = now;
    // An occasional frame in a throttled view is not a restored clock.
    if (worker && streak < 45) return;
    stopWorker();
    alarm = setTimeout(fallback, 300);
    update();
  }
  return {
    start() {
      if (active) return;
      active = true;
      animate();
    },
    stop() {
      active = false;
      cancelAnimationFrame(raf);
      stopWorker();
    },
  };
}
