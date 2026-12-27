import { allWorksLink } from './site-frame.js';
import { cover } from './cover.js';
import { methods } from './data/method-index.js';
export { methodView, bindMethod } from './method.js';
import { icon } from './icons.js';
import { apps } from './data/projects.js';
import { aiSourcesCaseView, episodeDate } from './ai-sources-case.js';
import { asset, esc } from './template.js';
import { architectureView } from './architecture.js';
export { bindArchitecture } from './architecture.js';

const caseViews = {
  bank: bankCaseView,
  companion: companionCaseView,
  football: footballCaseView,
  'ai-sources': (sections, item) => aiSourcesCaseView(item, sections, asset),
};

function caseStudyView(item, flow) {
  const study = item.caseStudy;
  const caseSections = [
    ['problem', '用户遇到了什么问题'],
    ['decision', '我的设计'],
    ['tradeoff', '我的取舍'],
    ['result', study.resultTitle || '测试结果'],
  ];
  const sections = `<div class="case-sections">${caseSections.map(([key, title], i) =>
    `<section><h2><span aria-hidden="true">0${i+1}</span>${esc(title)}</h2><div><p>${esc(study[key])}</p>
      ${key === 'result' ? `<a class="text-link" href="${asset('evidence/' + item.id + '/')}">查看验证记录 ${icon('arrow')}</a>` : ''}</div></section>`).join('')}</div>${architectureView(item, flow)}`;
  const body = caseViews[item.id](sections, item);
  const sources = item.id === 'ai-sources';
  const route = item.route;
  const series = methods.find(({ id }) => id === item.id);

  const next = apps[(apps.indexOf(item) + 1) % apps.length];
  return `<article class="portfolio-case${sources ? ' ai-sources-case' : ''}">
    <nav class="case-nav" aria-label="案例导航">
      ${allWorksLink('case-back secondary-link')}
      <a class="text-link" data-architecture-link href="${item.caseRoute}?view=architecture">技术架构 ${icon('arrow',16)}</a>
      <a class="text-link" href="${asset('evidence/' + item.id + '/')}">验证记录 ${icon('arrow',16)}</a>
    </nav>
    <header class="case-header folio-page-head">
      <div>
        <h1>${esc(item.productTitle)}</h1>
        <p class="case-question folio-lede">${esc(item.question)}</p>
        <div class="page-actions"><a class="button primary" href="${route}">打开应用 ${icon('arrow')}</a>
          ${item.access === 'call' ? `<a class="text-link" href="${item.callRoute}">${icon('call')} 语音通话</a>` : ''}
          ${sources ? `<a class="text-link" href="${item.route}/topic">生成播客 ${icon('wave')}</a><a class="text-link" href="${item.route}/daily/${episodeDate}">收听本期 ${icon('arrow')}</a>` : ''}
        </div>
      </div>
      <div class="case-art">${cover(item.id, 'detail')}</div>
    </header>
    <dl class="case-facts">
      <div><dt>项目背景</dt><dd>${esc(item.context)}</dd></div>
      <div><dt>我的职责</dt><dd>${esc(item.responsibility)}</dd></div>
    </dl>
    ${body}
    <nav class="case-method" aria-label="继续阅读">
      <a class="text-link" href="${series.route}">${esc(item.productTitle)} · ${series.questions.length} 个设计问题 ${icon('arrow',16)}</a>
      <a class="text-link" href="${next.caseRoute}">下一个案例 · ${esc(next.productTitle)} ${icon('arrow')}</a>
    </nav>
  </article>`;
}

function bankCaseView(sections) {
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">从一杯咖啡查起</h2>
    <p>打开岚湾银行，点「AI 客服」气泡，试试下面几句话。如果气泡收起来了，可以点屏幕边缘的小岚头像，或从「我的」进入「小岚 AI 客服」。请使用演示数据，不要输入真实卡号或密码。</p>
    <dl class="case-dialogue">
      <div><dt>查一笔消费</dt><dd>问「近七天的餐饮支出」，再问「第一笔呢」。对照明细里的商户和金额，看看客服找的是哪笔消费。</dd></div>
      <div><dt>查优惠</dt><dd>问「有哪些活动」，找找海风咖啡日。只看活动详情，报名状态会变吗？</dd></div>
      <div><dt>改个金额</dt><dd>先说「查余额」，再说「给林晓转 200 元」。接着发「改成 20 元」，看看卡片上的收款人和金额。决定不转了，可以点「放弃转账」。</dd></div>
    </dl>
  </section>
  ${sections}
  <details class="case-technical"><summary>如果我想查林晓的余额呢？</summary>
    <p>林晓是样例收款人。你可以在自己的账单里查到与她往来的款项。查询她的余额属于越权请求，客服应当拒绝。系统只提供当前演示账户的数据。</p>
  </details>`;
}

function footballCaseView(sections) {
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">语音测试摘录</h2>
    <p>Leo 问「现在方便吗」，球迷答「没问题」。如果把这句也计入球风，后面就少了一题。我用六段合成语音接听来电，确认 Leo 只给后五次回答计分。</p>
    <dl class="case-dialogue">
      <div><dt>教练</dt><dd>第二题，反击时，你有机会射门，但队友的位置更好。你会传给队友，还是自己射门？</dd></div>
      <div><dt>球迷</dt><dd>我会传给队友。</dd></div>
      <div><dt>教练</dt><dd>你把球传给了队友。第三题，两名后卫同时上抢。你会先回传、向前突破，还是护住球等机会？</dd></div>
    </dl>
    <p>这段 9 秒的录音从 Leo 确认传球的那一刻开始。</p>
    <audio controls preload="none" class="record-speech" src="${asset('evidence/football/leo-press.wav')}" aria-label="播放 Leo 从反击转到两人逼抢的通话片段"></audio>
    <a class="text-link" href="${asset('evidence/football/#pass')}">换成「传给右侧无人盯防的队友」，Leo 听懂了吗？ →</a>
  </section>
  ${sections}
  <details class="case-technical"><summary>自己试一次</summary>
    <p>接听时试着说「可以，丢球了我会先回防」。看看教练能不能记住你的选择，接着问你反击时会怎么踢。再接一次电话，试试说「现在不方便」。</p>
    <p>在通话页展开字幕和通话记录，可以对照你说的话和助手的答复。没有麦克风时，可以用文字体验问答。</p>
  </details>`;
}

export function projectsView(id, flow) {
  const selected = apps.find(item => item.id === id);
  if (!selected) return null;
  return `<section class="page-intro section-pad portfolio-page case-detail">
    ${caseStudyView(selected, flow)}</section>`;
}

function companionCaseView(sections) {
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">试着打断一次模拟面试</h2>
    <p>暂时不方便开麦？先看<a class="text-link" href="${asset('evidence/companion/#interview')}">27 秒面试陪练实录</a>。录屏里由合成语音提问，小关实时回答。</p>
    <dl class="case-dialogue">
      <div><dt>先打字</dt><dd>发一句「请当我的面试官，问我一个产品设计问题」。不用开麦，也能听到小关提问。</dd></div>
      <div><dt>中途插话</dt><dd>打开麦克风，趁她还在说话时插一句「换个问题，问我怎么做用户访谈」。也可以直接把这句话发给她。</dd></div>
      <div><dt>听她怎么接</dt><dd>留意她什么时候停下，嘴唇有没有跟着合上。再听下一题，话题换成用户访谈了吗？</dd></div>
    </dl>
  </section>
  ${sections}
  <details class="case-technical"><summary>不接通语音，能试哪些动作？</summary>
    <p>点「眨眼」「点头」「笑一笑」「摇头」或「靠近一点」，浏览器就能播放对应的动作。这一步不需要连接语音服务，也不用开麦。</p>
  </details>`;
}
