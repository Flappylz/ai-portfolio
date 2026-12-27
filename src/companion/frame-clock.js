export function frameClock(paint) {
  let raf, worker, previous = 0, active = false, alarm, lastRAF = 0, streak = 0;
  let bootUntil = 0;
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
    if (!active || worker || !globalThis.Worker || document.hidden) return;
    try { worker = new Worker(new URL('./frame-clock.worker.js', import.meta.url), { type: 'module' }); }
    catch { return; } // Restricted embedded contexts can still use rAF.
    const clock = worker;
    clock.onmessage = () => {
      if (worker !== clock) return;
      if (document.hidden || !active) return stopWorker();
      // Send the acknowledgement before painting to overlap decode and sleep.
      worker?.postMessage(null);
      update();
    };
    clock.onerror = () => { if (worker === clock) stopWorker(); };
    worker.postMessage(null);
  }
  function animate() {
    if (!active) return;
    raf = requestAnimationFrame(animate);
    const now = performance.now();
    streak = now - lastRAF < 55 ? streak + 1 : 0;
    lastRAF = now;
    // An occasional frame in a throttled view is not a restored clock.
    if (worker && now >= bootUntil && streak < 45) return;
    stopWorker();
    alarm = setTimeout(fallback, 78);
    update();
  }
  return {
    start() {
      if (active) return;
      active = true;
      lastRAF = streak = 0;
      bootUntil = performance.now() + 55;
      animate();
      // A visible embedded view can throttle *both* the first rAF and
      // the 78 ms watchdog to one second. Race the startup tick against
      // rAF. An on-time rAF immediately releases this temporary worker.
      fallback();
    },
    stop() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(raf);
      stopWorker();
    },
  };
}
