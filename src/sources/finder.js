import { icon } from '../icons.js';
import { magnifier } from './library.js';

export function searchView() {
  return `<div class="text-find" role="search" aria-label="在讲稿中查找" hidden>
    <label>${magnifier}<input type="search" data-text-query autocomplete="off" aria-label="搜索本期讲稿" placeholder="搜索本期讲稿" maxlength="80"></label>
    <span role="status" aria-live="polite" data-match-count></span>
    <button data-match-step="-1" aria-label="上一处匹配" title="上一处匹配" type="button" disabled>${icon('up', 16)}</button>
    <button data-match-step="1" aria-label="下一处匹配" title="下一处匹配" type="button" disabled>${icon('up', 16)}</button>
    <button data-close-search aria-label="关闭搜索" title="关闭搜索" type="button">${icon('close', 18)}</button>
  </div>`;
}

// Literal matching, including punctuation and emoji. Only the original
// transcript is searched, never the synthetic timestamp or a source label.
export function matchesInText(text, query) {
  const value = query.trim();
  if (!value) return [];
  const pattern = new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  return [...text.matchAll(pattern)].map(m => [m.index, m.index + m[0].length]);
}

export function bindSearch(section, list, tracking, signal) {
  const find = selector => section.querySelector?.(selector);
  const box = find('.text-find');
  if (!box) return;
  const opener = find('[data-find-text]');
  const input = find('[data-text-query]');
  const count = find('[data-match-count]');
  const before = find('[data-match-step="-1"]');
  const after = find('[data-match-step="1"]');
  const reader = find('[data-caption-toggle]');
  let hits = [];
  let at = 0;
  let previousTop = 0;
  let wasFollowing = false;

  // The keyboard covers part of the layout viewport on some phones. Scroll
  // only when necessary and let the last match sit above the keyboard too.
  const view = list.ownerDocument.defaultView;
  const viewport = view?.visualViewport;
  const bottom = () => viewport ? viewport.offsetTop + viewport.height : view.innerHeight;
  function clearRoom() { list.style?.removeProperty?.('--search-room'); }
  function fitToScreen() {
    if (box.hidden || !view?.matchMedia?.('(max-width: 760px)').matches) {
      clearRoom();
      return;
    }
    const frame = list.getBoundingClientRect();
    if (frame.top + Math.min(frame.height, 144) > bottom()) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    // Even without a virtual keyboard, the last hit can sit below the fold
    // after the inner list has reached its maximum scroll position.
    const room = Math.max(90, bottom() - list.getBoundingClientRect().top - 8);
    list.style?.setProperty?.('--search-room', room + 'px');
  }
  function reveal() {
    if (hits.length) choose(0);
    else fitToScreen();
  }
  viewport?.addEventListener('resize', reveal, { signal });

  function choose(step) {
    if (!hits.length) return;
    fitToScreen();
    hits[at]?.removeAttribute('data-picked');
    at = (at + step + hits.length) % hits.length;
    const mark = hits[at];
    mark.setAttribute('data-picked', '');
    count.textContent = `${at + 1}/${hits.length}`;
    const frame = list.getBoundingClientRect();
    const target = mark.getBoundingClientRect();
    const height = bottom();
    const available = Math.min(frame.height, Math.max(90, height - frame.top));
    list.scrollTop += target.top - frame.top - Math.max(0, (available - target.height) * 0.45);
  }
  function reset() {
    for (const entry of list.querySelectorAll('[data-cue-text]:has(mark)')) entry.textContent = entry.textContent;
    hits = [];
    at = 0;
    before.disabled = after.disabled = true;
    count.textContent = '';
  }
  function search() {
    reset();
    const term = input.value.trim();
    if (!term) {
      if (wasFollowing) tracking.resume();
      else list.scrollTop = previousTop;
      return;
    }
    tracking.pause();
    for (const entry of list.querySelectorAll('[data-cue-text]')) {
      const text = entry.textContent;
      const matches = matchesInText(text, term);
      if (!matches.length) continue;
      const fragment = entry.ownerDocument.createDocumentFragment();
      let from = 0;
      for (const [a,b] of matches) {
        const mark = entry.ownerDocument.createElement('mark');
        mark.textContent = text.slice(a,b);
        fragment.append(text.slice(from,a), mark);
        hits.push(mark);
        from = b;
      }
      fragment.append(text.slice(from));
      entry.replaceChildren(fragment);
    }
    if (!hits.length) count.textContent = '无结果';
    else {
      before.disabled = after.disabled = hits.length < 2;
      choose(0);
    }
  }
  function close(restore = true, refocus = restore) {
    if (box.hidden) return;
    input.value = '';
    reset();
    box.hidden = true;
    clearRoom();
    opener.setAttribute('aria-expanded', 'false');
    if (restore) {
      if (wasFollowing) tracking.resume();
      else list.scrollTop = previousTop;
      if (refocus) opener.focus({ preventScroll: true });
    }
  }
  opener.onclick = () => {
    if (!box.hidden) return close();
    if (list.hidden) reader.click();
    previousTop = list.scrollTop;
    wasFollowing = tracking.following();
    box.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    input.focus({ preventScroll: true });
    // Inactive tabs can set activeElement without dispatching a focus event.
    fitToScreen();
  };
  before.onclick = () => choose(-1);
  after.onclick = () => choose(1);
  find('[data-close-search]').onclick = () => close();
  input.oninput = search;
  box.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      choose(event.shiftKey ? -1 : 1);
    }
  };
  return { close };
}
