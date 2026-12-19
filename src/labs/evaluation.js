import { linkArchitecture } from '../site-frame.js';
import { icon } from '../icons.js';
import { esc } from '../template.js';
import { queryKnowledge } from './knowledge-model.js';
import { samples, defaultThreshold, evaluate } from './evaluation-model.js';

const count = samples.length;
const number = index => String(index + 1).padStart(2, '0');
const result = pass => pass ? '通过' : '未通过';
const rate = n => Math.round(100 * n / count) + '%';

function score(version) {
  return `<div class="ev-score">
    <span class="lab-muted">${version} 组通过率</span>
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
        <div class="lab-row"><h3>A 组回复</h3><span data-eval-a></span></div>
        <p data-eval-baseline></p>
        <div class="lab-label lab-warn" data-eval-reason></div>
      </div>
      <div class="ev-answer">
        <div class="lab-row lab-between">
          <label for="eval-reply">B 组回复（可修改）</label>
          <button type="button" class="lab-link" data-eval-restore hidden>撤销修改</button>
        </div>
        <div class="lab-editor">
          <textarea data-eval-reply id="eval-reply" rows="2" maxlength="240"
            aria-describedby="eval-question eval-checks eval-feedback" placeholder="写下你会如何回答，或点下方的「用知识库回答」"></textarea>
          <div class="lab-editor-actions">
            <button type="button" class="lab-link" data-eval-fill>${icon('book')} 用知识库回答</button>
            <button type="button" class="button primary" data-eval-run>检查回复 ${icon('arrow')}</button>
          </div>
        </div>
      </div>
      <div class="lab-feedback">
        <div class="lab-row"><h3>B 组检查结果</h3><span data-eval-b></span></div>
        <ul id="eval-checks" aria-label="这条回复的检查结果"></ul>
        <p role="status" id="eval-feedback" aria-atomic="true" data-eval-feedback></p>
      </div>
      <p class="lab-muted ev-boundary">${count} 个问题和两组回复都是虚构的。系统按文字规则检查，同一个意思换种说法就可能误判。</p>
    </section>
    <section class="lab-panel lab-stack ev-cases" aria-labelledby="eval-list">
      <div class="lab-row lab-between">
        <h2 class="lab-title" id="eval-list">${icon('list',24)} 两组对比</h2>
        <label class="ev-threshold">最低通过率 <select data-eval-threshold>
          ${[70, 80, 90, 100].map(n => `<option value="${n}">${n}%</option>`).join('')}
        </select></label>
      </div>
      <div class="ev-overview">
        ${score('A')}${score('B')}
      </div>
      <div class="ev-verdict">
        <h3 data-eval-verdict></h3>
        <p data-eval-explain></p>
      </div>
      <div class="lab-row lab-between">
        <h3 id="eval-samples">逐条查看</h3>
        <button type="button" class="lab-link" data-eval-reset>${icon('refresh',16)} 重置演示</button>
      </div>
      <table aria-labelledby="eval-samples">
        <thead><tr><th scope="col">顾客问题</th><th scope="col">A 组</th><th scope="col">B 组</th></tr></thead>
        <tbody>${samples.map(sampleRow).join('')}</tbody>
      </table>
      <p class="lab-muted">每条回复都要满足所有要求才算通过。B 组达到最低通过率，且 ${samples.filter(s => s.risk).length} 条高风险回复全部通过，才建议小范围试用。</p>
    </section>
  </div>`;
}

function showStatus(cell, pass, pending = false) {
  cell.textContent = pending ? '待检查' : result(pass);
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
    verdict.textContent = edits ? `B 组还有 ${edits} 条回复待检查` : ready ? '建议小范围试用 B 组回复' : '暂不建议试用 B 组回复';
    verdict.className = 'lab-status ' + (edits ? 'lab-warn' : ready ? 'lab-good' : 'lab-bad');
    const gate = `B 组有 ${bCount} 条回复通过检查，${meetsThreshold ? '达到' : '没达到'}了 ${threshold.value}% 的最低要求`;
    const unresolved = blockers.map(i => `「${samples[i].title}」`).join('、');
    get('[data-eval-explain]').textContent = edits
      ? `上方显示的是上一次的结果。检查完修改过的回复，才能看到新的通过率。`
      : blockers.length ? `${gate}。${unresolved}属于高风险问题，必须先改好${blockers.length > 1 ? '这些' : '这条'}回复。`
        : `${gate}。高风险问题的回复都已通过检查。`;

    table.forEach((tr, i) => {
      tr.querySelector('button').setAttribute('aria-pressed', String(i === selected));
      showStatus(tr.cells[1], rows[i].a.pass);
      showStatus(tr.cells[2], rows[i].b.pass, pending(i));
    });
    const { a, b } = rows[selected];
    restore.hidden = !pending(selected);
    showStatus(get('[data-eval-a]'), a.pass);
    showStatus(get('[data-eval-b]'), b.pass, pending(selected));
    get('[data-eval-reason]').textContent = a.checks.filter(c => !c.pass).map(c => c.hint).join('');
    get('#eval-checks').innerHTML = b.checks.map(check => {
      const state = pending(selected) ? 'lab-muted' : check.pass ? 'lab-good' : 'lab-bad';
      const note = pending(selected) || check.pass ? check.label : check.hint;
      const badge = pending(selected) ? '待检查' : check.pass ? '通过' : '待修改';
      return `<li><span class="${state}">${badge}</span><span>${esc(note)}</span></li>`;
    }).join('');
    const target = nextReview();
    next.hidden = target == null;
    next.innerHTML = target == null ? '' : `${pending(target) ? '检查' : '查看'}「${samples[target].title}」 ${icon('arrow',16)}`;
  }

  function select(index, focus = true) {
    selected = index;
    const sample = samples[index];
    linkArchitecture(host, 'evaluation', sample.id === 'approval' ? 'approval' : 'code');
    question.textContent = `${number(index)} · ${sample.title}`;
    get('#eval-question').textContent = sample.question;
    get('[data-eval-baseline]').textContent = sample.a;
    reply.value = drafts[index];
    reply.removeAttribute('aria-invalid');
    refresh();
    feedback.textContent = pending(index) ? '修改已保留，点「检查回复」后更新通过率。' : '';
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
    const note = pending(selected) ? '修改已保留，点「检查回复」后更新通过率。' : '已恢复上次检查时的回复。';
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
    const evidence = answer.citations.map(c => `「${c.title}」`).join('、');
    feedback.textContent = pending(selected)
      ? `${evidence ? `已参考门店手册中的${evidence}填写回复。` : '手册没写明，已填入建议向店员核实的回复。'}请点「检查回复」。`
      : '这条回复和知识库给出的答案一致。';
  };
  function run() {
    if (!reply.value.trim()) {
      reply.setAttribute('aria-invalid', 'true');
      feedback.textContent = '请先填写 B 组的回复。';
      reply.focus();
      return;
    }
    measured[selected] = drafts[selected] = reply.value;
    report = evaluate(measured, +threshold.value);
    refresh();
    const remaining = drafts.filter((_, i) => pending(i)).length;
    const nextStep = remaining ? `还有 ${remaining} 条回复修改后尚未检查。` : `${verdict.textContent}。`;
    const summary = report.rows[selected].b.pass ? '这条回复通过了检查。' : '这条回复还需要修改。';
    feedback.textContent = `${summary}B 组 ${count} 条回复中有 ${report.bCount} 条通过。${nextStep}`;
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
    feedback.textContent = `最低通过率已调至 ${threshold.value}%。${verdict.textContent}。`;
  };
  table.forEach((row, index) => { row.onclick = () => select(index); });
  function nextReview() {
    const others = drafts.map((_, i) => (i + 1 + selected) % count).slice(0, -1);
    return others.find(pending) ?? others.find(i => !report.rows[i].b.pass);
  }
  next.onclick = () => {
    const target = nextReview();
    if (target != null) select(target);
  };
  get('[data-eval-reset]').onclick = () => {
    reset();
    feedback.textContent = `已恢复最初的 ${count} 条回复和 ${defaultThreshold}% 的最低通过率。`;
    question.focus({ preventScroll: true });
    question.scrollIntoView?.({ block: 'nearest' });
  };
  reset(samples.findIndex(item => item.id === query.get('sample')));
  return () => root.remove();
}
