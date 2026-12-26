import './transport.css';
// Public Worker entry point. Only playback routes belong to this origin.
import '../foundation.css';

import { podcastName } from '../data/product-names.js';
import { mark } from '../icons.js';
import { footer, resumeLink } from '../site-frame.js';
import { mountPlayer } from './player.js';

const portfolio = 'https://flappylz.github.io/ai-portfolio/';
const app = document.querySelector('#app');
// Keep the portfolio destinations explicit so the standalone site only advertises podcasts.
const links = [['', '应用'], ['projects', '案例'], ['method', '方法'], ['contact', '联系']];
app.innerHTML = `<a class="skip-link" href="#main-content">跳至正文</a>
  <header class="site-header portfolio-header">
    <a class="brand" href="${portfolio}#/" aria-label="冯良泽 AI 产品经理作品集首页">${mark()}<strong>冯良泽</strong><span class="brand-role">AI 产品经理</span></a>
    <nav class="site-nav" aria-label="作品集导航">${links.map(([path, label]) =>
      `<a href="${portfolio}#/${path}">${label}</a>`).join('')}</nav>
    ${resumeLink(false, portfolio)}
  </header>
  <main id="main-content" tabindex="-1">
    <section class="portfolio-page section-pad sources-app" data-sources-app aria-label="${podcastName}"></section>
  </main>${footer(portfolio)}`;
const player = mountPlayer(app.querySelector('[data-sources-app]'), {
  base: portfolio, prefix: '#', origin: location.origin
});

function navigate() {
  player.select(location.hash.slice(1).split('?')[0]);
  app.querySelector('main').focus({ preventScroll: true });
}

app.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  app.querySelector('main').focus();
});
window.addEventListener('hashchange', navigate);
window.addEventListener('pagehide', () => player.destroy());
window.addEventListener('pageshow', event => { if (event.persisted) navigate(); });
navigate();
