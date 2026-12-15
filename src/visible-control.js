// Phone and desktop controls can both exist in the DOM. After a resize or a
// re-render, only the visible copy can receive keyboard focus.
export function visibleControl(root, selector, preferred) {
  const available = element => !element.disabled && element.offsetWidth > 0;
  if (preferred && root.contains(preferred) && available(preferred)) return preferred;
  return Array.from(root.querySelectorAll(selector)).find(available);
}
