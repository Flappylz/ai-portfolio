import { asset } from './template.js';
import { policy } from './labs/policy.js';
import { icon } from './icons.js';

// A cover shows one moment from the demo. It belongs to the surrounding link
// and never creates a separate control or duplicates the accessible link name.
const photographs = {
  'ai-sources': ['ai-sources', 1440, 810],
  carrier: ['carrier', 1044, 696],
  football: ['football', 900, 600],
  companion: ['heart', 623, 414]
};

// Overlay the two possible runs on the turf, keeping the defender and ball clear.
const routes = `<svg class="play-routes" aria-hidden="true" focusable="false" viewBox="0 0 300 200" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
  <path stroke-dasharray="7 7" d="M59 154Q19 134 24 70 M184 164Q261 166 279 99"/>
  <path d="m14 78 10-10 9 11"/>
  <path d="m267 105 13-8 7 13"/>
</svg>`;

function photo(id, use) {
  const [file, width, height] = photographs[id];
  const eager = use === 'detail' || (use === 'tile' && id === 'ai-sources');
  const src = asset('assets/gallery/' + file + '.webp') + (file === 'heart' ? '' : '?v=studio2');
  let overlay = '';
  if (id === 'football') overlay = routes;
  if (use !== 'poster' && (id === 'carrier' || id === 'companion')) {
    overlay = `<span class="scene-prompt">${id === 'carrier' ? '宽带断了' : '比个心'}</span>`;
  }
  return `<img src="${src}" alt="" width="${width}" height="${height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">${overlay}`;
}

function clause() {
  return `<span class="scene-page">
    <span class="scene-quote">“</span>
    <span class="scene-excerpt">免费改期须<br><mark>至少提前 ${policy.cutoffHours} 小时</mark><br>提交申请。</span>
    <span class="scene-lines"></span>
  </span>`;
}

const warning = text => `<span class="scene-risk">${icon('warning')}<span>${text}</span></span>`;

// A frozen preview of order 6102 and the ten-sample evaluation. The portfolio
// tests replay both cases so the landing page can leave the full engines lazy.
function calendar() {
  return `<span class="scene-dates">
    <span class="scene-day"><span>原预约</span><b>13<small>日</small></b></span>
    ${icon('arrow')}
    <span class="scene-day"><span>想改到</span><b>15<small>日</small></b>${warning('缺货')}</span>
  </span>`;
}

function report() {
  const row = (name, rate) => `<span class="scene-grade"><b>${name}</b><span><i style="width:${rate}%"></i></span><strong>${rate}%</strong></span>`;
  return `<span class="scene-report"><span class="scene-metric">回复通过率</span>${warning('高风险')}${row('A', 60)}${row('B', 80)}</span>`;
}

const samples = { knowledge: clause, reschedule: calendar, evaluation: report };

export function cover(id, use = 'thumb') {
  const inside = samples[id] ? samples[id]() : photo(id, use);
  return `<span class="project-scene" data-scene="${id}" aria-hidden="true">${inside}</span>`;
}

export function demoThumbnail(id) {
  return `<span class="demo-cover">${cover(id)}</span>`;
}
