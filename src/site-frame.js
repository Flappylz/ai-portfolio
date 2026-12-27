import { productNames } from './data/product-names.js';
import { esc } from './template.js';
import { icon, mark } from './icons.js';

const works = ['', '作品'];
const method = ['method', '方法'];
const contact = ['contact', '联系'];

export const resumePath = 'resume/fengliangze-ai-product-manager.pdf?v=c75f0af4';

export function resumeLink(primary = false, base = './') {
  const separate = /^https?:/.test(base) ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a class="button resume-download${primary ? ' primary' : ''}" href="${base}${resumePath}" download="冯良泽-AI应用产品经理-简历.pdf" aria-label="下载简历（PDF）"${separate}>${icon('download', 17)}<span>下载简历</span></a>`;
}

export function header(activePage, base = '') {
  const current = ['apps', 'projects'].includes(activePage) ? '' : activePage || '';
  return siteHeader([works, method, ['course', productNames.builder], contact], current, base);
}

// Standalone playback links back to the portfolio, without exposing the course.
export function podcastHeader(base) {
  return siteHeader([works, method, contact], '', base);
}

function siteHeader(items, current, base) {
  const links = items.map(([route, label]) => `<a href="${base}#/${route}"${current === route ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="site-header portfolio-header">
    <a class="brand" href="${base}#/" aria-label="冯良泽 AI 产品经理作品集首页">${mark()}<strong>冯良泽</strong><span class="brand-role">AI 产品经理</span></a>
    <nav class="site-nav" aria-label="主导航">${links}</nav>${resumeLink(false, base)}
  </header>`;
}

export function footer(base = '') {
  return `<footer class="site-footer portfolio-footer"><a class="footer-brand" href="${base}#/">冯良泽 <span>AI 产品经理</span></a>
    <div class="footer-links"><a href="${base}#/contact">联系我 ${icon('arrow',16)}</a><a href="${base}#/">全部作品 ${icon('arrow',16)}</a></div></footer>`;
}

function architectureRoute(id, flow) {
  return '#/projects/' + id + '?view=architecture' + (flow ? '&flow=' + encodeURIComponent(flow) : '');
}

// Only link to known examples. Never put a visitor's own text in the URL.
export function linkArchitecture(host, id, flow) {
  const link = host.closest?.('main')?.querySelector('.architecture-shortcut');
  if (link) link.setAttribute('href', architectureRoute(id, flow));
}

export function allWorksLink(className, base = '') {
  return `<a class="${className}" data-collection-back href="${base}#/">${icon('back')}全部作品</a>`;
}

export function demoReturn(id, title, base = '', flow = '') {
  return `<nav class="demo-crumbs" aria-label="应用导航">
    ${allWorksLink('demo-back', base)}
    ${base ? '' : `<a class="text-link architecture-shortcut" href="${esc(architectureRoute(id, flow))}" aria-label="查看${title}的技术架构">技术架构 ${icon('arrow',16)}</a>`}
    <a class="text-link" href="${base}#/projects/${id}" aria-label="查看${title}案例">查看案例 ${icon('arrow',16)}</a>
  </nav>`;
}

export function shell(content, activePage, base = '') {
  return `<a class="skip-link" href="#main-content">跳至正文</a>${header(activePage, base)}<main id="main-content" tabindex="-1">${content}</main>${footer(base)}`;
}
