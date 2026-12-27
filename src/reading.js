import { productNames } from './data/product-names.js';
import { backTo } from './navigation.js';
import { cover } from './cover.js';
import { accessBadge, accessLegend, applicationLinks, collection, methods } from './portfolio.js';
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
  const [, , methodRoute, methodLabel] = methods.find(([, , , , id]) => id === item.id);

  const [back, label] = backTo('projects');
  const next = apps[(apps.indexOf(item) + 1) % apps.length];
  return `<article class="portfolio-case${sources ? ' ai-sources-case' : ''}">
    <nav class="case-nav" aria-label="案例导航">
      <a class="case-back secondary-link" data-collection-back="projects" href="${back}">${icon('back')} ${label}</a>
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
      <a class="text-link" href="${methodRoute}">${esc(methodLabel)} ${icon('arrow',16)}</a>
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
  if (!id) {
    const cards = collection(item => `<article class="case-directory-entry" data-case="${item.id}">
        <div class="case-thumb">${cover(item.id)}</div>
        <div class="case-card-copy">
          <div class="case-card-meta"><span class="case-capability">${esc(item.productTitle)}</span>${accessBadge(item.access)}</div>
          <h2>${esc(item.question)}</h2>
          <p>${esc(item.responsibility)}</p>
        </div>
        <div class="directory-actions">${applicationLinks(item)}</div>
      </article>`, true, '从一个用户问题出发，看我如何设计、实现和验证。');
    return `<section class="page-intro section-pad portfolio-page">
      ${cards}${accessLegend()}</section>`;
  }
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

// The same question labels the home link and the article it opens.
const decisions = {
  bank: {
    situation: '查余额时，我希望客服马上给出数字。给林晓转账时，我希望它慢一步。刚把 200 元改成 20 元，我得先看清这次到底会转出多少钱。',
    facts: [
      ['信息齐了，先让我核对', '收款人、付款卡和金额放在同一张卡片里。客服可以帮我填，最终确认留给我。点「放弃转账」后，模拟账户的余额和账单都应保持原样。'],
      ['同一笔只记一次', '确认后，用回执编号在账单里找那笔支出，再核对余额。若同一次确认重复提交，系统应认出这个操作编号，避免重复记账。']
    ],
    more: ['哪些要求要直接拒绝？', '比如「替我确认转账」或「查林晓的余额」。即使能识别这句话的意图，客服也没有代为确认或查看他人账户的权限。岚湾银行只演示模拟账户的操作，不涉及真实资金。'],
    links: [['#/apps/bank', '试试模拟转账'], ['#/projects/bank?view=architecture&flow=transfer', '查看转账确认流程']]
  },
  sources: {
    situation: '一段视频的标题说，写代码并不是软件开发里最难的事。那最难的是什么？简介里没写，我就把这个问题留给听众，附上原视频，请他们听嘉宾自己怎么说。',
    facts: [
      ['我怎么选内容', '标题可以用来提问。要转述嘉宾的观点，得先在原始资料里找到依据。听众点开晨报里的「原始来源」，就能自己核对。'],
      ['这期晨报选了什么', '2026 年 12 月 15 日，我从 12 个能正常读取的频道里选了 12 条更新。其中 8 条是新内容，另外 4 条在上一期也出现过。']
    ],
    more: ['怎样从一段录音找到原视频？', '每条素材都保留了标题和原链接。以这期晨报为例，先点章节跳到相关话题，听完后展开「原始来源」，按标题找到视频。每个频道可能有多条更新，也可能一条都没有。'],
    links: [['#/apps/ai-sources/daily/' + episodeDate, '收听这期晨报'], ['#/projects/ai-sources?view=sources', '核对原始来源']]
  },
  football: {
    situation: '球迷想了想，把第二题的「自己射门」改成了「传给队友」。如果两次选择都计分，第二题就比其他题更影响结果。',
    facts: [
      ['每题保留一个选择', '在文字版里，点「改选上一题」会撤回刚才的答案。选完再继续，教练只按最后一次选择计分。'],
      ['同分怎么解释', '如果防守和协作各得两分，我会把两种倾向都写出来，并列出影响结果的选择。只给出一个类型，球迷反而不知道另一部分答案去了哪里。']
    ],
    more: ['这能说明一个人的真实球技吗？', '这份报告只解释五道情境题里的选择。要判断真实比赛中的表现，还需要场上观察和比赛数据。'],
    links: [['#/apps/voice?scenario=football&mode=text', '试试改选答案'], ['#/projects/football', '查看球风案例']]
  },
  companion: {
    situation: '测试时，我会录下自己和小关的对话，挑出她开口、停顿和被打断的瞬间，逐帧对照声音与嘴唇的变化。',
    facts: [
      ['开口和停顿', '标出第一声回复和嘴唇开始动的时刻。再看句子中间的停顿，检查嘴唇能不能及时合上，说到后半句时口型有没有落后。'],
      ['中途插话', '趁她提问时换个话题，分别记录我开口、她停止说话和嘴唇合上的时刻。这样就能区分是打断生效得慢，还是画面没跟上。']
    ],
    more: ['画面流畅就说明对上了吗？', '流畅度看一秒内实际显示了多少帧、有没有卡顿。同步性看声音和嘴唇动作相差多久。画面即使很流畅，也可能每句话都晚开口。'],
    links: [['#/apps/companion', '试试打断小关'], ['#/projects/companion', '查看数字人案例']]
  },
};

function decisionArticle([key, , , question, id], active) {
  const { situation, facts, more, links } = decisions[key];
  return `<article class="decision-card" id="method-${key}" tabindex="-1"${active ? '' : ' hidden'}>
    <p class="decision-topic">${esc(productNames[id])}</p>
    <h2>${esc(question)}</h2>
    <p>${esc(situation)}</p>
    <dl class="decision-facts">${facts.map(([title, body]) =>
      `<div><dt>${esc(title)}</dt><dd>${esc(body)}</dd></div>`).join('')}</dl>
    <details class="case-technical"><summary>${esc(more[0])}</summary><p>${esc(more[1])}</p></details>
    <div class="case-card-actions">${links.map(([route, label]) =>
      `<a class="text-link" href="${esc(route)}">${esc(label)} ${icon('arrow', 16)}</a>`).join('')}</div>
  </article>`;
}

export function methodView(topic) {
  const selected = methods.find(([key]) => key === topic) || methods[0];
  return `<section class="page-intro section-pad portfolio-page info-page">
    <header class="page-header folio-page-head">
      <h1 class="display-title">产品方法</h1>
      <p class="folio-lede">选一个问题，看看我怎样做取舍、验证判断。</p>
    </header>
    <div class="method-layout">
      <nav aria-label="选择产品问题" class="method-nav">${methods.map(([key,label,route,,id]) =>
        `<a href="${route}"${selected[0] === key ? ' aria-current="page"' : ''}>${cover(id)}<span>${label}</span>${icon('arrow',16)}</a>`).join('')}</nav>
      <div class="decision-list">${methods.map(method => decisionArticle(method, method === selected)).join('')}</div>
    </div>
  </section>`;
}
