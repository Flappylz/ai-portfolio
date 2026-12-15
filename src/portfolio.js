import './portfolio.css';
import { resumeLink } from './site-frame.js';
import { episodePreview } from './ai-sources-case.js';
import { apps } from './data/projects.js';

const asset = (path) => import.meta.env.BASE_URL + path;

export function portraitSources(path, sizes) {
  const image = asset(path.replace(/\.(png|jpg|webp)$/, ''));
  return `src="${image}.webp" srcset="${image}.webp 384w, ${image}@2x.webp 768w" sizes="${sizes}"`;
}

const accessModes = {
  call: ['实时通话', '允许麦克风后通话，也可直接用文字试用。'],
  sandbox: ['站内模拟', '用预设回复体验交互流程。'],
  public: ['外部公开应用', '在新标签打开独立运行的产品。']
};

export function accessBadge(mode) {
  return `<span class="access-badge access-${mode}">${accessModes[mode][0]}</span>`;
}

export function accessLegend() {
  return `<dl class="access-legend" aria-label="体验方式">${Object.entries(accessModes).map(([mode, [, description]]) =>
    `<div><dt>${accessBadge(mode)}</dt><dd>${description}</dd></div>`).join('')}</dl>`;
}

export function projectImage(item, sizes) {
  const path = item.avatar.image;
  return path.startsWith('assets/avatars/') ? portraitSources(path, sizes) : `src="${asset(path)}"`;
}

function experienceCard(item) {
  const simulate = item.access === 'sandbox';
  return `<article class="work-tile">
    <div class="tile-image ${item.avatar.accent}">
      <img ${projectImage(item, '(max-width: 720px) 88vw, 360px')} alt="" loading="lazy">
    </div>
    <div class="tile-copy">
      <div class="tile-meta"><span>${item.capability}</span>${accessBadge(item.access)}</div>
      <h3>${item.productTitle}</h3>
      <p>${item.question}</p>
      <div class="tile-links"><a class="text-link case-open" href="${item.caseRoute}" aria-label="查看${item.productTitle}案例">查看案例 →</a>
        <a class="secondary-link" href="${item.route}">${simulate ? '进入模拟' : '体验通话'} →</a></div>
    </div>
  </article>`;
}

function featuredCase(item) {
  return `<article class="featured-case">
    <div class="featured-meta"><span>精选案例 · 中文晨报</span>${accessBadge(item.access)}</div>
    <h2>AI 信息源 <span lang="en">AI Big Bang</span></h2>
    <p>如何把 12 条更新做成可查证的晨报？</p>
    ${episodePreview(item)}
    <a class="text-link case-open" href="${item.caseRoute}">查看案例与原始来源 →</a>
  </article>`;
}

export function appLauncher() {
  const featured = apps.find(item => item.id === 'ai-sources');
  return `<section class="portfolio-home section-pad">
    <div class="identity-hero">
      <header class="identity-copy folio-page-head">
        <h1>冯良泽<span class="identity-role"><span class="sr-only"> · </span>AI 产品经理</span></h1>
        <p class="folio-lede">在百融云创，我负责语音 Agent 的对话设计和验收指标。<span>此前在中信百信银行，我主导了数字人直播间的设计与上线。</span></p>
        <div class="identity-actions"><a class="button primary" href="#/projects">查看作品 →</a>${resumeLink()}<a class="text-link contact-link" href="#/contact">联系我 →</a></div>
      </header>
      ${featuredCase(featured)}
    </div>
    <div class="evidence-links" aria-label="工作经历与作品证据">
      <a href="#/about"><span>工作履历 · 截至 2026</span><strong>6 <small>年</small></strong><span>产品经验，近 3 年聚焦实时语音 →</span></a>
      <a href="#/about?role=bank"><span>中信百信银行 · 2023–2024</span><strong>300 <small>秒</small></strong><span>数字人直播间上线后人均在线时长 →</span></a>
      <a href="${asset('evidence/ai-sources/')}"><span>AI 信息源 · 2026.12.15</span><strong>12 <small>条</small></strong><span>当期收录，查看选题与核验记录 →</span></a>
    </div>
    <section class="method-preview" aria-labelledby="home-method-title">
      <div class="work-heading"><h2 id="home-method-title">产品判断</h2><a class="text-link" href="#/method">查看产品方法 →</a></div>
      <div class="method-questions"><a href="#/method?topic=voice"><small>实时语音</small><span>用户中途改口，上一句还要播完吗？ →</span></a>
        <a href="#/method?topic=sources"><small>内容可信度</small><span>只有标题时，该替嘉宾总结观点吗？ →</span></a></div>
    </section>
    <section class="selected-work" aria-labelledby="selected-title">
      <div class="work-heading"><h2 id="selected-title">更多作品</h2><a class="text-link" href="#/projects">全部案例 →</a></div>
      <div class="work-grid">${apps.filter(item => item !== featured).map(experienceCard).join('')}</div>
    </section>
  </section>`;
}
