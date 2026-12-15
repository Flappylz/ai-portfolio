import './transport.css';
// Public Worker entry point. The portfolio imports the same player and site frame.
import '../foundation.css';

import { podcastName } from '../data/product-names.js';
import { shell } from '../site-frame.js';
import { mountPlayer } from './player.js';

const portfolio = 'https://flappylz.github.io/ai-portfolio/';
const app = document.querySelector('#app');
app.innerHTML = shell(`<section class="portfolio-page section-pad sources-app" data-sources-app aria-label="${podcastName}"></section>`, 'apps', portfolio);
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
