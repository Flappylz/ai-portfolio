// Preserve the selected play through re-renders and switches to the voice
// tab. Leaving the app resets the layout. No fullscreen permission required.
function pitchIcon(active) {
  const corners = active
    ? 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5'
    : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5';
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + corners + '"/></svg>';
}

export function bindFieldView(root) {
  let owner;
  function show() {
    const button = root.querySelector('[data-expand-field]');
    const app = button?.dataset.expandField;
    if (!button || owner !== app) delete root.dataset.fieldView;
    owner = app;
    if (!button) return;
    const active = root.dataset.fieldView === 'wide';
    const description = active ? '退出沉浸模式' : '沉浸模式';
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', '沉浸模式');
    if (active) button.setAttribute('aria-keyshortcuts', 'Escape');
    else button.removeAttribute('aria-keyshortcuts');
    button.title = active ? description + '（Esc）' : description;
    if (app === 'companion') {
      button.innerHTML = pitchIcon(active);
      return;
    }
    button.innerHTML = pitchIcon(active) + '<span class="field-long">' + description + '</span>' +
      '<span class="field-short">' + (active ? '还原' : '沉浸') + '</span>';
  }

  function toggle() {
    if (root.dataset.fieldView === 'wide') delete root.dataset.fieldView;
    else root.dataset.fieldView = 'wide';
    show();
    root.querySelector('[data-expand-field]')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-expand-field]')) toggle();
  });
  window.addEventListener('keydown', event => {
    if (root.dataset.fieldView === 'wide' && event.key === 'Escape' &&
      !event.defaultPrevented && !event.isComposing && !event.repeat && !document.querySelector('dialog[open], [aria-modal="true"]')) toggle();
  });

  return () => {
    const heading = root.querySelector('.football-header h1');
    if (heading && !root.querySelector('[data-expand-field]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'football-view-toggle';
      button.dataset.expandField = '';
      heading.after(button);
    }
    show();
  };
}
