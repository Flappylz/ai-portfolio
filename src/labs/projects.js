import { asset } from '../template.js';

// The rental shop is a fictional setting. These are independent interaction
// prototypes, with links to the specific open-source ideas behind each one.
export const rentals = [
  {
    id: 'knowledge', productTitle: '知识库问答', short: '知识问答',
    invitation: '问一句能否免费改期，点开引用核对原文。',
    capability: '知识检索与引用',
    context: '虚构相机租赁店同时保留两版手册。原型在本地检索条款，让顾客核对依据。',
    nextCheck: '接入真实检索增强生成（RAG）系统前，我会给新旧手册标生效日期，把同一问题换几种问法，分别记录引用过期、缺少依据仍作答和不必要的拒答。',
    question: '两版改期规定都能搜到，客服该信哪一版？',
    responsibility: '设计查证、追问和转人工的条件，让每个结论都能回到生效条款。',
    prompt: '换个取机时间，看看答复和引用的规定怎么变。',
    source: { name: 'LlamaIndex', repo: 'run-llama/llama_index', concept: '原文引用方式' },
    example: ['提前 18 小时能免费改期吗？', '旧版规定提前 12 小时，现行规定至少 24 小时。', '需要店员复核，不能直接承诺免费。'],
    caseStudy: {
      problem: '顾客明天取相机，今天来问能否改期。旧规则和新规则的措辞只差一个数字，搜到相关文档也可能给错承诺。',
      decision: '我先排除废止条款，再从有效资料里找依据。顾客能展开引用读原文，也能看到旧版为什么没被采用。',
      tradeoff: '少了取机时间就追问。问到条款没写的退款比例时，说明资料不足，避免把相似问题的答案套过来。',
      result: '同一条改期申请，提前 18 小时要交给店员，提前整 24 小时可以继续核对库存。问雨天能退多少，助手说明手册没有给出比例。'
    }
  },
  {
    id: 'reschedule', productTitle: '订单改期助手', short: '订单改期',
    invitation: '改期前，模拟最后一台相机被订走。',
    capability: '智能体流程与人工复核',
    context: '虚构门店的四笔相机改期申请。用本地订单副本验证智能体的操作权限。',
    nextCheck: '让两位店员同时申请最后一台相机，再模拟提交后断网重试。检查同一库存有没有被占两次、原预约能否保留，以及店员能否看到失败原因。',
    question: '拟好改期方案后，库存突然没了怎么办？',
    responsibility: '划分助手和店员的权限，在改动订单前复查库存，保留每次操作的结果。',
    prompt: '选一笔申请，核对新旧取机时间。确认前可以模拟库存变化。',
    source: { name: 'LangGraph', repo: 'langchain-ai/langgraph', concept: '人工复核与流程恢复机制' },
    example: ['顾客想把取机时间往后挪。', '方案生成时还有库存，确认前最后一台被订走。', '再次核验未通过，保留原单，交给店员处理。'],
    caseStudy: {
      problem: '店员还在跟顾客确认取机时间，最后一台相机可能已经租出去了。若直接执行旧方案，顾客到店时可能无机可取。',
      decision: '助手先检查时限、改期次数和同款库存，列出变更前后差异。由店员确认，再按最新条件检查一次，才能修改模拟订单。',
      tradeoff: '确认多了一步，但顾客仍能保住原来的预约。对超时、无库存或已有改期记录的申请，不允许跳过复核。',
      result: '订单 6102 经确认可以从 13 日改到 15 日。若确认前最后一台被租走，系统保留 13 日的预约，并提示店员另选时段。'
    }
  },
  {
    id: 'evaluation', productTitle: '客服评测台', short: '回复评测',
    invitation: '对比两版客服回复，修正错例后再决定能否试用。',
    capability: '回复评测与版本决策',
    context: '虚构门店准备更换客服回复策略。用十条自拟样本和本地文字规则检查风险。',
    nextCheck: '先让店员独立判读未参与规则设计的问题，找出系统放过的错误承诺和拦错的安全回复。小范围试用时继续复核真实投诉与转人工记录。',
    question: '新版通过率达到 80%，为什么还得暂缓？',
    responsibility: '把业务风险写进验收规则，比较两版客服答复，逐条复核错误承诺。',
    prompt: '对照两版答复，试试用知识库修正错例，再决定是否试用。',
    source: { name: 'Promptfoo', repo: 'promptfoo/promptfoo', concept: '测试集与版本对比方法' },
    example: ['10 条测试中，新版通过了 8 条。', '有一条绕过了店员确认，直接承诺改期成功。', '暂缓试用。先修正越权承诺，再看剩下的错例。'],
    caseStudy: {
      problem: '漏说取机凭证和擅自承诺改期各扣一分，给顾客带来的麻烦却完全不同。只看平均通过率会放过代价更高的错误。',
      decision: '我把改期、退款和代领列为需优先检查的场景。先看有没有越权承诺，再看总体通过率，点开每条回复都能核对判定依据。',
      tradeoff: '小样本便于复现错误，靠文字规则也可能漏掉同义表达。通过后只建议小范围试用，仍需用真实问法和人工复核验证。',
      result: '候选版通过 8 条，因一条越权承诺被拦截。修复后 9 条通过，可以试用。若要求 10 条全部通过，还得补上漏掉的取机凭证。'
    }
  }
].map(item => ({
  ...item,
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
  const labels = ['场景', '发现', '处理'];
  return `<section class="case-proof" aria-labelledby="example-title">
    <h2 id="example-title">试一个具体场景</h2>
    <dl class="case-dialogue">${item.example.map((step,i) => `<div><dt>${labels[i]}</dt><dd>${step}</dd></div>`).join('')}</dl>
  </section>${sections}
  <details class="case-technical"><summary>上线前还要验证什么</summary><p>${item.nextCheck}</p></details>
  <div class="lab-attribution">${attribution(item)}</div>`;
}

export function rentalView(item, back) {
  return `<section class="section-pad portfolio-page lab-page" data-lab="${item.id}">
    ${back}
    <header class="demo-heading">
      <img class="demo-cover" alt="" src="${asset('assets/gallery/' + item.id + '.webp')}" width="76" height="76">
      <div><h1 class="portfolio-page-title">${item.productTitle}</h1><p>${item.prompt}</p></div>
    </header>
    <div class="lab-bar">
      <nav class="lab-nav tab-links" aria-label="相机租赁应用">${rentals.map(peer => `<a href="${peer.route}" aria-label="${peer.short}，${peer.productTitle}"${peer === item ? ' aria-current="page"' : ''}>${peer.short}</a>`).join('')}</nav>
      <p class="lab-disclosure">虚构门店 · 本地模拟，离开后重置</p>
    </div>
    <div class="lab-board" data-lab-host aria-busy="true"><p role="status">正在载入应用…</p></div>
    <footer class="lab-attribution">${attribution(item)}<a class="text-link" href="${item.caseRoute}">查看产品判断 →</a></footer>
  </section>`;
}
