import { productNames } from './data/product-names.js';
import { backTo } from './navigation.js';
import { cover } from './cover.js';
import { accessBadge, accessLegend, applicationLinks, collection, methods } from './portfolio.js';
import { icon } from './icons.js';
import { rentalCase } from './labs/projects.js';
import { apps, voiceScenarios } from './data/projects.js';
import { aiSourcesCaseView, episodeDate } from './ai-sources-case.js';
import { asset, esc } from './template.js';
import { architectureView } from './architecture.js';
export { bindArchitecture } from './architecture.js';

const caseSections = [
  ['problem', '用户遇到了什么问题'],
  ['decision', '我的设计'],
  ['tradeoff', '我的取舍'],
  ['result', '测试结果'],
];

function caseStudyView(item, flow) {
  const scenario = voiceScenarios.find(entry => entry.id === item.id);
  const study = item.caseStudy || scenario?.caseStudy;
  if (!study) throw new Error("Case details missing");
  const sections = `<div class="case-sections">${caseSections.map(([key, title], i) =>
    `<section><h2><span aria-hidden="true">0${i+1}</span>${title}</h2><div><p>${esc(study[key])}</p>
      ${key === 'result' ? `<a class="text-link" href="${asset('evidence/' + item.id + '/')}">查看验证记录 ${icon('arrow')}</a>` : ''}</div></section>`).join('')}</div>${architectureView(item, flow)}`;
  let body;
  if (item.id === 'ai-sources') body = aiSourcesCaseView(item, sections, asset);
  else if (item.rental) body = rentalCase(item, sections);
  else if (item.companion) body = companionCaseView(sections);
  else body = voiceCaseEvidence(item, sections);

  const sources = item.id === 'ai-sources';
  const route = item.route;
  const [topic, methodLabel] = item.rental
    ? item.id === 'evaluation' ? ['quality', '怎样判断客服回复能不能用'] : ['approval', '为什么改期前要再查一次库存']
    : sources ? ['sources', '怎样核对晨报的出处'] : ['voice', '语音助手怎样处理插话'];
  const methodRoute = '#/method?topic=' + topic;

  const [back, label] = backTo('projects');
  const next = apps[(apps.indexOf(item) + 1) % apps.length];
  return `<article class="portfolio-case${sources ? ' ai-sources-case' : ''}">
    <nav class="case-nav" aria-label="案例导航">
      <a class="case-back secondary-link" data-collection-back="projects" href="${back}">${icon('back')} ${label}</a>
      <a class="text-link" data-architecture-link href="${item.caseRoute}?view=architecture">技术架构 ${icon('arrow',16)}</a>
      <a class="text-link" href="${asset('evidence/' + item.id + '/')}">验证记录 ${icon('open',16)}</a>
    </nav>
    <header class="case-header folio-page-head">
      <div>
        <h1>${esc(item.productTitle)}</h1>
        <p class="case-question folio-lede">${esc(item.question)}</p>
        <div class="page-actions"><a class="button primary" href="${route}">打开应用 ${icon('open')}</a>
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
      <a class="text-link" href="${methodRoute}">${methodLabel} ${icon('open',16)}</a>
      <a class="text-link" href="${next.caseRoute}">下一个案例 · ${esc(next.productTitle)} ${icon('arrow')}</a>
    </nav>
  </article>`;
}

function voiceCaseEvidence(item, sections) {
  const call = item.id === 'carrier';
  const prompt = call ? '你好，我想了解一下家庭宽带有什么套餐？' : '我更喜欢在球场上协作。';
  const reply = call
    ? '具体有哪些套餐和价格，需要接入运营商业务系统才能确认。你想办哪个运营商、哪个城市的宽带？'
    : '你倾向先用沟通和配合创造机会。第二题，反击时队友位置更好，你会传球还是自己射门？';
  const check = call
    ? '先问「家里装宽带要多少钱？」。看客服会不会先问你在哪个城市、用哪家运营商。再说「转人工」，看看通话记录里有没有这次请求。'
    : '接听后，告诉教练你会怎么踢。听听他有没有理解你的选择，接下来问的是不是第二题。再接一次电话，试着说「现在不方便」。';
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">语音测试摘录</h2>
    <p>2026 年 12 月 12 日，我用一段合成的普通话录音测试了语音服务。下面摘录了当时的语音识别结果和助手回复。</p>
    <dl class="case-dialogue"><div><dt>录音节选</dt><dd>${prompt}</dd></div><div><dt>${call ? '客服' : '教练'}</dt><dd>${reply}</dd></div></dl>
  </section>
  ${sections}
  <details class="case-technical"><summary>自己试一次</summary><p>${check}</p>
  <p>在通话页展开字幕和通话记录，可以对照你说的话和助手的答复。没有麦克风时，可以用文字体验问答。</p></details>`;
}

export function projectsView(id, group, flow) {
  if (!id) {
    const cards = collection(group, item => `<article class="case-directory-entry" data-case="${item.id}">
        <div class="case-thumb">${cover(item.id)}</div>
        <div class="case-card-copy">
          <div class="case-card-meta"><span class="case-capability">${esc(item.productTitle)}</span>${accessBadge(item.access)}</div>
          <h2>${esc(item.question)}</h2>
          <p>${esc(item.responsibility)}</p>
        </div>
        <div class="directory-actions">${applicationLinks(item, true)}</div>
      </article>`, true, '从一个具体问题出发，看产品怎么设计、技术上怎么实现，以及测试发现了什么。');
    return `<section class="page-intro section-pad portfolio-page">
      ${cards}${accessLegend(group)}</section>`;
  }
  const selected = apps.find(item => item.id === id);
  if (!selected) return null;
  return `<section class="page-intro section-pad portfolio-page case-detail">
    ${caseStudyView(selected, flow)}</section>`;
}

function companionCaseView(sections) {
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">小满会怎么回应「比个心」？</h2>
    <p>给小满发「比个心」，她会做出手势。再请她挥挥手，看看动作和回复能不能一一对应。结束对话后，声音和动作都应该停下。</p>
  </section>
  ${sections}
  <details class="case-technical"><summary>现在能体验到什么？</summary>
    <p>现在的回复和动作都是预设的，浏览器可以朗读回复。接入实时音视频后，还要检查小满说话时的口型、被打断时的反应，以及结束通话后麦克风有没有关闭。</p>
  </details>`;
}

// The same question labels the home link and the article it opens.
const decisions = {
  voice: {
    situation: '顾客正听着宽带套餐介绍，忽然插了一句「先别说套餐了，我家又断网了」。我希望客服马上停下来，先帮他排查断网的原因。',
    facts: [
      ['下一次怎么测', '我会在客服介绍套餐时插话，听它能否停下来，转而处理断网问题。我会从顾客说完开始计时，直到客服说出第一句有用的答复。「请稍等」不算。'],
      ['哪些已经测过', '2026 年 12 月 12 日，我用合成录音拨了两次宽带客服电话。两次都能听到回复，挂断后麦克风也都关闭了。这两次没有中途插话，打断效果还需要单独测试。']
    ],
    more: ['怎样查出客服在哪一步听错了？', '通话通过 LiveKit WebRTC 传输声音。把顾客说的原话、屏幕上的转写和助手的回复对照起来，就能区分是听错了问题，还是理解后答错了。语音服务通过 ElevenLabs 朗读回复。'],
    links: [['#/apps/voice?scenario=carrier', '试试语音通话'], ['#/projects/carrier', '查看通话案例']]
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
  approval: {
    situation: '顾客想把取相机的日期从 13 日改到 15 日。店员刚查过，15 日还剩一台。等顾客回消息的几分钟里，最后一台可能已经被别人订走了。',
    facts: [
      ['我把确认放在哪一步', '助手先核对门店规定，列出可以改到哪一天。店员点击「确认改期」时，系统再查一次库存。要是那天已经没货，就保留原来的预约。'],
      ['我怎么测', '用模拟订单 6102 试两次。第一次直接确认，预约改到 15 日。点「重置本单」，再点「模拟确认时缺货」，原预约仍是 13 日，顾客也没有用掉免费改期的机会。']
    ],
    more: ['测试能说明什么？', '这个原型用四笔虚构订单检查改期流程，只在浏览器里修改订单副本。如果两位店员同时提交申请，还需要用真实的库存系统验证最后一台会不会被重复预订。'],
    links: [['#/apps/reschedule?order=6102', '试着给订单 6102 改期'], ['#/projects/knowledge', '查看免费改期的条件']]
  },
  quality: {
    situation: '我为 AI 客服写了 10 组模拟问答，其中两条回复没通过检查。一位顾客问取相机要带什么，客服忘了提醒他出示预约码。另一位顾客想把取机日期改到周五，店员还没确认，客服就说「已经帮你改到周五」。',
    facts: [
      ['为什么先改第二条？', '顾客可能周五赶到店里，才发现预约根本没改。我会把回复改成「改期需要店员确认。在那之前，您原来的预约仍然有效。」'],
      ['为什么只看通过率不够？', '无论先改哪一条，通过率都会从 80% 升到 90%。如果只补一句「请带上预约码」，客服还会让人误以为改期成功。这个问题解决前，我不会建议门店试用。']
    ],
    more: ['我怎样设定试用条件？', '在「客服考场」里，我把改期、雨天退款和他人代领列为高风险问题。三条回复都合格，且整组通过率达到 80%，才建议小范围试用。你可以调高这个要求。10 道模拟题的结果不能代表真实顾客咨询时的准确率。'],
    links: [['#/apps/evaluation?sample=approval', '检查改期回复'], ['#/apps/evaluation?sample=code', '检查取机回复'], ['#/projects/evaluation', '查看评测案例']]
  }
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
      `<a class="text-link" href="${route}">${esc(label)} ${icon('arrow', 16)}</a>`).join('')}</div>
  </article>`;
}

export function methodView(topic) {
  const selected = methods.find(([key]) => key === topic) || methods[0];
  return `<section class="page-intro section-pad portfolio-page info-page">
    <header class="page-header folio-page-head">
      <h1 class="display-title">产品方法</h1>
      <p class="folio-lede">哪些事可以交给 AI，哪些事还得请人确认？</p>
    </header>
    <div class="method-layout">
      <nav aria-label="选择产品问题" class="method-nav">${methods.map(([key,label,route,,id]) =>
        `<a href="${route}"${selected[0] === key ? ' aria-current="page"' : ''}>${cover(id)}<span>${label}</span>${icon('arrow',16)}</a>`).join('')}</nav>
      <div class="decision-list">${methods.map(method => decisionArticle(method, method === selected)).join('')}</div>
    </div>
  </section>`;
}
