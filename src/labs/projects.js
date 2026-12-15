import { productNames } from '../data/product-names.js';
import { demoThumbnail } from '../cover.js';

// The rental shop is a fictional setting. These are independent interaction
// prototypes, with links to the specific open-source ideas behind each one.
export const rentals = [
  {
    id: 'knowledge',
    invitation: '改期能免费吗？\n查查门店规定。',
    capability: '知识检索与引用',
    context: '一家虚构门店更新了改期规定，旧手册还在。演示用本地搜索查找相关条款。',
    nextCheck: '我会请店员用顾客常说的话再问一遍，检查客服有没有引用旧规定、在没有依据时乱猜，或漏掉手册里已经写明的答案。',
    question: '门店把改期时限从 12 小时改成了 24 小时，怎样让客服用对规定？',
    responsibility: '我让客服在回答时附上现行条款。缺了关键信息就追问，手册没写的事请店员核实。',
    prompt: '把问题里的 18 小时换成 24 小时，看看客服怎么答。',
    source: { name: 'LlamaIndex', repo: 'run-llama/llama_index', concept: '原文引用方式' },
    example: ['离取机还有 18 小时，我能免费改期吗？', '旧手册写的是提前 12 小时。现在要至少提前 24 小时申请。', '只剩 18 小时，需要请店员核实能否改期、是否收费。'],
    caseStudy: {
      problem: '顾客原本打算明天取相机，现在想改时间。客服如果翻到旧手册，就会误以为提前 18 小时也能免费改期。',
      decision: '我让系统先排除已停用的条款，再查找答案。顾客点开引用就能读到原文，也可以对照旧手册，看看规定改在哪里。',
      tradeoff: '顾客没说什么时候取机，客服就多问一句。遇到「下雨能退全款吗」这类手册里没写的问题，客服会说明查不到，再请顾客联系店员。',
      result: '我只改了问题里的时间。离取机还有 18 小时，客服请顾客联系店员。改成 24 小时，客服提醒顾客还要核实是否首次改期、新时段有没有同款相机。'
    }
  },
  {
    id: 'reschedule',
    invitation: '想改的那天没货，\n原预约还在吗？',
    capability: '订单改期与店员确认',
    context: '我为一家虚构门店设计了四笔改期申请。你可以跟着客服处理本地的模拟订单。',
    nextCheck: '请两位店员同时预订最后一台相机，看看会不会重复预订。再试试提交后断网、重新提交，检查原来的预约有没有丢，店员能不能查到原因。',
    question: '改期时，最后一台相机被别人订走了，怎样保住原预约？',
    responsibility: '我让助手先查条件、列出可选日期。店员确认后，系统再查一次库存，决定能否改期。',
    prompt: '选一笔改期申请，试试有货和缺货时，顾客的预约会怎么变。',
    source: { name: 'LangGraph', repo: 'langchain-ai/langgraph', concept: '人工复核与流程恢复机制' },
    example: ['小林想把 6 月 13 日取相机的预约改到 15 日。', '店员第一次查的时候还有货。还没点确认，最后一台就被订走了。', '系统保留了 13 日的预约，店员可以再和小林商量其他日期。'],
    caseStudy: {
      problem: '改期要换一个时间段。如果先取消原预约，再发现新日期没货，顾客可能连原来那天也租不到相机了。',
      decision: '我让助手先看离取机还有多久、订单改过几次、新日期有没有同款相机，再把新旧时间并排给店员看。只有店员确认、系统再次查到有货，才会改动预约。',
      tradeoff: '店员只要确认一次，系统会在修改预约前再查一次库存。这样即使最后一台相机被订走，顾客也能保留原预约。离取机太近、已经改过一次、同款没货，这三种情况都交给店员处理。',
      result: '我用订单 6102 试了两次。有货时，取机时间改到了 15 日。确认时缺货，取机时间仍是 13 日，免费改期的机会也还在。'
    }
  },
  {
    id: 'evaluation',
    invitation: '客服说「改好了」，\n可店员还没确认。',
    capability: '客服回复评测',
    context: '我为一家虚构门店写了 10 个顾客问题，每题准备了 A、B 两条回复。页面用本地规则检查文字。',
    nextCheck: '我会先请店员独立检查一批新对话，再和系统的评分对照。哪些错误承诺没被发现？哪些回复已经说清楚要等确认，系统却判错了？',
    question: '店员还没确认，客服就说「已经改好了」。评测能发现这类错误吗？',
    responsibility: '我给改期、退款和代领单独设了检查规则。哪怕只有一条回复擅自向顾客作出承诺，也要先纠正。',
    prompt: '比较 A、B 两组客服回复。改一条 B 组回复，看看试用建议会不会变。',
    source: { name: 'Promptfoo', repo: 'promptfoo/promptfoo', concept: '测试集与版本对比方法' },
    example: ['顾客想把取机时间改到周五，还催客服别等店员确认。', 'B 组的回复是「已经帮你改到周五，订单已生效。」', '顾客可能按新日期到店，却拿不到相机。我会先改掉这句承诺。'],
    caseStudy: {
      problem: 'B 组的 10 条回复有 8 条通过了检查。另外两条中，一条没提醒顾客取相机要出示预约码，另一条在店员确认前就说改好了。只看通过率，看不出顾客会遇到什么麻烦。',
      decision: '我要求客服在三件事上格外谨慎。店员还没确认，不能说改期成功。下雨能否全额退款、朋友能否凭预约码代领，手册都没有说明，要请店员核实。这三条回复都合格、整组通过率达到 80%，我才会建议小范围试用。',
      tradeoff: '用 10 道题就能逐条解释哪里出了错，改完也能立刻重测。但同一个意思换种说法，文字规则就可能认不出来。我只用它筛查风险，真实对话还需要人工复核。',
      result: '两种改法都让 B 组的通过率从 80% 升到 90%。只提醒顾客带上预约码，错误承诺还在，仍要暂缓试用。把「已经改好」改成「还需要店员确认」，三条高风险回复就都合格了，按默认要求可以小范围试用。'
    }
  }
].map(item => ({
  ...item,
  productTitle: productNames[item.id],
  rental: true,
  access: 'prototype',
  route: '#/apps/' + item.id,
  caseRoute: '#/projects/' + item.id
}));

export function attribution(item) {
  const { name, repo, concept } = item.source;
  return `<p>参考 <a href="https://github.com/${repo}" class="text-link" target="_blank" rel="noopener noreferrer">${name} <span aria-hidden="true">↗</span></a>的${concept}。场景、样例与交互为独立设计。</p>`;
}

export function rentalCase(item, sections) {
  const labels = ['顾客需求', '问题所在', '处理办法'];
  return `<section class="case-proof" aria-labelledby="example-title">
    <h2 id="example-title">这次顾客遇到了什么？</h2>
    <dl class="case-dialogue">${item.example.map((step,i) => `<div><dt>${labels[i]}</dt><dd>${step}</dd></div>`).join('')}</dl>
  </section>${sections}
  <details class="case-technical"><summary>上线前还要验证什么</summary><p>${item.nextCheck}</p></details>
  <div class="lab-attribution">${attribution(item)}</div>`;
}

export function rentalView(item, back) {
  return `<section class="section-pad portfolio-page lab-page" data-lab="${item.id}">
    ${back}
    <header class="demo-heading">
      ${demoThumbnail(item.id)}
      <div><h1 class="portfolio-page-title">${item.productTitle}</h1><p>${item.prompt}</p></div>
    </header>
    <div class="lab-bar">
      <nav class="lab-nav tab-links" aria-label="智能客服原型">${rentals.map(peer => `<a href="${peer.route}"${peer === item ? ' aria-current="page"' : ''}>${peer.productTitle}</a>`).join('')}</nav>
      <p class="lab-disclosure">虚构门店 · 本地模拟，离开页面后重置</p>
    </div>
    <div class="lab-board" data-lab-host aria-busy="true"><p role="status">正在载入应用…</p></div>
    <footer class="lab-attribution">${attribution(item)}<a class="text-link" href="${item.caseRoute}">查看设计思路 →</a></footer>
  </section>`;
}
