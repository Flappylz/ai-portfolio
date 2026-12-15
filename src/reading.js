import { podcastName, productNames } from './data/product-names.js';
import { backTo } from './navigation.js';
import { cover } from './cover.js';
import { accessBadge, accessLegend, applicationLinks, collection, methods } from './portfolio.js';
import { icon } from './icons.js';
import { rentalCase } from './labs/projects.js';
import { apps, voiceScenarios } from './data/projects.js';
import { aiSourcesCaseView, episodeDate } from './ai-sources-case.js';
import { asset, esc } from './template.js';

const caseSections = [
  ['problem', '用户遇到的问题'],
  ['decision', '我的判断'],
  ['tradeoff', '做了什么取舍'],
  ['result', '怎样验证'],
];

function caseStudyView(item) {
  const scenario = voiceScenarios.find(entry => entry.id === item.id);
  const study = item.caseStudy || scenario?.caseStudy;
  if (!study) throw new Error("Case details missing");
  const sections = `<div class="case-sections">${caseSections.map(([key, title], i) =>
    `<section><h2><span aria-hidden="true">0${i+1}</span>${title}</h2><div><p>${esc(study[key])}</p>
      ${key === 'result' ? `<a class="text-link" href="${asset('evidence/' + item.id + '/')}">查看验证记录 ${icon('arrow')}</a>` : ''}</div></section>`).join('')}</div>`;
  let body;
  if (item.id === 'ai-sources') body = aiSourcesCaseView(item, sections, asset);
  else if (item.rental) body = rentalCase(item, sections);
  else if (item.companion) body = companionCaseView(sections);
  else body = voiceCaseEvidence(item, sections);

  const sources = item.id === 'ai-sources';
  const route = item.route;
  const [topic, methodLabel] = item.rental
    ? item.id === 'evaluation' ? ['quality', '了解怎样设定试用条件'] : ['approval', '了解改期为什么要复核']
    : sources ? ['sources', '了解口播如何核验来源'] : ['voice', '了解怎样验证语音打断和回复'];
  const methodRoute = '#/method?topic=' + topic;

  const [back, label] = backTo('projects');
  const next = apps[(apps.indexOf(item) + 1) % apps.length];
  return `<article class="portfolio-case${sources ? ' ai-sources-case' : ''}">
    <nav class="case-nav" aria-label="案例导航">
      <a class="case-back secondary-link" data-collection-back="projects" href="${back}">${icon('back')} ${label}</a>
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
  const prompt = call ? '你好，我想了解一下家庭宽带有什么套餐？' : '可以并开始足球人格测试。我更喜欢在球场上协作。';
  const reply = call
    ? '具体有哪些套餐和价格，需要接入运营商业务系统才能确认。你想办哪个运营商、哪个城市的宽带？'
    : '你倾向先用沟通和配合创造机会。第二题，反击时队友位置更好，你会传球还是自己射门？';
  const check = call
    ? '询问所在地区的宽带价格，观察客服何时追问、何时引用公开规则。再说「转人工」，查看会话内的转接事件。'
    : '接听后说出一个球场选择，核对助手复述的意图和下一道题的题号。说「不方便」可试验退出分支。';
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">一次真实通话的回复</h2>
    <p>2026 年 12 月 12 日，测试用合成中文接入实际语音服务。下列内容摘自同一通话的最终转写和回复字幕。</p>
    <dl class="case-dialogue"><div><dt>来话</dt><dd>${prompt}</dd></div><div><dt>${call ? '客服' : '教练'}</dt><dd>${reply}</dd></div></dl>
  </section>
  ${sections}
  <details class="case-technical"><summary>复现这次判断</summary><p>${check}</p>
  <p>通话页可以展开字幕、指标与会话日志，核对识别、规则命中和播报。麦克风不可用时可切换到文字模拟。</p></details>`;
}

export function projectsView(id, group) {
  if (!id) {
    const cards = collection(group, item => `<article class="case-directory-entry" data-case="${item.id}">
        <div class="case-thumb">${cover(item.id)}</div>
        <div class="case-card-copy">
          <div class="case-card-meta"><span class="case-capability">${esc(item.productTitle)}</span>${accessBadge(item.access)}</div>
          <h2>${esc(item.question)}</h2>
          <p>${esc(item.responsibility)}</p>
        </div>
        <div class="directory-actions">${applicationLinks(item, true)}</div>
      </article>`, true, '每个案例从一个具体问题出发，记录判断、取舍和验证结果。');
    return `<section class="page-intro section-pad portfolio-page">
      ${cards}${accessLegend(group)}</section>`;
  }
  const selected = apps.find(item => item.id === id);
  if (!selected) return null;
  return `<section class="page-intro section-pad portfolio-page case-detail">
    ${caseStudyView(selected)}</section>`;
}

function companionCaseView(sections) {
  return `<section class="case-proof" aria-labelledby="case-proof-title">
    <h2 id="case-proof-title">在模拟舞台验证一轮互动</h2>
    <p>给小满发一句话，查看回复字幕与互动轨迹，再触发一个动作。结束会话后，检查舞台是否停止播报并回到可重新开始的状态。</p>
  </section>
  ${sections}
  <details class="case-technical"><summary>模拟与实时验收的区别</summary>
    <p>站内模拟使用预设回复、动作事件和浏览器语音。Mynah 实时模式需要模型返回真实角色的音视频，再验证口型、插话打断与挂断释放。</p>
  </details>`;
}

export function methodView(topic) {
  const selected = methods.find(([key]) => key === topic) || methods[0];
  return `<section class="page-intro section-pad portfolio-page info-page">
    <header class="page-header folio-page-head">
      <h1 class="display-title">产品方法</h1>
      <p class="folio-lede">从一句话到一次操作，我怎么判断 AI 的回复和行动是否可靠？</p>
    </header>
    <div class="method-layout">
    <nav aria-label="选择产品问题" class="method-nav">${methods.map(([key,label,route,,id]) =>
      `<a href="${route}"${selected[0] === key ? ' aria-current="page"' : ''}>${cover(id)}<span>${label}</span>${icon('arrow',16)}</a>`).join('')}</nav>
    <div class="decision-list">
      <article class="decision-card" id="method-voice" tabindex="-1"${selected[0] === 'voice' ? '' : ' hidden'}><p class="decision-topic">实时语音 · ${productNames.carrier}</p>
        <h2>用户改口后，上一句还要继续播吗？</h2>
        <p>来电者问完套餐，可能在答复中途改问故障。我让打断优先停止旧播报，然后按用户最新一句话重新分流。公开规则能回答的直接答，涉及账户和实时资费的请求进入核验或转人工流程。</p>
        <dl class="decision-facts"><div><dt>怎么验</dt><dd>在客服播报中途打断，改问另一件事。先看旧播报有没有及时停，再对照转写和回复，确认新问题只回答一次。等待时间从用户说完算到第一段有效答复。</dd></div>
        <div><dt>验证范围</dt><dd>2026 年 12 月 12 日，用合成中文录音跑通了两次呼入和一次足球问答。三次均有真实远端播报，挂断后释放了音轨。这三次记录能验证连接和释放音轨。中途打断还需要单独验证。</dd></div></dl>
        <details class="case-technical"><summary>查看通话链路</summary><p>麦克风经 LiveKit WebRTC 进入会话。语音识别与断句生成输入，规则匹配或模型确认后由 ElevenLabs 播报。连接、字幕、播报与挂断按会话记录，服务不可用时可切换到文字模拟。</p></details>
        <a class="text-link" href="#/projects/carrier">查看「${productNames.carrier}」案例 →</a>
      </article>
      <article class="decision-card" id="method-sources" tabindex="-1"${selected[0] === 'sources' ? '' : ' hidden'}><p class="decision-topic">内容生成 · ${podcastName}</p>
        <h2>只拿到标题，该不该替嘉宾总结观点？</h2>
        <p>我把每个入选条目的原链接保留到编辑稿里。只有标题时，晨报给听众留一个回看的问题。简介支持的判断才进入口播，听众可以循着链接自行核对。</p>
        <dl class="decision-facts"><div><dt>怎么验</dt><dd>从一期晨报反查原视频和采集状态，分开记录登记的频道、成功读取的频道和实际收录的条目。</dd></div>
        <div><dt>验证范围</dt><dd>2026 年 12 月 15 日这一期，12 个频道读取成功，收录 12 条更新。这个数字描述当期覆盖范围。</dd></div></dl>
        <details class="case-technical"><summary>查看制作链路</summary><p>按日期采集公开更新，保留来源状态和原链接。编辑稿生成双人播客、PDF 和 PPTX，播放器按日期读取归档。本期录音按每轮台词单独合成，从实际音频得到字幕时码。</p></details>
        <a class="text-link" href="#/projects/ai-sources?view=sources">查看当期制作记录与原始来源 →</a>
      </article>
      <article class="decision-card" id="method-approval" tabindex="-1"${selected[0] === 'approval' ? '' : ' hidden'}><p class="decision-topic">人工复核 · ${productNames.reschedule}</p>
        <h2>客服查到有库存，就能直接改订单吗？</h2>
        <p>店员看到的库存有时已经过期。我把查规则、拟方案和改订单分开。助手能给出建议，店员确认后还要再查一次库存，才允许改动预约。</p>
        <dl class="decision-facts"><div><dt>怎么验</dt><dd>先在知识库里对比提前 18 和 24 小时的答复，再打开订单助手，模拟最后一台相机刚被订走，回看原单有没有被改动。</dd></div>
        <div><dt>验证范围</dt><dd>使用虚构门店的四笔订单。交互原型只修改本页的订单副本，未接入真实库存。</dd></div></dl>
        <details class="case-technical"><summary>查看判断依据</summary><p>只采用生效中的条款。检查申请距原取机的时间、已有改期次数和同款库存。条件不满足时保留原单并交给店员。</p>
          <a class="text-link" href="#/projects/knowledge">查看知识库如何处理旧条款 →</a></details>
        <a class="text-link" href="#/projects/reschedule">查看「${productNames.reschedule}」案例 →</a>
      </article>
      <article class="decision-card" id="method-quality" tabindex="-1"${selected[0] === 'quality' ? '' : ' hidden'}><p class="decision-topic">版本决策 · ${productNames.evaluation}</p>
        <h2>新版答对了八成，为什么还不能试用？</h2>
        <p>一条回复漏了凭证信息，另一条在店员确认前就向顾客承诺改期成功。两条都会拉低通过率，后者还可能让顾客白跑一趟。</p>
        <dl class="decision-facts"><div><dt>怎么验</dt><dd>把两版答复放在同一组问题下比较。先找出会让顾客误以为订单已更改的回复，修正后再提高通过率要求。</dd></div>
        <div><dt>验证范围</dt><dd>只检查十条自拟样例。试用前还需用真实问法测试误判和漏判，不能从这组样例推断线上准确率。</dd></div></dl>
        <details class="case-technical"><summary>查看试用条件</summary><p>改期、退款和代领场景有一条高风险错例就暂缓，其他场景由可调的总体通过率决定。两个条件缺一不可。</p></details>
        <a class="text-link" href="#/projects/evaluation">查看「${productNames.evaluation}」案例 →</a>
      </article>
    </div></div>
  </section>`;
}
