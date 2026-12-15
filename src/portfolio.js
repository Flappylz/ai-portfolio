import { resumeLink } from './site-frame.js';
import { episodePreview } from './ai-sources-case.js';
import { apps } from './data/projects.js';

export function portraitSources(path, sizes) {
  const image = (import.meta.env?.BASE_URL || './') + path.replace(/\.webp$/, '');
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

const accessModes = {
  call: ['实时通话', '支持语音通话，也可以免麦克风用文字试。'],
  sandbox: ['文字模拟', '在原型中观察预设回复、动作和字幕。'],
  listen: ['站内收听', 'AI Big Bang 提供每日晨报、原始来源和课程。'],
  prototype: ['交互原型', '用虚构的门店和订单，在浏览器内试用本地规则。']
};
export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend(group) {
  const selection = series.find(([key]) => key === group)?.[2] ?? apps;
  const modes = [...new Set(selection.map(item => item.access))];
  return `<dl class="access-legend" data-count="${modes.length}" aria-label="体验方式">${modes.map(mode =>
    `<div><dt>${accessBadge(mode)}</dt><dd>${accessModes[mode][1]}</dd></div>`).join('')}</dl>`;
}

export function applicationLinks(item, prioritiseCase = false) {
  const open = `<a class="text-link app-open" href="${item.route}" aria-label="打开应用，${item.productTitle}">打开应用 <span aria-hidden="true">→</span></a>`;
  const study = `<a class="text-link case-open" href="${item.caseRoute}" aria-label="查看案例，${item.productTitle}">查看案例 <span aria-hidden="true">→</span></a>`;
  return prioritiseCase ? study + open : open + study;
}

function experienceCard(item) {
  const media = item.rental
    ? `<img src="${import.meta.env?.BASE_URL || './'}assets/rental/${item.id}.svg" alt="" width="420" height="220" loading="lazy" decoding="async">`
    : item.avatar
    ? `<img ${portraitSources(item.avatar.image, '(max-width: 600px) 108px, (max-width: 1023px) 44vw, 260px')} alt="" decoding="async">`
    : episodePreview();
  return `<article class="work-tile" data-app="${item.id}">
    <div class="tile-image ${item.rental ? 'rental-art ' + item.id + '-art' : item.avatar?.accent || 'radio-art'}">${media}</div>
    <div class="tile-copy">
      <h2>${item.productTitle}</h2>
      ${accessBadge(item.access)}
      <p>${item.invitation}</p>
    </div>
    <div class="tile-links">${applicationLinks(item)}</div>
  </article>`;
}

const series = [
  ['media', '对话与内容', apps.filter(item => !item.rental)],
  ['rental', '相机租赁', apps.filter(item => item.rental)]
];

export function collection(group, renderCard, cases = false) {
  const active = series.some(([key]) => key === group) ? group : '';
  const view = cases ? 'projects' : 'apps';
  const grid = cases ? 'case-directory' : 'work-grid';
  const filters = [['', '全部', apps], ...series].map(([key, name, items]) => {
    const path = key ? view + '?group=' + key : cases ? view : '';
    return `<a href="#/${path}"${key === active ? ' aria-current="page"' : ''}>${name}<span>${items.length}</span></a>`;
  }).join('');
  return `<nav aria-label="按场景筛选${cases ? '案例' : '应用'}" class="collection-filter">${filters}</nav>
    ${series.filter(([key]) => !active || key === active).map(([key, title, items]) => `
      <div class="${grid} ${key}-grid" role="group" aria-label="${title}">${items.map(renderCard).join('')}</div>`).join('')}`;
}

export function appLauncher(group) {
  const intro = group === 'rental' ? '一家虚构的相机租赁店，三个原型。先查规则，再改订单，最后评测客服回复。'
    : group === 'media' ? '打一次电话、和数字人聊两句，或听一期能回查来源的 AI 晨报。'
    : '从语音对话到订单改期，七个应用里的产品取舍。';
  return `<section class="portfolio-home section-pad">
    <header class="identity-hero folio-page-head">
      <div><h1>冯良泽<span class="identity-role">AI 应用作品集</span></h1>
        <p class="folio-lede">${intro}</p></div>
      <div class="identity-actions">${resumeLink()}<a class="button primary" href="#/contact">联系我 →</a></div>
    </header>
    ${collection(group, experienceCard)}
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">产品判断</h2><a class="text-link" href="#/projects">全部案例 →</a></div>
      <div class="method-questions"><a href="#/method?topic=voice">用户中途改口，上一句还要播完吗？ <span aria-hidden="true">→</span></a>
        <a href="#/method?topic=sources">只有标题时，该替嘉宾总结观点吗？ <span aria-hidden="true">→</span></a>
        <a href="#/method?topic=approval">客服查到有库存，就能直接改订单吗？ <span aria-hidden="true">→</span></a>
        <a href="#/method?topic=quality">新版答对了八成，为什么还不能试用？ <span aria-hidden="true">→</span></a></div>
    </section>
  </section>`;
}
