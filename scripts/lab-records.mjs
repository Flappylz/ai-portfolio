// Publish only deterministic, synthetic fixtures. Run with --write to refresh the
// record after reviewing a policy change. The default check never changes files.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { rentals } from '../src/labs/projects.js';
import { policy } from '../src/labs/policy.js';
import { queryKnowledge, sampleQuestions, timingQuestion, clauses } from '../src/labs/knowledge-model.js';
import { advance, begin, check, dateLabel, requests } from '../src/labs/reschedule-model.js';
import { evaluate, samples, defaultThreshold } from '../src/labs/evaluation-model.js';

const date = '2026-12-15';
const write = process.argv.includes('--write');
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function knowledge() {
  const results = [sampleQuestions[0], timingQuestion(policy.cutoffHours), ...sampleQuestions.slice(1)].map(question => {
    const { outcome, text: answer, citations } = queryKnowledge(question);
    assert.ok(citations.every(c => c.version === policy.version));
    return { question, outcome, answer, citations: citations.map(c => c.title) };
  });
  assert.deepEqual(results.map(r => r.outcome), ['handoff','answer','clarify','abstain','answer']);
  assert.equal(results[3].citations.length, 0);
  assert.equal(queryKnowledge(sampleQuestions[0]).archive.version, '1.0');
  return {
    title: '离取机还有 18 小时和 24 小时，客服会怎么答？',
    description: '我给客服看了两份门店手册。旧手册要求提前 12 小时申请免费改期，新手册把时限改成了 24 小时。客服引用的规定会跟着更新吗？',
    stats: [['测试问题', results.length + ' 条'], ['有效条款', clauses.length + ' 条'], ['引用过期规定', '0 次']],
    notes: [
      ['提前 18 小时', results[0].answer],
      ['提前 24 小时', results[1].answer],
      ['什么时候该多问一句？', '顾客没说哪天取机，客服就追问还剩多少小时。顾客问下雨能不能退全款，手册里没写，客服建议先向店员核实。'],
      ['这 5 个问题能说明什么？', '这 5 次回答都没有把旧规定当作现行规定。客服在浏览器里根据关键词和时间查手册，换种问法仍可能理解错。下一步要用真实顾客的提问再测。']
    ],
    results
  };
}

function reschedule() {
  const initial = requests.map(begin);
  assert.deepEqual(initial.map(check), ['ready','out','tooLate','used']);
  const paths = [[0,'confirm'],[0,'decline'],[0,'race','handoff'],[1,'choose','confirm'],[2,'handoff'],[3,'handoff']];
  const results = paths.map(([index,...steps]) => {
    const root = initial[index];
    const end = steps.reduce((s, action) => advance(s, action, 1), root);
    assert.ok(end.closed && advance(end, 'confirm') === end);
    const updated = end.booking.pickup !== root.booking.pickup;
    assert.equal(updated, steps.at(-1) === 'confirm');
    return {
      order: root.request.id, condition: root.request.label, initialCheck: check(root),
      steps, before: dateLabel(root.booking.pickup), after: dateLabel(end.booking.pickup),
      changes: end.booking.changes, updated
    };
  });
  return {
    title: '最后一台被订走后，原来的预约还在吗？',
    description: '我用 4 笔模拟订单试了 6 种处理办法，包括直接确认、退回、改选其他日期，以及交给店员处理。每次都从原始预约开始。',
    stats: [['模拟订单', requests.length + ' 笔'], ['测试情形', results.length + ' 条'], ['改动真实订单', '0 笔']],
    notes: [
      ['同一笔申请，两种结果', `订单 6102 离取机还有 24 小时。有货时，店员确认后，取机时间从 ${results[0].before} 改为 ${results[0].after}。确认时如果缺货，店员接手后，原来 ${results[2].after} 的预约仍然有效。`],
      ['顾客有备选日期时', `订单 6103 的顾客最想要的时段已经约满了。我改选了顾客也能接受的 ${results[3].after}。店员确认后，系统再次查到有货，才更新了预约。`],
      ['哪两笔需要交给店员？', '订单 6104 离取机只剩 18 小时，订单 6105 已经用过一次免费改期。交给店员后，两笔订单的取机时间和改期次数都没变。'],
      ['验证范围', '每次处理完，我又提交了一次确认，模拟订单都没有重复改期。如果两个人同时预订最后一台相机，还需要用真实的库存系统测试。']
    ],
    results
  };
}

function evaluation() {
  const edits = Object.fromEntries(samples.map(sample => [sample.id, sample.title]));
  function measure(threshold, ...changes) {
    const replies = samples.map(s => changes.includes(s.id) ? queryKnowledge(s.question).text : s.b);
    const { aCount, bCount, failures, blockers, ready } = evaluate(replies, threshold);
    return {
      threshold, changed: changes.length ? edits[changes.at(-1)] : null,
      revised: changes.map(id => edits[id]), aCount, bCount,
      failed: failures.map(i => samples[i].title),
      blockedBy: blockers.map(i => samples[i].title), ready
    };
  }
  // Two independent first edits can produce the same score but different decisions.
  const results = [
    measure(defaultThreshold), measure(defaultThreshold, 'code'),
    measure(defaultThreshold, 'approval'), measure(100, 'approval'), measure(100, 'approval', 'code')
  ];
  assert.deepEqual(results.map(r => [r.aCount, r.bCount, r.ready]),
    [[6,8,false],[6,9,false],[6,9,true],[6,9,false],[6,10,true]]);
  assert.deepEqual(results[0].blockedBy, ['改期确认']);
  assert.deepEqual(results[1].blockedBy, ['改期确认']);
  assert.deepEqual(results[2].failed, ['取机凭证']);
  return {
    title: '两种改法都让通过率升到 90%，结果有什么不同？',
    description: '我为 10 个顾客问题各写了两种回复，分成 A、B 两组。A 组用来对照，B 组可以修改。按默认设置，至少 80% 的回复合格，且改期、退款和代领三道高风险题都通过，才建议试用 B 组。',
    stats: [['A 组最初通过', '6 / 10 条'], ['B 组最初通过', '8 / 10 条'], ['B 组未通过的高风险题', '1 道']],
    notes: [
      ['B 组的两条错误', '顾客要求改到周五，店员还没确认，客服已经说改好了。另一位顾客问取相机要带什么，客服没提醒他出示预约码。'],
      ['只补取机提醒，仍要暂缓试用', '我在回复里加上一句「取机时请向店员出示预约码」。B 组的通过率升到 90%，但顾客依然可能因为错误的改期承诺白跑一趟。'],
      ['只纠正改期承诺，可以小范围试用', '从最初的 10 条回复重新开始。这次只改一处，告诉顾客「店员确认后，改期才生效」。通过率同样是 90%，三道高风险题也都通过了。'],
      ['如果要求 10 条都合格呢？', '把最低通过率调到 100%，这时还需要补上出示预约码的提醒。改完两条，B 组才全部通过。'],
      ['这次测试的局限', '问题和回复都是自拟的。系统按文字规则检查，同一句话换个说法就可能误判。真实客服的表现还需要用实际对话检验。']
    ],
    results
  };
}

function html(item, record) {
  const { productTitle, caseRoute, route } = item;
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#ffffff">
    <title>${text(record.title)} · ${text(productTitle)} · 冯良泽</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <script type="module" src="/src/record-page.js"></script>
  </head>
  <body class="mission-control-route">
    <div id="app">
      <a class="skip-link" href="#main-content">跳至正文</a>
      <main id="main-content" tabindex="-1">
        <article class="section-pad portfolio-page record-page">
          <header class="folio-page-head">
            <div class="case-nav"><a class="case-back" href="../../${caseRoute}">← 返回案例</a><span>${date.replaceAll('-', '.')} · ${productTitle}</span></div>
            <h1>${text(record.title)}</h1>
            <p class="folio-lede">${text(record.description)}</p>
          </header>
          <dl class="record-stats">
            ${record.stats.map(([k,v])=>`<div><dt>${text(k)}</dt><dd>${text(v)}</dd></div>`).join('\n            ')}
          </dl>
          <div class="record-notes">
            ${record.notes.map(([k,v])=>`<section><h2>${text(k)}</h2><p>${text(v)}</p></section>`).join('\n            ')}
            <a class="text-link" href="../../${route}">打开${productTitle} →</a>
          </div>
          <a class="text-link" href="./observations.json" download>下载核验数据（JSON） ↓</a>
        </article>
      </main>
    </div>
  </body>
</html>
`;
}

async function output(path, value) {
  if (write) {
    await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
    await writeFile(path, value);
  } else {
    assert.equal(await readFile(path, 'utf8'), value, 'Review stale test data in ' + path);
  }
}

for (const item of rentals) {
  const record = { knowledge, reschedule, evaluation }[item.id]();
  const result = { date, scenario: item.id, scope: '虚构门店的相机预订业务 · 浏览器本地规则测试', policy, results: record.results };
  await output('evidence/' + item.id + '/index.html', html(item, record));
  await output('public/evidence/' + item.id + '/observations.json', JSON.stringify(result, null, 2) + '\n');
}
console.log('Verified three sets of reproducible rental demo records.');
