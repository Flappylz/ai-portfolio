import './transport.css';
// The separate player keeps its own fragment links and shares the portfolio APIs.
import '../foundation.css';

import { podcastName } from '../data/product-names.js';
import { footer, podcastHeader } from '../site-frame.js';
import { mountPlayer } from './player.js';

const portfolio = location.pathname?.startsWith('/podcast/') ? location.origin + '/' : 'https://fengliangze.pages.dev/';
const app = document.querySelector('#app');
app.innerHTML = `<a class="skip-link" href="#main-content">跳至正文</a>
  ${podcastHeader(portfolio)}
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
