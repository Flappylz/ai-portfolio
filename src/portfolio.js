import { apps, course, voiceScenarios } from './data/projects.js';
import { icon } from './icons.js';
import { cover } from './cover.js';
import { asset, esc } from './template.js';

export function portraitSources(path, sizes) {
  const image = asset(path.replace(/\.webp$/, ''));
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

const accessModes = {
  bank: ['模拟银行', '在对话里查余额、账单和活动，用样例账户体验转账确认。'],
  companion: ['数字人对话', '打字或开麦，小关用语音回答。也可以直接点按钮看她做动作。'],
  call: ['语音与文字', '可以直接打字体验，也可以切换到语音通话。'],
  listen: ['生成与收听', '选个话题做一期播客，也可以听晨报、读讲稿、回看原视频。'],
};

export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend() {
  const modes = [...new Set(apps.map(item => item.access))];
  return `<details class="case-technical access-help"><summary>各个应用能做什么？</summary>
    <dl class="access-legend" data-count="${modes.length}" aria-label="体验方式">${modes.map(mode =>
      `<div><dt>${accessBadge(mode)}</dt><dd>${accessModes[mode][1]}</dd></div>`).join('')}</dl></details>`;
}

function caseLink(item) {
  return `<a class="text-link case-open" href="${item.caseRoute}" aria-label="查看案例，${esc(item.productTitle)}">查看案例 ${icon('arrow',16)}</a>`;
}

export function applicationLinks(item) {
  const open = `<a class="text-link app-open" href="${item.route}" aria-label="打开应用，${esc(item.productTitle)}">打开应用 ${icon('arrow',17)}</a>`;
  const architecture = `<a class="text-link architecture-open" href="${item.caseRoute}?view=architecture" aria-label="查看${esc(item.productTitle)}的技术架构">技术架构 ${icon('arrow',16)}</a>`;
  return caseLink(item) + architecture + open;
}

function experienceCard(item) {
  // The title link covers the image too. Only the case has a separate tab stop.
  return `<article class="work-tile" data-app="${item.id}">
    <div class="tile-image">${cover(item.id, 'tile')}</div>
    <div class="tile-copy">
      <h2><a class="text-link app-open" href="${item.route}" aria-label="打开应用，${esc(item.productTitle)}">${esc(item.productTitle)}${icon('arrow',20)}</a></h2>
      <p>${esc(item.invitation)}</p>
      <div class="tile-links">${caseLink(item)}</div>
    </div>
  </article>`;
}

export function collection(renderCard, cases = false, intro = '') {
  const view = cases ? 'projects' : 'apps';
  const title = cases ? '产品案例' : 'AI 应用作品集';
  return `<header class="identity-hero folio-page-head">
      <div><h1 class="display-title">${title}</h1><p class="folio-lede">${esc(intro)}</p></div>
    </header>
    <div class="${cases ? 'case-directory' : 'work-grid'}" data-collection="${view}">${apps.map(renderCard).join('')}</div>`;
}

export const methods = [
  ['bank', '转账确认', '#/method?topic=bank', '客服听懂了转账要求，为什么还要我确认？', 'bank'],
  ['companion', '口型同步', '#/method?topic=companion', '怎么判断小关的口型和声音对上了？', 'companion'],
  ['football', '球风计分', '#/method?topic=football', '同一道题改了答案，前一次的分数怎么办？', 'football'],
  ['sources', '播客选题', '#/method?topic=sources', '视频简介没给出答案，晨报里怎么讲？', 'ai-sources'],
];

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
  if (section === 'method' && !slug && query.has('topic') && !methods.some(([key]) => key === query.get('topic'))) return '#/method';
  if (!['', 'apps', 'projects'].includes(section)) return null;
  const cases = section === 'projects';
  const target = cases ? '#/projects' : '#/';
  if (!slug) return query.has('group') ? target : null;
  if (child && (cases || slug !== 'ai-sources')) return target;
  if (section === 'apps' && slug === course.id) return courseBookmark(query);
  if (section === 'apps' && slug === 'voice' && query.has('scenario') &&
      !voiceScenarios.some(({ id }) => id === query.get('scenario'))) return target;
  const link = '#/' + section + '/' + slug;
  return apps.some(item => (cases ? item.caseRoute : item.route).split('?')[0] === link) ? null : target;
}

export function appLauncher() {
  const intro = '我是冯良泽，专注对话式 AI 产品设计。试着让银行客服改个金额，或打断正在说话的小关。';
  return `<section class="portfolio-home section-pad">
    ${collection(experienceCard, false, intro)}
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">为什么这样设计</h2><a class="text-link" href="#/method">查看方法 ${icon('arrow')}</a></div>
      <div class="method-questions">${methods.map(([, , route, question]) =>
        `<a href="${route}">${esc(question)} ${icon('arrow',16)}</a>`).join('')}</div>
    </section>
  </section>`;
}
