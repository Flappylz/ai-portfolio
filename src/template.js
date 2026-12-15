export const esc = (value) => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
export const asset = (path) => (import.meta.env?.BASE_URL || './') + path;

// An image in an inert <template> keeps its relative URL, while img.src in
// the document is absolute. Compare the attributes before changing the frame.
export function syncImage(image, next) {
  for (const key of ['src', 'alt']) {
    const value = next.getAttribute(key);
    if (image.getAttribute(key) === value) continue;
    if (value === null) image.removeAttribute(key);
    else image.setAttribute(key, value);
  }
}
