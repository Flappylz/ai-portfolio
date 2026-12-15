import { episodePreview } from './ai-sources-case.js';
import { apps } from './data/projects.js';
import { icon } from './icons.js';
import { asset } from './template.js';

export function portraitSources(path, sizes) {
  const image = asset(path.replace(/\.webp$/, ''));
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

const accessModes = {
  call: ['语音与文字', '可以直接打字体验，也可以切换到语音通话。'],
  sandbox: ['动作模拟', '小满用预设画面和文字演示互动顺序。'],
  listen: ['在线收听', '按章节听晨报或课程，逐句查阅讲稿和原始来源。'],
  prototype: ['交互原型', '用虚构的门店和订单，在浏览器内试用本地规则。']
};

export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend(group) {
  const selection = series.find(([key]) => key === group)?.[2] ?? apps;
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

export function cover(id, eager = false) {
  return `<img src="${asset('assets/gallery/' + id + '.webp')}" alt="" width="623" height="414" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

function experienceCard(item) {
  const featured = item.id === 'ai-sources';
  return `<article class="work-tile" data-app="${item.id}">
    <div class="tile-image">${cover(item.id, featured)}</div>
    <div class="tile-copy">
      <h2>${featured ? item.productTitle : `<a class="text-link app-open" href="${item.route}" aria-label="打开应用，${item.productTitle}">${item.productTitle}${icon('open',22)}</a>`}</h2>
      <p>${item.invitation}</p>
      <div class="tile-links">${featured ? applicationLinks(item) : caseLink(item)}
        ${featured ? `<div class="feature-episode">${episodePreview()}</div>` : ''}
      </div>
    </div>
  </article>`;
}

const series = [
  ['media', '对话与内容', apps.filter(item => !item.rental)],
  ['rental', '相机租赁', apps.filter(item => item.rental)]
];

export function collection(group, renderCard, cases = false, intro = '') {
  const active = series.some(([key]) => key === group) ? group : '';
  const view = cases ? 'projects' : 'apps';
  const title = cases ? '产品案例' : 'AI 应用作品集';
  const filters = [['', '全部', apps], ...series].map(([key, name, items]) => {
    const path = key ? view + '?group=' + key : cases ? view : '';
    return `<a href="#/${path}"${key === active ? ' aria-current="page"' : ''}>${name}<span>${items.length}</span></a>`;
  }).join('');
  const selection = series.find(([key]) => key === active)?.[2] || apps;
  return `<header class="identity-hero folio-page-head">
      <div><h1 class="display-title">${title}</h1><p class="folio-lede">${intro}</p></div>
      <nav aria-label="按场景筛选${cases ? '案例' : '应用'}" class="collection-filter tab-links">${filters}</nav>
    </header>
    <div class="${cases ? 'case-directory' : 'work-grid'}" data-collection="${view}" data-group="${active}">${selection.map(renderCard).join('')}</div>`;
}

export const methods = [
  ['voice', '通话打断', '#/method?topic=voice', '用户改口，上一句还要播完吗？', 'carrier'],
  ['sources', '内容核验', '#/method?topic=sources', '只有标题，该替嘉宾总结观点吗？', 'ai-sources'],
  ['approval', '人工复核', '#/method?topic=approval', '查到库存就能直接改订单吗？', 'reschedule'],
  ['quality', '回复评测', '#/method?topic=quality', '新版答对八成，为什么还要拦下？', 'evaluation']
];

export function appLauncher(group) {
  const intro = group === 'rental' ? '在一家模拟门店里查规定、改订单、评测客服回复。'
    : group === 'media' ? '听一期晨报，接一通电话，或和小满打个招呼。'
    : '语音、内容与智能体，七个可以直接体验的作品。';
  return `<section class="portfolio-home section-pad">
    ${collection(group, experienceCard, false, intro)}
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">产品判断</h2><a class="text-link" href="#/method">查看方法 ${icon('arrow')}</a></div>
      <div class="method-questions">${methods.map(([, , route, question]) =>
        `<a href="${route}">${question} ${icon('open',16)}</a>`).join('')}</div>
    </section>
  </section>`;
}
