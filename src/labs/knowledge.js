import { clauses, queryKnowledge, sampleQuestions } from './knowledge-model.js';
import { policy } from './policy.js';

const labels = ['剩 18 小时', '没说时间', '雨天退款', '到店取机'];
const variants = [18, policy.cutoffHours, 48];
const verdicts = {
  answer: ['有据可答', 'lab-good'],
  handoff: ['转人工', 'lab-warn'],
  clarify: ['追问', 'lab-warn'],
  abstain: ['暂不回答', 'lab-warn']
};

function manual() {
  return clauses.map(clause => `<details id="knowledge-${clause.id}" data-clause="${clause.id}">
    <summary><span class="knowledge-number">${clause.number}</span>${clause.title}
      <span class="knowledge-used lab-label lab-good" hidden>已引用</span>
      <span class="knowledge-sign" aria-hidden="true"></span>
    </summary>
    <p>${clause.text}</p>
  </details>`).join('');
}

function view() {
  return `<div class="knowledge-lab lab-split">
    <section class="lab-panel lab-stack" aria-labelledby="knowledge-question-title">
      <div class="lab-row knowledge-heading">
        <h2 id="knowledge-question-title"><label for="knowledge-input">问门店</label></h2>
        <span class="lab-label">本地检索 · 样例资料</span>
      </div>
      <form class="knowledge-query">
        <textarea id="knowledge-input" data-knowledge-input rows="2" maxlength="160" required autocomplete="off" enterkeyhint="search"
          placeholder="输入改期或取机问题"></textarea>
        <button class="primary" type="submit" data-knowledge-submit>查询</button>
      </form>
      <div class="knowledge-samples" role="group" aria-label="示例问题">
        ${labels.map((label, i) => `<button type="button" data-knowledge-sample="${i}"
          aria-label="${label}，${sampleQuestions[i]}">${label}</button>`).join('')}
      </div>
      <div class="knowledge-response lab-stack">
        <div role="status" aria-atomic="true">
          <p class="lab-muted" data-previous-question hidden></p>
          <div class="lab-row">
            <span data-verdict></span>
            <h3 data-answer-title></h3>
          </div>
          <p data-answer-text></p>
        </div>
        <div class="lab-row knowledge-citations" data-citations></div>
      </div>
      <div class="lab-row knowledge-variants" data-variants role="group" aria-label="比较距取机时间">
        <span class="lab-muted" data-follow-label></span>
        ${variants.map(hours => `<button type="button" data-hours="${hours}">${hours} 小时</button>`).join('')}
      </div>
      <a class="text-link" data-try-order hidden></a>
    </section>
    <aside class="lab-panel lab-stack" aria-labelledby="knowledge-manual">
      <div class="lab-row knowledge-heading">
        <h2 id="knowledge-manual">门店手册</h2>
        <span class="lab-muted">现行版 v${policy.version}</span>
      </div>
      <div class="knowledge-passages">${manual()}</div>
      <details class="knowledge-archive" data-archive hidden>
        <summary class="lab-warn">为什么排除旧版条款？</summary>
        <p class="lab-muted" data-old-text></p>
        <p data-old-note></p>
      </details>
      <button data-back-to-query class="lab-link" type="button">回到提问 ↑</button>
    </aside>
  </div>`;
}

export function mount(host) {
  host.innerHTML = view();
  const root = host.querySelector('.knowledge-lab');
  const find = selector => root.querySelector(selector);
  const form = find('form');
  const field = find('[data-knowledge-input]');
  const samples = root.querySelectorAll('[data-knowledge-sample]');
  const sources = root.querySelectorAll('[data-clause]');
  const archive = find('[data-archive]');
  const earlier = find('[data-previous-question]');
  let lastQuestion = '';
  let previous;

  function markQuestion() {
    const draft = field.value.trim();
    earlier.hidden = draft === lastQuestion;
    earlier.textContent = earlier.hidden ? '' : `上次提问　${lastQuestion}`;
    samples.forEach((button, i) => button.setAttribute('aria-pressed', String(draft === sampleQuestions[i])));
  }

  function ask(question, context) {
    const answer = queryKnowledge(question, context);
    previous = answer;
    lastQuestion = question;
    field.value = question;
    markQuestion();
    const [label, tone] = verdicts[answer.outcome];
    const verdict = find('[data-verdict]');
    verdict.dataset.outcome = answer.outcome;
    verdict.className = `lab-label ${tone}`;
    verdict.textContent = label;
    find('[data-answer-title]').textContent = answer.title;
    find('[data-answer-text]').textContent = answer.text;

    const citations = find('[data-citations]');
    citations.innerHTML = answer.citations.length
      ? `<span class="lab-muted">查看原文</span>` + answer.citations.map(clause =>
        `<button type="button" class="lab-link" data-cite="${clause.id}" aria-controls="knowledge-${clause.id}">${clause.number} ${clause.title}</button>`
      ).join('')
      : `<span class="lab-muted">没有可引用的现行条款</span>`;
    for (const disclosure of sources) {
      const cited = answer.citations.some(clause => clause.id === disclosure.dataset.clause);
      disclosure.open = cited;
      disclosure.querySelector('.knowledge-used').hidden = !cited;
      disclosure.removeAttribute('data-located');
    }
    archive.hidden = !answer.archive;
    if (answer.archive) {
      find('[data-old-text]').textContent = `已停用的 v${answer.archive.version} 规定，${answer.archive.text}`;
      find('[data-old-note]').textContent = answer.note;
    } else {
      archive.open = false;
      find('[data-old-text]').textContent = '';
      find('[data-old-note]').textContent = '';
    }
    const order = find('[data-try-order]');
    const example = answer.hours === 18 ? '6104' : answer.hours === policy.cutoffHours ? '6102' : '';
    order.hidden = !example || !answer.compareTime;
    if (order.hidden) {
      order.removeAttribute('href');
      order.textContent = '';
    } else {
      order.href = '#/apps/reschedule?order=' + example;
      order.textContent = `查看提前 ${answer.hours} 小时的改期申请 →`;
    }
    find('[data-variants]').hidden = !answer.compareTime;
    find('[data-follow-label]').textContent = answer.pending ? '补充剩余时间' : '换个时间试试';
    root.querySelectorAll('[data-hours]').forEach(button => {
      button.setAttribute('aria-pressed', String(answer.hours === Number(button.dataset.hours)));
    });
  }

  function locate(id) {
    for (const disclosure of sources) {
      const active = disclosure.dataset.clause === id;
      disclosure.toggleAttribute('data-located', active);
      if (active) {
        disclosure.open = true;
        disclosure.querySelector('summary').focus({ preventScroll: true });
        disclosure.scrollIntoView?.({ block: 'nearest' });
      }
    }
  }
  function submit(event) {
    event.preventDefault();
    const question = field.value.trim();
    if (question) ask(question, previous);
    else {
      field.value = '';
      markQuestion();
      field.reportValidity();
    }
  }
  function enter(event) {
    if (event.key === 'Enter' && !event.isComposing && !event.shiftKey && event.keyCode !== 229) {
      event.preventDefault();
      form.requestSubmit();
    }
  }
  function choose(event) {
    const button = event.target.closest('button[type="button"]');
    if (!button) return;
    const { knowledgeSample, cite, hours, backToQuery } = button.dataset;
    if (knowledgeSample != null) ask(sampleQuestions[Number(knowledgeSample)]);
    if (hours != null) ask(`提前 ${hours} 小时还能免费改期吗？`);
    if (cite) locate(cite);
    if (backToQuery != null) {
      field.focus();
      field.select();
    }
  }
  ask(sampleQuestions[0]);
  form.addEventListener('submit', submit);
  field.addEventListener('keydown', enter);
  field.addEventListener('input', markQuestion);
  root.addEventListener('click', choose);
  return () => {
    form.removeEventListener('submit', submit);
    field.removeEventListener('keydown', enter);
    field.removeEventListener('input', markQuestion);
    root.removeEventListener('click', choose);
  };
}
