import { methods, questionCount } from './data/method-index.js';
import { notes } from './data/method-notes.js';
import { bindExample, exampleView } from './method-examples.js';
import { episodeDate } from './ai-sources-case.js';
import { cover } from './cover.js';
import { icon } from './icons.js';
import { asset, esc } from './template.js';

const number = n => String(n).padStart(2, '0');

function reference(series, ref) {
  const { demo, caseRoute, id } = series;
  const daily = demo + '/daily/' + episodeDate;
  if (ref.startsWith('evidence#')) return asset('evidence/' + id + '/' + ref.slice('evidence'.length));
  if (ref.endsWith('Flow')) return caseRoute + '?view=architecture&flow=' + ref.slice(0, -4);
  return {
    case: caseRoute, demo, daily, sources: caseRoute + '?view=sources', topic: demo + '/topic',
    transcript: daily + '?view=transcript', motion: demo + '?flow=motion',
    call: demo.replace('&mode=text', ''), transfer: demo + '?flow=transfer',
    coffee: demo + '?flow=coffee', handoff: demo + '?flow=handoff',
    evidence: asset('evidence/' + id + '/'), film: asset('evidence/companion/#interview'),
  }[ref];
}

function products(current) {
  return `<nav class="method-nav" aria-label="按作品选择问题">${methods.map(series =>
    `<a href="${series.route}"${current === series ? ' aria-current="page"' : ''}>
      ${cover(series.id)}<span>${series.productTitle}<small>${series.questions.length} 个问题</small></span>
    </a>`).join('')}</nav>`;
}

function questionIndex({ productTitle, questions }, selected) {
  return `<nav class="question-index" id="question-index" tabindex="-1" aria-label="${productTitle}的问题目录">
    <h2>${productTitle}<span>本组 ${questions.length} 问</span></h2>
    <ol>${questions.map(({ href, title }, i) =>
      `<li><a href="${esc(href)}"${i === selected ? ' aria-current="step"' : ''}>
        <span aria-hidden="true">${number(i + 1)}</span>${esc(title)}
      </a></li>`).join('')}</ol>
  </nav>`;
}

function article(series, index) {
  const { topic, productTitle, demo, id, caseRoute, questions } = series;
  const { key, title } = questions[index];
  const { lead, points, check, experiment, link, action } = notes[topic][key];
  const showFirst = experiment === 'quality' || experiment === 'scene';
  const example = exampleView(experiment);
  const nextGroup = methods[(methods.indexOf(series) + 1) % methods.length];
  const next = questions[index + 1] || nextGroup.questions[0];
  const nextLabel = questions[index + 1] ? '下一问' : '下一组 · ' + nextGroup.productTitle;
  const primary = reference(series, link);
  const links = new Map([[primary, action]]);
  const tryIt = key === 'source' ? [reference(series, 'daily'), '收听这期晨报'] : [demo, '体验应用'];
  for (const [href, label] of [tryIt, [caseRoute, '查看案例'], [asset('evidence/' + id + '/'), '验证记录']]) {
    if (!links.has(href) && links.size < 3) links.set(href, label);
  }
  return `<article class="decision-card" id="method-${topic}" tabindex="-1">
    <header class="method-toolbar">
      <p class="decision-topic"><span>${number(index + 1)} / ${number(questions.length)}</span> ${productTitle}</p>
      <button type="button" class="question-jump" data-jump-index>目录 ${icon('book', 15)}</button>
      <button type="button" data-copy-question>${icon('copy', 15)} <span>复制链接</span></button>
    </header>
    <div class="question-copy" role="status"></div>
    <h2>${esc(title)}</h2>
    ${showFirst ? example : ''}
    <p class="decision-lead">${esc(lead)}</p>
    ${showFirst ? '' : example}
    <div class="decision-points">${points.map(([label, text]) =>
      `<section><h3>${esc(label)}</h3><p>${esc(text)}</p></section>`).join('')}</div>
    <section class="decision-check"><h3>${icon('check', 17)}${link === 'film' ? '回看时留意' : '怎么验证'}</h3><p>${esc(check)}</p></section>
    <div class="case-card-actions">${[...links].map(([href, label]) =>
      `<a class="text-link" href="${esc(href)}">${esc(label)} ${icon('open', 15)}</a>`).join('')}</div>
    <a class="method-next" href="${esc(next.href)}">
      <span>${nextLabel}</span><strong>${esc(next.title)}</strong>${icon('arrow', 20)}
    </a>
  </article>`;
}

export function methodView(topic, key) {
  const series = methods.find(item => item.topic === topic) || methods[0];
  const index = Math.max(0, series.questions.findIndex(question => question.key === key));
  return `<section class="section-pad portfolio-page method-reader" data-series="${series.topic}">
    <header class="folio-page-head methods-heading"><h1>产品方法</h1>
      <p>${methods.length} 款应用，${questionCount} 个设计问题<span>。选一个，看看我怎样做取舍、验证判断。</span></p></header>
    ${products(series)}
    <div class="method-layout">
      ${questionIndex(series, index)}
      ${article(series, index)}
    </div>
  </section>`;
}

function reveal(el) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'start', behavior: 'instant' });
}

// The table of contents and 下一问 often share a destination. Remember the
// actual control as well as its address so Back restores keyboard focus too.
function matchingLinks(reader, href) {
  return [...reader.querySelectorAll('a[href]')].filter(el => el.getAttribute('href') === href);
}

export function bindMethod(host, focus) {
  const reader = host.querySelector('.method-reader');
  const card = reader.querySelector('.decision-card');
  const menu = reader.querySelector('.question-index');
  const current = menu.querySelector('[aria-current]');
  const jump = card.querySelector('[data-jump-index]');
  const share = card.querySelector('[data-copy-question]');
  const feedback = card.querySelector('.question-copy');
  const url = new URL(current.getAttribute('href'), location.href).href;
  const saved = history.state?.reader;
  bindExample(reader);
  // Each history entry owns a position. Two visits to the same question
  // can have different positions, so a single per-URL scroll cache won't do.
  reader.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey || link.href === location.href) return;
    const href = link.getAttribute('href');
    const item = { hash: location.hash, top: scrollY, link: href, at: matchingLinks(reader, href).indexOf(link) };
    history.replaceState({ ...history.state, reader: item }, '');
  });
  jump.addEventListener('click', () => reveal(menu));
  // Clicking a bookmark for the current question doesn't trigger hashchange.
  current.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    reveal(card);
  });
  share.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = '已复制这一问的链接';
    } catch {
      const field = document.createElement('input');
      field.value = url;
      field.readOnly = true;
      field.setAttribute('aria-label', '复制这一问的链接');
      feedback.replaceChildren('请手动复制链接', field);
      field.select();
    }
  });
  if (saved?.hash === location.hash && Number.isFinite(saved.top)) {
    const matches = matchingLinks(reader, saved.link);
    const origin = matches[saved.at] || matches[0];
    (origin || card).focus({ preventScroll: true });
    window.scrollTo({ top: saved.top, behavior: 'instant' });
    if (origin) {
      const rect = origin.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= innerHeight) origin.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  } else if (focus === 'item') {
    // Keep the full directory in sight on wide screens. On a phone, move
    // directly to the answer, with a one-tap return to the directory.
    if (jump.getClientRects().length) reveal(card);
    else current.focus({ preventScroll: true });
  } else if (focus === 'product') {
    reader.querySelector('.method-nav [aria-current]').focus({ preventScroll: true });
  } else if (focus === 'next') reveal(card);
  else card.focus({ preventScroll: true });
}
