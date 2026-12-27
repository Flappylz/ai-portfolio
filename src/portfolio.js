import { apps, course, voiceScenarios } from './data/projects.js';
import { methods, questionCount } from './data/method-index.js';
import { icon } from './icons.js';
import { cover } from './cover.js';
import { asset, esc } from './template.js';

export function portraitSources(path, sizes) {
  const image = asset(path.replace(/\.webp$/, ''));
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

function workCard(item) {
  const name = esc(item.productTitle);
  return `<article class="work-tile" data-app="${item.id}">
    <a class="app-open" href="${item.route}" aria-label="${name}，立即体验">
      <div class="tile-image">${cover(item.id, 'tile')}</div>
      <div class="tile-heading"><h2>${name}</h2><span>立即体验 ${icon('arrow', 18)}</span></div>
    </a>
    <p>${esc(item.invitation)}</p>
    <div class="tile-links">
      <a class="text-link case-open" href="${item.caseRoute}" aria-label="查看案例，${name}">${icon('book', 17)}查看案例</a>
      <a class="text-link architecture-open" href="${item.caseRoute}?view=architecture" aria-label="技术架构，${name}">${icon('layers', 17)}技术架构</a>
    </div>
  </article>`;
}

function courseBookmark(query) {
  const day = query.get('day');
  const tab = query.get('tab');
  const params = new URLSearchParams();
  if (/^(?:0?\d|10)$/.test(day)) params.set('day', day);
  if (['lab', 'exercise', 'quiz', 'notes'].includes(tab) && !(tab === 'quiz' && /^0{1,2}$/.test(day))) {
    params.set('tab', tab);
  }
  return params.toString() ? course.route + '?' + params : course.route;
}

// Old bookmarks should open a useful directory without resurrecting retired
// products, private query parameters, or empty subsets.
export function directoryFallback([section = '', slug, child], query = new URLSearchParams()) {
  if (section === 'method' && !slug) {
    const series = methods.find(item => item.topic === query.get('topic'));
    if (!series) return query.has('topic') || query.has('q') ? '#/method' : null;
    if (query.has('q') && !series.questions.some(item => item.key === query.get('q'))) return series.route;
    return null;
  }
  if (!['', 'apps', 'projects'].includes(section)) return null;
  const cases = section === 'projects';
  // Both former directories are aliases of the homepage. Keep deep links intact.
  const target = '#/';
  if (!slug) return (section || query.has('group')) ? target : null;
  if (child && (cases || slug !== 'ai-sources')) return target;
  if (section === 'apps' && slug === course.id) return courseBookmark(query);
  if (section === 'apps' && slug === 'voice' && query.has('scenario') &&
      !voiceScenarios.some(({ id }) => id === query.get('scenario'))) return target;
  const link = '#/' + section + '/' + slug;
  return apps.some(item => (cases ? item.caseRoute : item.route).split('?')[0] === link) ? null : target;
}

export function appLauncher() {
  return `<section class="portfolio-home section-pad">
    <header class="identity-hero folio-page-head">
      <div><h1 class="display-title">AI 应用作品集</h1>
        <p class="folio-lede">我是冯良泽，专注对话式 AI 产品设计。试试这四款应用，看看背后的设计取舍。</p>
      </div>
    </header>
    <div class="work-grid" data-collection>${apps.map(workCard).join('')}</div>
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">为什么这样设计</h2><a class="text-link" href="#/method">查看全部 ${questionCount} 个问题 ${icon('arrow')}</a></div>
      <div class="method-questions">${methods.map(({ route, questions, productTitle }) =>
        `<a href="${route}"><span><small>${esc(productTitle)} · ${questions.length} 问</small>${esc(questions[0].title)}</span> ${icon('arrow',16)}</a>`).join('')}</div>
    </section>
  </section>`;
}
