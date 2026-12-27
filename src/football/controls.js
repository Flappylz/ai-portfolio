// Only text choices submit an answer. On a call a tap, key or pointer
// previews the route while Leo waits for a spoken decision.
export function bindPitch(pitch) {
  const preview = target => {
    const move = target?.closest('[data-move]')?.dataset.move;
    if (pitch.dataset.preview === move) return;
    if (move === undefined) delete pitch.dataset.preview;
    else pitch.dataset.preview = move;
  };
  pitch.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') preview(event.target);
  });
  pitch.addEventListener('pointerleave', event => {
    if (event?.pointerType !== 'touch') preview(null);
  });
  pitch.addEventListener('click', event => {
    // Tapping a button doesn't always move focus on iOS.
    const button = event.target.closest('.coach-options [data-move]');
    if (!button) return;
    button.focus({ preventScroll: true });
    preview(button);
  });
  pitch.addEventListener('focusin', event => preview(event.target));
  pitch.addEventListener('focusout', () => preview(null));
  pitch.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
        !event.target.closest('.demo-reply, .demo-choices, .coach-options')) return;
    const buttons = [...pitch.querySelectorAll('[data-move]')];
    const { key } = event;
    if (/^[abc123]$/i.test(key)) {
      const button = buttons['abc123'.indexOf(key.toLowerCase()) % 3];
      if (button) {
        event.preventDefault();
        button.click();
      }
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
    if (!step || !buttons.length) return;
    event.preventDefault();
    const index = buttons.indexOf(event.target);
    const next = index < 0 ? (step > 0 ? 0 : buttons.length - 1) : (index + step + buttons.length) % buttons.length;
    buttons[next].focus();
    // Embedded views can move activeElement without firing focusin.
    preview(buttons[next]);
  });
}

export function registerPitch() {
  if (!globalThis.customElements || customElements.get('football-play')) return;
  customElements.define('football-play', class extends HTMLElement {
    constructor() {
      super();
      bindPitch(this);
    }
  });
}
