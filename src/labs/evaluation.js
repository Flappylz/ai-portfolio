import { icon } from '../icons.js';
import { queryKnowledge } from './knowledge-model.js';
import { samples, defaultThreshold, evaluate } from './evaluation-model.js';

const count = samples.length;
const number = index => String(index + 1).padStart(2, '0');
const result = pass => pass ? '通过' : '未通过';
const rate = n => Math.round(100 * n / count) + '%';

function score(version, label) {
  return `<div class="ev-score">
    <span class="lab-muted">${label} ${version}</span>
    <div><strong data-rate="${version}"></strong><span class="lab-label" data-count="${version}"></span></div>
    <div class="ev-meter" aria-hidden="true" data-meter="${version}"></div>
  </div>`;
}

function sampleRow({ title, risk }, index) {
  return `<tr data-eval-index="${index}">
    <th scope="row"><button type="button" data-eval-open="${index}" aria-controls="eval-review">
      <span class="ev-id">${number(index)}</span>${title}${risk ? '<span class="lab-warn">高风险</span>' : ''}
    </button></th><td></td><td></td>
  </tr>`;
}

function board() {
  return `<div class="evaluation-lab lab-split">
    <section class="lab-panel lab-stack ev-review" id="eval-review" aria-labelledby="eval-title">
      <div class="ev-head lab-row lab-between">
        <h2 id="eval-title" tabindex="-1"></h2>
        <button type="button" class="lab-link" data-eval-next></button>
      </div>
      <p class="ev-question" id="eval-question"></p>
      <div class="ev-baseline">
        <div class="lab-row"><h3>基准 A</h3><span data-eval-a></span></div>
        <p data-eval-baseline></p>
        <div class="lab-label lab-warn" data-eval-reason></div>
      </div>
      <div class="ev-answer">
        <div class="lab-row lab-between">
          <label for="eval-reply">候选 B</label>
          <button type="button" class="lab-link" data-eval-restore hidden>撤回本条修改</button>
        </div>
        <div class="lab-editor">
          <textarea data-eval-reply id="eval-reply" rows="2" maxlength="240"
            aria-describedby="eval-question eval-checks eval-feedback" placeholder="改写候选回复，或填入知识库答复"></textarea>
          <div class="lab-editor-actions">
            <button type="button" class="lab-link" data-eval-fill>${icon('book')} 用知识库回答</button>
            <button type="button" class="button primary" data-eval-run>仅重评本条 ${icon('arrow')}</button>
          </div>
        </div>
      </div>
      <div class="lab-feedback">
        <div class="lab-row"><h3>本条判定</h3><span data-eval-b></span></div>
        <ul id="eval-checks" aria-label="候选回复检查项"></ul>
        <p role="status" id="eval-feedback" aria-atomic="true" data-eval-feedback></p>
      </div>
      <p class="lab-muted ev-boundary">${count} 条自拟样本，按文字规则逐项检查。结果可能漏判或误判，仅供体验。</p>
    </section>
    <section class="lab-panel lab-stack ev-cases" aria-labelledby="eval-list">
      <div class="lab-row lab-between">
        <h2 class="lab-title" id="eval-list">${icon('list',24)} 评测结果</h2>
        <label class="ev-threshold">通过门槛 <select data-eval-threshold>
          ${[70, 80, 90, 100].map(n => `<option value="${n}">${n}%</option>`).join('')}
        </select></label>
      </div>
      <div class="ev-overview">
        ${score('A', '基准')}${score('B', '候选')}
      </div>
      <div class="ev-verdict">
        <h3 data-eval-verdict></h3>
        <p data-eval-explain></p>
      </div>
      <div class="lab-row lab-between">
        <h3 id="eval-samples">逐条对照</h3>
        <button type="button" class="lab-link" data-eval-reset>${icon('refresh',16)} 重置演示</button>
      </div>
      <table aria-labelledby="eval-samples">
        <thead><tr><th scope="col">用户问题</th><th scope="col">基准 A</th><th scope="col">候选 B</th></tr></thead>
        <tbody>${samples.map(sampleRow).join('')}</tbody>
      </table>
      <p class="lab-muted">每条回复须通过全部检查项。${samples.filter(s => s.risk).length} 条高风险样本须全部通过，候选版本才能试用。</p>
    </section>
  </div>`;
}

function showStatus(cell, pass, pending = false) {
  cell.textContent = pending ? '待评测' : result(pass);
  cell.className = pending ? 'lab-warn' : pass ? 'lab-good' : 'lab-bad';
}

export function mount(host, query = new URLSearchParams()) {
  host.innerHTML = board();
  const root = host.firstElementChild;
  const get = selector => root.querySelector(selector);
  const threshold = get('[data-eval-threshold]');
  const question = get('#eval-title');
  const reply = get('[data-eval-reply]');
  const feedback = get('[data-eval-feedback]');
  const next = get('[data-eval-next]');
  const restore = get('[data-eval-restore]');
  const verdict = get('[data-eval-verdict]');
  const table = [...root.querySelectorAll('[data-eval-index]')];
  let selected, measured, drafts, report;

  const pending = i => drafts[i] !== measured[i];

  // Never show a draft as a passing reply. Each edit belongs to one sample until retested.
  function refresh() {
    const { rows, aCount, bCount, blockers, ready, meetsThreshold } = report;
    const edits = drafts.filter((_, i) => pending(i)).length;
    for (const [version, passed] of [['A', aCount], ['B', bCount]]) {
      get(`[data-rate="${version}"]`).textContent = rate(passed);
      get(`[data-count="${version}"]`).textContent = `${passed} / ${count}`;
      get(`[data-meter="${version}"]`).innerHTML = '<i></i>'.repeat(passed) + '<i class="ev-miss"></i>'.repeat(count - passed);
    }
    verdict.textContent = edits ? '待复测' : ready ? '可试运行' : '暂缓上线';
    verdict.className = 'lab-status ' + (edits ? 'lab-warn' : ready ? 'lab-good' : 'lab-bad');
    const gate = meetsThreshold ? '通过率达标' : `通过率低于 ${threshold.value}%`;
    get('[data-eval-explain]').textContent = edits
      ? `${edits} 条已修改，分数仍为上次评测结果。`
      : blockers.length ? `${gate}，${blockers.length} 条高风险样本未通过。` : `${gate}，高风险样本全部通过。`;

    table.forEach((tr, i) => {
      tr.querySelector('button').setAttribute('aria-pressed', String(i === selected));
      showStatus(tr.cells[1], rows[i].a.pass);
      showStatus(tr.cells[2], rows[i].b.pass, pending(i));
    });
    const { a, b } = rows[selected];
    restore.hidden = !pending(selected);
    showStatus(get('[data-eval-a]'), a.pass);
    showStatus(get('[data-eval-b]'), b.pass, pending(selected));
    get('[data-eval-reason]').textContent = a.pass ? '' : '未满足 · ' + a.checks.filter(c => !c.pass).map(c => c.label).join('、');
    get('#eval-checks').innerHTML = b.checks.map(check => {
      const state = pending(selected) ? 'lab-muted' : check.pass ? 'lab-good' : 'lab-bad';
      return `<li><span class="${state}">${pending(selected) ? '待评测' : result(check.pass)}</span>${check.label}</li>`;
    }).join('');
    next.hidden = !rows.some((row, i) => i !== selected && (pending(i) || !row.b.pass));
    const nextLabel = drafts.some((_, i) => i !== selected && pending(i)) ? '下一条待评测' : '下一条错例';
    next.innerHTML = `${nextLabel} ${icon('arrow',16)}`;
  }

  function select(index, focus = true) {
    selected = index;
    const sample = samples[index];
    question.textContent = `${number(index)} · ${sample.title}`;
    get('#eval-question').textContent = sample.question;
    get('[data-eval-baseline]').textContent = sample.a;
    reply.value = drafts[index];
    reply.removeAttribute('aria-invalid');
    refresh();
    feedback.textContent = pending(index) ? '已保留本条草稿。重评后才计入总分。' : '';
    if (focus) {
      question.focus({ preventScroll: true });
      question.scrollIntoView?.({ block: 'nearest' });
    }
  }

  function reset(startIndex = -1) {
    threshold.value = String(defaultThreshold);
    measured = samples.map(sample => sample.b);
    drafts = [...measured];
    report = evaluate(measured, defaultThreshold);
    select(startIndex >= 0 ? startIndex : report.blockers[0] ?? report.failures[0] ?? 0, false);
  }

  function edit() {
    const wasEdited = pending(selected);
    drafts[selected] = reply.value;
    reply.removeAttribute('aria-invalid');
    if (pending(selected) !== wasEdited) refresh();
    const note = pending(selected) ? '已暂存本条草稿，重评后更新得分。' : '已恢复上次评测的回复。';
    if (feedback.textContent !== note) feedback.textContent = note;
  }

  reply.oninput = edit;
  restore.onclick = () => {
    reply.value = measured[selected];
    edit();
    reply.focus();
  };
  get('[data-eval-fill]').onclick = () => {
    const answer = queryKnowledge(samples[selected].question);
    reply.value = answer.text;
    edit();
    reply.focus();
    const evidence = answer.citations.map(c => c.title).join('、') || '手册没有直接依据，保留不确定性';
    feedback.textContent = pending(selected)
      ? `已填入知识库答复（${evidence}）。请重评本条。`
      : '当前回复与知识库答复一致。';
  };
  function run() {
    if (!reply.value.trim()) {
      reply.setAttribute('aria-invalid', 'true');
      feedback.textContent = '请先填写候选回复。';
      reply.focus();
      return;
    }
    measured[selected] = drafts[selected] = reply.value;
    report = evaluate(measured, +threshold.value);
    refresh();
    const remaining = drafts.filter((_, i) => pending(i)).length;
    const nextStep = remaining ? `还有 ${remaining} 条草稿待评测。` : `${verdict.textContent}。`;
    feedback.textContent = `本条${result(report.rows[selected].b.pass)}。候选 B 通过率 ${rate(report.bCount)}。${nextStep}`;
  }
  get('[data-eval-run]').onclick = run;
  reply.onkeydown = event => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      run();
    }
  };
  threshold.onchange = () => {
    report = evaluate(measured, +threshold.value);
    refresh();
    feedback.textContent = `门槛已调至 ${threshold.value}%，${verdict.textContent}。`;
  };
  table.forEach((row, index) => { row.onclick = () => select(index); });
  next.onclick = () => {
    const others = drafts.map((_, i) => (i + 1 + selected) % count).slice(0, -1);
    const target = others.find(pending) ?? others.find(i => !report.rows[i].b.pass);
    if (target != null) select(target);
  };
  get('[data-eval-reset]').onclick = () => {
    reset();
    feedback.textContent = '已恢复初始回复和通过门槛。';
    question.focus({ preventScroll: true });
    question.scrollIntoView?.({ block: 'nearest' });
  };
  reset(samples.findIndex(item => item.id === query.get('sample')));
  return () => root.remove();
}
