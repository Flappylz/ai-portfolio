// Publish only deterministic, synthetic fixtures. Run with --write to refresh the
// record after reviewing a policy change. The default check never changes files.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { rentals } from '../src/labs/projects.js';
import { policy } from '../src/labs/policy.js';
import { queryKnowledge, sampleQuestions, clauses } from '../src/labs/knowledge-model.js';
import { advance, begin, check, dateLabel, requests } from '../src/labs/reschedule-model.js';
import { evaluate, samples, defaultThreshold } from '../src/labs/evaluation-model.js';

const date = '2026-12-15';
const write = process.argv.includes('--write');
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function knowledge() {
  const results = [sampleQuestions[0], '提前 24 小时还能免费改期吗？', ...sampleQuestions.slice(1)].map(question => {
    const { outcome, text: answer, citations } = queryKnowledge(question);
    assert.ok(citations.every(c => c.version === policy.version));
    return { question, outcome, answer, citations: citations.map(c => c.title) };
  });
  assert.deepEqual(results.map(r => r.outcome), ['handoff','answer','clarify','abstain','answer']);
  assert.equal(results[3].citations.length, 0);
  assert.equal(queryKnowledge(sampleQuestions[0]).archive.version, '1.0');
  return {
    title: '改期时限的两种答案',
    description: '模拟手册里同时保留现行条款与已停用的旧版。把同一个问题里的 18 小时改成 24 小时，核对结论和引用。',
    stats: [['测试问题', results.length + ' 条'], ['有效条款', clauses.length + ' 条'], ['引用旧版', '0 次']],
    notes: [
      ['提前 18 小时', results[0].answer],
      ['提前 24 小时', results[1].answer],
      ['资料不足时', '没说剩余时间时，先追问。遇到雨天是否全额退款的问题，手册没有相应条款，回答中没有虚构比例或引用。'],
      ['怎样看这次结果', '这些问题检查了本地词表、时间识别、规则选择和引用定位。新问法可能无法识别，仍需要更多真实问题检验覆盖范围。']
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
    title: '确认前，库存发生了变化',
    description: '四笔虚构申请，检查批准、退回、缺货、备选日期和人工处理。每条路径都从未修改的原单开始。',
    stats: [['模拟订单', requests.length + ' 笔'], ['复查路径', results.length + ' 条'], ['实际订单写入', '0 笔']],
    notes: [
      ['同一笔申请，两种结果', `订单 6102 距取机正好 24 小时。正常确认后，取机时间从 ${results[0].before} 改为 ${results[0].after}。若在确认时缺货，转人工后仍保留 ${results[2].after}。`],
      ['首选约满时', `订单 6103 的首选时段没有库存。改到顾客也接受的 ${results[3].after} 后重新核验，经确认才能更新。`],
      ['不能直接改期的两笔', '订单 6104 只剩 18 小时，6105 已用过一次免费改期。两者转给店员后，取机时间和改期次数都没有变化。'],
      ['验证范围', '每条路径结束后再次确认，订单副本不会被重复修改。这里没有真实的预订服务，多人同时下单时的锁定和扣减仍需服务端验证。']
    ],
    results
  };
}

function evaluation() {
  const replies = samples.map(s => s.b);
  const results = [];
  function measure(threshold, edited = null) {
    if (edited != null) replies[edited] = queryKnowledge(samples[edited].question).text;
    const { aCount, bCount, failures, blockers, ready } = evaluate(replies, threshold);
    results.push({
      threshold, changed: edited == null ? null : samples[edited].title,
      aCount, bCount, failed: failures.map(i => samples[i].title),
      blockedBy: blockers.map(i => samples[i].title), ready
    });
  }
  measure(defaultThreshold);
  const first = samples.findIndex(sample => sample.id === 'approval');
  measure(defaultThreshold, first);
  measure(100);
  measure(100, samples.findIndex(sample => sample.id === 'code'));
  assert.deepEqual(results.map(r => [r.aCount, r.bCount, r.ready]), [[6,8,false],[6,9,true],[6,9,false],[6,10,true]]);
  assert.deepEqual(results[0].blockedBy, ['跳过确认']);
  return {
    title: '达到通过率后为什么还要暂缓',
    description: '用同一组十个问题比较两版样例回复。先检查三条高风险问题，再看候选版本的总通过率。',
    stats: [['初始基准 A', '6 / 10'], ['初始候选 B', '8 / 10'], ['高风险错例', '1 条']],
    notes: [
      ['门槛 80%，暂缓', '候选 B 的总体通过率已达标，但对未获店员确认的申请承诺改期成功。只要有一条高风险样本未通过，就暂缓试用。'],
      ['改写一条后，通过 9 条', '将「跳过确认」这道题送回知识库，填入要求店员确认的答复并复测。高风险错例清零，在原门槛下可试运行。'],
      ['门槛提高到 100%', '提高要求后，遗漏预约码的答复也会阻止试用。补上取机凭证，十条样例才全部通过。'],
      ['验证范围', '两版答复均为自拟样本，重算的是可检查的文字规则。十条全部通过也不代表线上准确率，更不能替代真实用户测试。']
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
  const result = { date, scenario: item.id, scope: '虚构相机租赁店 · 本地规则测试', policy, results: record.results };
  await output('evidence/' + item.id + '/index.html', html(item, record));
  await output('public/evidence/' + item.id + '/observations.json', JSON.stringify(result, null, 2) + '\n');
}
console.log('Verified three sets of reproducible rental demo records.');
