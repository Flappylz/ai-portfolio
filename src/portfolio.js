import { episodePreview } from './ai-sources-case.js';
import { apps } from './data/projects.js';
import { icon } from './icons.js';
import { cover } from './cover.js';
import { asset, esc } from './template.js';

export function portraitSources(path, sizes) {
  const image = asset(path.replace(/\.webp$/, ''));
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

const accessModes = {
  call: ['语音与文字', '可以直接打字体验，也可以切换到语音通话。'],
  sandbox: ['动作模拟', '小满用预设画面和文字演示互动顺序。'],
  listen: ['生成与收听', '输入主题生成双人播客，也可以听晨报、学课程、查原片。'],
  prototype: ['交互原型', '用虚构的门店和订单，在浏览器内试用本地规则。']
};

export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend(group) {
  const selection = selectionFor(group).items;
  const modes = [...new Set(selection.map(item => item.access))];
  return `<details class="case-technical access-help"><summary>各个应用能体验到哪一步？</summary>
    <dl class="access-legend" data-count="${modes.length}" aria-label="体验方式">${modes.map(mode =>
      `<div><dt>${accessBadge(mode)}</dt><dd>${accessModes[mode][1]}</dd></div>`).join('')}</dl></details>`;
}

function caseLink(item) {
  return `<a class="text-link case-open" href="${item.caseRoute}" aria-label="查看案例，${item.productTitle}">查看案例 ${icon('arrow',16)}</a>`;
}

export function applicationLinks(item, prioritiseCase = false) {
  const open = `<a class="text-link app-open" href="${item.route}" aria-label="打开应用，${item.productTitle}">打开应用 ${icon('open',17)}</a>`;
  const study = caseLink(item);
  return prioritiseCase ? study + open : open + study;
}

function experienceCard(item) {
  const featured = item.id === 'ai-sources';
  const intro = item.invitation.split(/(?<=[，？])/u)
    .map(phrase => `<span>${esc(phrase)}</span>`).join('');
  return `<article class="work-tile" data-app="${item.id}">
    <div class="tile-image">${cover(item.id, 'tile')}</div>
    <div class="tile-copy">
      <h2><a class="text-link app-open" href="${item.route}" aria-label="打开应用，${item.productTitle}">${item.productTitle}${featured ? '' : icon('open',22)}</a></h2>
      <p>${intro}</p>
      <div class="tile-links">${featured ? `<a class="text-link topic-open" href="${item.route}/topic">生成播客 ${icon('wave',18)}</a>` : ''}${caseLink(item)}
        ${featured ? `<div class="feature-episode">${episodePreview()}</div>` : ''}
      </div>
    </div>
  </article>`;
}

// Keep previously shared subsets addressable without putting a fictional
// customer's industry in the site's navigation.
function selectionFor(group) {
  if (group === 'support' || group === 'rental') {
    return { key: group, items: apps.filter(item => item.rental) };
  }
  if (group === 'media') return { key: group, items: apps.filter(item => !item.rental) };
  return { key: '', items: apps };
}

export function collection(group, renderCard, cases = false, intro = '') {
  const { key, items } = selectionFor(group);
  const view = cases ? 'projects' : 'apps';
  const title = cases ? '产品案例' : 'AI 应用作品集';
  const fullList = cases ? '全部案例' : '全部应用';
  return `<header class="identity-hero folio-page-head">
      <div><h1 class="display-title">${title}</h1><p class="folio-lede">${intro}</p></div>
      ${key ? `<a class="text-link collection-all" href="#/${cases ? 'projects' : ''}">${fullList} ${icon('arrow')}</a>` : ''}
    </header>
    <div class="${cases ? 'case-directory' : 'work-grid'}" data-collection="${view}" data-group="${key}">${items.map(renderCard).join('')}</div>`;
}

export const methods = [
  ['voice', '通话打断', '#/method?topic=voice', '用户改口，上一句还要播完吗？', 'carrier'],
  ['sources', '内容核验', '#/method?topic=sources', '只有标题，该替嘉宾总结观点吗？', 'ai-sources'],
  ['approval', '人工复核', '#/method?topic=approval', '查到库存就能直接改订单吗？', 'reschedule'],
  ['quality', '回复评测', '#/method?topic=quality', '新版答对八成，为什么还要拦下？', 'evaluation']
];

export function appLauncher(group) {
  const intro = group === 'rental' || group === 'support' ? '用同一笔改期申请，体验客服查证、订单复核和回复评测。'
    : group === 'media' ? '听一期晨报，试试语音问答，或和小满打个招呼。'
    : '从语音对话到回复评测，七个作品都能试。';
  return `<section class="portfolio-home section-pad">
    ${collection(group, experienceCard, false, intro)}
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">产品判断</h2><a class="text-link" href="#/method">查看方法 ${icon('arrow')}</a></div>
      <div class="method-questions">${methods.map(([, , route, question]) =>
        `<a href="${route}">${question} ${icon('open',16)}</a>`).join('')}</div>
    </section>
  </section>`;
}
