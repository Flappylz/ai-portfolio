import { visibleControl } from './visible-control.js';

// The browser can defer the native close event until the next paint. Audio
// and pending catalogue requests must finish when the user dismisses the panel.
export function settingsDialog(dialog, reset) {
  let current;

  function close(restore = true) {
    if (!current) return;
    const { controller, trigger } = current;
    current = null;
    controller.abort();
    reset();
    if (dialog.open) dialog.close();
    if (restore) visibleControl(dialog.ownerDocument, '[data-open-voice-settings]', trigger)?.focus();
  }

  dialog.addEventListener('cancel', event => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    // A queued event can arrive after the user has already opened another panel.
    if (!dialog.open) close();
  });

  return {
    get signal() { return current?.controller.signal; },
    open(trigger) {
      if (current && dialog.open) return current.controller.signal;
      close(false);
      const controller = new AbortController();
      current = { controller, trigger };
      dialog.showModal();
      return controller.signal;
    },
    close
  };
}
