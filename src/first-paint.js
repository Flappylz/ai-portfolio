// The home template is inert on a deep link, so opening a demo doesn't
// download the other three demos' covers. The entry module adopts this DOM.
(() => {
  const app = document.getElementById('app');
  const template = document.getElementById('entry-view');
  if (!app || !template) return;
  const home = !location.hash || location.hash === '#/';
  const content = template.content;
  if (!home) {
    content.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const status = document.createElement('p');
    status.className = 'section-pad portfolio-page';
    status.setAttribute('role', 'status');
    status.textContent = '正在打开页面…';
    content.querySelector('main').replaceChildren(status);
  }
  app.replaceChildren(content);
  if (home) app.dataset.initialHome = 'true';
  // No automatic navigation on a slow connection. The PDF stays usable
  // while the router loads, and any subsequent route change is preserved.
  let notice;
  const slow = window.setTimeout(() => {
    notice = document.createElement('div');
    notice.className = 'startup-notice';
    notice.setAttribute('role', 'status');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重新加载';
    retry.onclick = () => location.reload();
    notice.append('互动功能还在加载，可以先查看简历。', retry);
    app.querySelector('main')?.prepend(notice);
  }, 9000);
  document.addEventListener('DOMContentLoaded', () => {
    window.clearTimeout(slow);
    notice?.remove();
  }, { once: true });
})();
