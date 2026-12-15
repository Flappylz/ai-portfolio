const navItems = [
  ['projects', '作品'],
  ['method', '方法'],
  ['about', '经历'],
  ['contact', '联系'],
];

export function resumeLink(primary = false, base = import.meta.env.BASE_URL) {
  return `<a class="button resume-download${primary ? ' primary' : ''}" href="${base}resume/fengliangze-ai-product-manager.pdf" download>下载简历 <span aria-hidden="true">↓</span></a>`;
}

export function header(activePage, base = '') {
  const links = navItems.map(([route, label]) => '<a href="' + base + '#/' + route + '"' +
    (activePage === route ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
  return `<header class="site-header portfolio-header"><a class="brand" href="${base}#/" aria-label="冯良泽作品集首页" ${!activePage ? 'aria-current="page"' : ''}>
    <span class="brand-mark" aria-hidden="true"><i></i><i></i></span><strong>冯良泽</strong><span class="brand-role">AI 产品经理</span></a>
    <nav class="site-nav" aria-label="主导航">${links}</nav></header>`;
}

export function footer(base = '') {
  return `<footer class="site-footer portfolio-footer"><a class="footer-brand" href="${base}#/">冯良泽 <span>AI 产品经理</span></a>
    <div class="footer-links"><a href="${base}#/about">工作经历</a>${resumeLink(false, base)}<a href="${base}#/contact">联系我 →</a></div></footer>`;
}
