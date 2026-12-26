import { asset } from './template.js';

// The companion is shown as she appears in a call. All other scenes are
// illustrated. Descriptive link names live on the surrounding card.
export function cover(id, use = 'thumb') {
  const [width, height] = id === 'companion' ? [623, 414] : [1672, 941];
  const eager = use === 'detail' || (use === 'tile' && ['bank', 'companion'].includes(id));
  const src = asset('assets/gallery/' + id + '.webp') + '?v=facets1';
  return `<span class="project-scene" data-scene="${id}" aria-hidden="true">
    <img src="${src}" alt="" width="${width}" height="${height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
  </span>`;
}

export function demoThumbnail(id) {
  return `<span class="demo-cover">${cover(id)}</span>`;
}
