// Move only the transcript scrollport. Reading an earlier line must not move
// the document, seek the recording, or keep dragging the listener back.
export function followCaptions(list, locate) {
  let current;
  let automatic = true;
  function setAutomatic(value) {
    automatic = value;
    if (locate) locate.textContent = automatic ? '定位当前句' : '恢复跟随';
  }
  function place(force = false) {
    if (!automatic || !current || !list.clientHeight) return;
    const frame = list.getBoundingClientRect();
    const line = current.getBoundingClientRect();
    if (force || line.top < frame.top || line.bottom > frame.bottom) {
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
  list.addEventListener('wheel', event => {
    if ((event.deltaY < 0 && list.scrollTop > 0) ||
        (event.deltaY > 0 && list.scrollTop + list.clientHeight < list.scrollHeight - 1)) manual();
  }, { passive: true });
  list.addEventListener('touchmove', manual, { passive: true });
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
  return {
    update(line) { current = line; place(); },
    resize() { place(true); },
    resume,
  };
}
