// Inlined ahead of Vite's hashed modules on every HTML entry. An older cached
// document can outlive the bundle it refers to when Pages publishes a new build.
(() => {
  const marker = '_portfolio_retry';
  const original = new URL(location.href);
  const retried = original.searchParams.has(marker);
  if (retried) {
    original.searchParams.delete(marker);
    history.replaceState(history.state, '', original.href);
  }

  function retry() {
    const next = new URL(location.href);
    next.searchParams.set(marker, Date.now().toString(36));
    location.replace(next.href);
  }

  function showError() {
    const notice = document.createElement('div');
    notice.setAttribute('role', 'alert');
    notice.style.cssText = 'padding:20px;color:#f4f6f4;background:#142531;text-align:center;font:16px/1.6 system-ui,sans-serif';
    notice.textContent = '页面加载不完整，请检查网络后重试。';
    const button = document.createElement('button');
    button.textContent = '重新加载';
    button.style.cssText = 'margin:8px;min-height:44px;padding:8px 16px;border:0;border-radius:6px;background:#a4e2e0;color:#102d30;font:inherit;cursor:pointer';
    button.onclick = retry;
    notice.append(button);
    document.body.prepend(notice);
    button.focus();
  }

  let handled = false;
  function recover() {
    if (handled) return;
    handled = true;
    if (!retried && navigator.onLine !== false) retry();
    else if (document.body) showError();
    else document.addEventListener('DOMContentLoaded', showError, { once: true });
  }

  window.addEventListener('error', event => {
    const node = event.target;
    if (!node?.matches?.('script[type="module"][src],link[rel="stylesheet"],link[rel="modulepreload"]')) return;
    const asset = new URL(node.src || node.href);
    if (asset.origin === location.origin && asset.pathname.includes('/assets/')) recover();
  }, true);
  window.addEventListener('vite:preloadError', recover);
})();
