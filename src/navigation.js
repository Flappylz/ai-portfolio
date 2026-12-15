// Keep list context per tab, without changing shared links or storing visitor data.
const remembered = new Map();
let returning;
const groups = { rental: '相机租赁', media: '对话与内容' };

export function watchNavigation(app) {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  app.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.altKey || event.shiftKey || event.ctrlKey) return;
    const listing = link.closest('[data-collection]');
    if (listing) {
      const { collection, group } = listing.dataset;
      remembered.set(collection, { group, hash: location.hash || '#/', target: link.getAttribute('href'), top: scrollY });
    }
    if (link.dataset.collectionBack) returning = link.dataset.collectionBack;
    if (link.closest('.site-nav,.brand,.footer-brand,.footer-links,.collection-filter')) {
      remembered.clear();
      returning = null;
    }
    if (link.hash && link.hash === location.hash && link.origin === location.origin && link.pathname === location.pathname) {
      if (link.closest('.site-nav,.brand,.footer-brand,.footer-links')) {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: 'instant' });
        app.querySelector('main')?.focus({preventScroll: true});
      }
    }
  });
  window.addEventListener('popstate', () => {
    for (const [view, item] of remembered) {
      if ((location.hash || '#/') === item.hash) returning = view;
    }
  });
}

export function backTo(view) {
  const item = remembered.get(view);
  const fallback = view === 'apps' ? ['#/', '全部应用'] : ['#/projects', '全部案例'];
  if (!item || !groups[item.group]) return fallback;
  return ['#/' + view + '?group=' + item.group, groups[item.group] + (view === 'apps' ? '应用' : '案例')];
}

export function restoreCollection(root) {
  const listing = root.querySelector('[data-collection]');
  if (!listing) return;
  const key = listing.dataset.collection;
  const item = remembered.get(key);
  if (key !== returning || !item || item.group !== listing.dataset.group) return;
  returning = null;
  const origin = [...listing.querySelectorAll('a')].find(link => link.getAttribute('href') === item.target);
  if (!origin) return;
  window.scrollTo({ top: item.top, behavior: 'instant' });
  origin.focus({preventScroll: true});
  const box = origin.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) origin.scrollIntoView({block:'nearest'});
}
