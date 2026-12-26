import { productNames } from './data/product-names.js';
import { esc } from './template.js';
import { backTo } from './navigation.js';
import { icon, mark } from './icons.js';

const navItems = [
  ['apps', '应用'], ['projects', '案例'], ['method', '方法'], ['course', productNames.builder], ['contact', '联系'],
];

export function resumeLink(primary = false, base = './') {
  const separate = /^https?:/.test(base) ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a class="button resume-download${primary ? ' primary' : ''}" href="${base}resume/fengliangze-ai-product-manager.pdf?v=806db15e" download="冯良泽-AI应用产品经理-简历.pdf" aria-label="下载简历（PDF）"${separate}>${icon('download', 17)}<span>下载简历</span></a>`;
}

export function header(activePage, base = '') {
  const links = navItems.map(([route, label]) => `<a href="${base}#/${route === 'apps' ? '' : route}"${(activePage || 'apps') === route ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="site-header portfolio-header">
    <a class="brand" href="${base}#/" aria-label="冯良泽 AI 产品经理作品集首页">${mark()}<strong>冯良泽</strong><span class="brand-role">AI 产品经理</span></a>
    <nav class="site-nav" aria-label="主导航">${links}</nav>${resumeLink(false, base)}
  </header>`;
}

export function footer(base = '') {
  return `<footer class="site-footer portfolio-footer"><a class="footer-brand" href="${base}#/">冯良泽 <span>AI 产品经理</span></a>
    <div class="footer-links"><a href="${base}#/contact">联系我 ${icon('arrow',16)}</a><a href="${base}#/projects">全部案例 ${icon('arrow',16)}</a></div></footer>`;
}

function architectureRoute(id, flow) {
  return '#/projects/' + id + '?view=architecture' + (flow ? '&flow=' + encodeURIComponent(flow) : '');
}

// Only link to known examples. Never put a visitor's own text in the URL.
export function linkArchitecture(host, id, flow) {
  const link = host.closest?.('main')?.querySelector('.architecture-shortcut');
  if (link) link.setAttribute('href', architectureRoute(id, flow));
}

export function demoReturn(id, title, base = '', flow = '') {
  const [target, caption] = backTo('apps');
  return `<nav class="demo-crumbs" aria-label="应用导航">
    <a class="demo-back" data-collection-back="apps" href="${base}${target}">${icon('back')}${caption}</a>
    ${base ? '' : `<a class="text-link architecture-shortcut" href="${esc(architectureRoute(id, flow))}" aria-label="查看${title}的技术架构">技术架构 ${icon('arrow',16)}</a>`}
    <a class="text-link" href="${base}#/projects/${id}" aria-label="查看${title}案例">查看案例 ${icon('arrow',16)}</a>
  </nav>`;
}

export function shell(content, activePage, base = '') {
  return `<a class="skip-link" href="#main-content">跳至正文</a>${header(activePage, base)}<main id="main-content" tabindex="-1">${content}</main>${footer(base)}`;
}
