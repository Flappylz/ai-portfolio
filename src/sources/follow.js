// Move only the transcript scrollport. Reading an earlier line must not move
// the document, seek the recording, or keep dragging the listener back.
export function followCaptions(list, locate) {
  let current;
  let automatic = true;
  function setAutomatic(value) {
    automatic = value;
    if (locate) {
      locate.textContent = automatic ? '定位当前句' : '恢复跟随';
      locate.title = locate.textContent;
      locate.toggleAttribute?.('data-paused', !automatic);
    }
  }
  function place(force = false) {
    if (!automatic || !current || !list.clientHeight) return;
    const frame = list.getBoundingClientRect();
    const line = current.getBoundingClientRect();
    // A short phone may show only the top of the scrollport. Keep the active
    // turn above the fold, without moving the page or following a hidden list.
    const height = list.ownerDocument?.defaultView?.innerHeight;
    const bottom = height - frame.top >= 96 ? Math.min(height - 6, frame.bottom) : frame.bottom;
    if (force || line.top < frame.top || line.bottom > bottom) {
      // The start of a long turn is more useful than its middle, especially
      // on narrow screens and when the listener has enlarged the transcript.
      list.scrollTop += line.top - frame.top - list.clientTop - 6;
    }
  }
  function resume() {
    setAutomatic(true);
    place(true);
  }
  function manual() { setAutomatic(false); }
  function scrollIntent(delta) {
    if ((delta < 0 && list.scrollTop > 0) ||
        (delta > 0 && list.scrollTop + list.clientHeight < list.scrollHeight - 1)) manual();
  }
  list.addEventListener('wheel', event => scrollIntent(event.deltaY), { passive: true });
  let touchY;
  list.addEventListener('touchstart', event => { touchY = event.touches?.[0]?.clientY; }, { passive: true });
  list.addEventListener('touchmove', event => {
    const next = event.touches?.[0]?.clientY;
    if (touchY != null && next != null) scrollIntent(touchY - next);
    touchY = next;
  }, { passive: true });
  list.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) manual();
  });
  list.addEventListener('focusin', event => {
    if (event.target !== list && event.target !== current) manual();
  });
  list.addEventListener('scroll', () => {
    if (!automatic || !current || !list.clientHeight) return;
    const frame = list.getBoundingClientRect();
    const line = current.getBoundingClientRect();
    if (line.bottom <= frame.top || line.top >= frame.bottom) manual();
  });
  if (locate) locate.onclick = resume;
  const Observer = list.ownerDocument?.defaultView?.ResizeObserver;
  const observer = Observer && new Observer(() => place(true));
  observer?.observe(list);
  return {
    pause: manual,
    following: () => automatic,
    update(line) { current = line; place(); },
    resize() { place(true); },
    destroy() { observer?.disconnect(); },
    resume,
  };
}
