const navItems = [
  ['apps', '应用'], ['projects', '案例'], ['method', '方法'], ['contact', '联系'],
];

export function resumeLink(primary = false, base = './') {
  return `<a class="button resume-download${primary ? ' primary' : ''}" href="${base}resume/fengliangze-ai-product-manager.pdf?v=34025c74" download="冯良泽-AI应用产品经理-简历.pdf">下载简历 <span aria-hidden="true">↓</span></a>`;
}

export function header(activePage, base = '') {
  const links = navItems.map(([route, label]) => `<a href="${base}#/${route === 'apps' ? '' : route}"${(activePage || 'apps') === route ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="site-header portfolio-header"><a class="brand" href="${base}#/" aria-label="冯良泽作品集首页">
    <span class="brand-mark" aria-hidden="true"><i></i><i></i></span><strong>冯良泽</strong><span class="brand-role">AI 产品经理</span></a>
    <nav class="site-nav" aria-label="主导航">${links}</nav></header>`;
}

export function footer(base = '') {
  return `<footer class="site-footer portfolio-footer"><a class="footer-brand" href="${base}#/">冯良泽 <span>AI 产品经理</span></a>
    <div class="footer-links">${resumeLink(false, base)}<a href="${base}#/contact">联系我 →</a></div></footer>`;
}

export function demoReturn(id, title, base = '') {
  return `<a class="demo-back" href="${base}#/projects/${id}" aria-label="返回${title}案例"><span aria-hidden="true">←</span> 返回案例</a>`;
}

export function shell(content, activePage, base = '') {
  return `<a class="skip-link" href="#main-content">跳至正文</a>${header(activePage, base)}<main id="main-content" tabindex="-1">${content}</main>${footer(base)}`;
}
