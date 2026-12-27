// Remember the link on each history entry so Back can return to the right
// project even after visiting several. Only the card's public URL is recorded.
let lastCard;
let returning;

export function watchNavigation(app) {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  app.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.altKey || event.shiftKey || event.ctrlKey) return;
    if (link.closest('[data-collection]')) {
      lastCard = { href: link.getAttribute('href'), top: scrollY };
      history.replaceState({ ...history.state, workCard: lastCard }, '');
    }
    if (link.hasAttribute('data-collection-back')) returning = lastCard;
    if (link.closest('.site-nav,.brand,.footer-brand,.footer-links')) {
      lastCard = returning = null;
      if (link.hash && link.hash === location.hash && link.origin === location.origin && link.pathname === location.pathname) {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: 'instant' });
        app.querySelector('main')?.focus({preventScroll: true});
      }
    }
  });
  window.addEventListener('popstate', event => {
    if ((location.hash || '#/') === '#/' && event.state?.workCard) returning = event.state.workCard;
  });
}

export function restoreCollection(root) {
  const item = returning;
  returning = null;
  if (!item) return;
  const origin = [...root.querySelectorAll('[data-collection] a')].find(link => link.getAttribute('href') === item.href);
  if (!origin) return;
  lastCard = item;
  window.scrollTo({ top: item.top, behavior: 'instant' });
  origin.focus({preventScroll: true});
  const box = origin.getBoundingClientRect();
  if (box.bottom <= 0 || box.top >= innerHeight) origin.scrollIntoView({block:'nearest'});
}
