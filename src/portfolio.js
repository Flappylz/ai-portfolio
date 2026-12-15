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
  listen: ['站内收听', 'AI Big Bang 提供每日晨报、原始来源和课程。']
};
export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend() {
  return `<dl class="access-legend" aria-label="体验方式">${Object.entries(accessModes).map(([mode, [, description]]) =>
    `<div><dt>${accessBadge(mode)}</dt><dd>${description}</dd></div>`).join('')}</dl>`;
}

export function applicationLinks(item, prioritiseCase = false) {
  const open = `<a class="text-link app-open" href="${item.route}" aria-label="打开应用，${item.productTitle}">打开应用 <span aria-hidden="true">→</span></a>`;
  const study = `<a class="text-link case-open" href="${item.caseRoute}" aria-label="查看案例，${item.productTitle}">查看案例 <span aria-hidden="true">→</span></a>`;
  return prioritiseCase ? study + open : open + study;
}

function experienceCard(item) {
  const media = item.avatar
    ? `<img ${portraitSources(item.avatar.image, '(max-width: 600px) 108px, (max-width: 1023px) 44vw, 260px')} alt="" decoding="async">`
    : episodePreview();
  return `<article class="work-tile" data-app="${item.id}">
    <div class="tile-image ${item.avatar?.accent || 'radio-art'}">${media}</div>
    <div class="tile-copy">
      <h2>${item.productTitle}</h2>
      ${accessBadge(item.access)}
      <p>${item.invitation}</p>
    </div>
    <div class="tile-links">${applicationLinks(item)}</div>
  </article>`;
}

export function appLauncher() {
  return `<section class="portfolio-home section-pad">
    <header class="identity-hero folio-page-head">
      <div><h1>冯良泽<span class="identity-role">AI 应用作品集</span></h1>
        <p class="folio-lede">从一通电话到一份晨报，四个应用，四个产品决策。</p></div>
      <div class="identity-actions">${resumeLink()}<a class="button primary" href="#/contact">联系我 →</a></div>
    </header>
    <div class="work-grid" aria-label="四个应用">${apps.map(experienceCard).join('')}</div>
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">产品判断</h2><a class="text-link" href="#/projects">全部案例 →</a></div>
      <div class="method-questions"><a href="#/method?topic=voice">用户中途改口，上一句还要播完吗？ <span aria-hidden="true">→</span></a>
        <a href="#/method?topic=sources">只有标题时，该替嘉宾总结观点吗？ <span aria-hidden="true">→</span></a></div>
    </section>
  </section>`;
}
