import { linkArchitecture } from '../site-frame.js';
import { icon } from '../icons.js';
import { clauses, queryKnowledge, sampleQuestions, timingQuestion } from './knowledge-model.js';
import { policy } from './policy.js';

const labels = ['临时改期', '改期咨询', '雨天退款', '到店取机'];
const variants = [18, policy.cutoffHours, 48];
const verdicts = {
  answer: ['手册有明确规定', 'lab-good'],
  handoff: ['请联系店员', 'lab-warn'],
  clarify: ['还需要一点信息', 'lab-warn'],
  abstain: ['手册里没找到答案', 'lab-muted']
};

function manual() {
  // Only the fixed handbook is marked up. Customer input always uses textContent.
  const keyText = {
    window: `至少提前 ${policy.cutoffHours} 小时`, check: '店员确认后', review: '请联系店员核实',
    hours: `${policy.opensAt} 开门，${policy.closesAt} 打烊`, pickup: '预约码'
  };
  return clauses.map(clause => `<details class="lab-details" id="knowledge-${clause.id}" data-clause="${clause.id}">
    <summary><span class="knowledge-number">${clause.number}</span>${clause.title}
      <span class="knowledge-used" hidden>已引用</span>
    </summary>
    <p>${clause.text.replace(keyText[clause.id], '<strong>$&</strong>')}</p>
  </details>`).join('');
}

function view() {
  return `<div class="knowledge-lab lab-split">
    <section class="lab-panel lab-stack" aria-labelledby="knowledge-question-title">
      <h2 id="knowledge-question-title"><label for="knowledge-input">向客服提问</label></h2>
      <div class="lab-presets knowledge-samples" role="group" aria-label="示例问题">
        ${labels.map((label, i) => `<button type="button" data-knowledge-sample="${i}"
          aria-label="${label}，${sampleQuestions[i]}">${label}</button>`).join('')}
      </div>
      <form class="lab-editor knowledge-query">
        <textarea id="knowledge-input" data-knowledge-input rows="2" maxlength="160" required autocomplete="off" enterkeyhint="search"
          placeholder="例如，改期要提前多久？"></textarea>
        <div class="lab-editor-actions">
          <button type="button" class="lab-link" data-restore-question hidden>恢复上次提问</button>
          <button class="button primary" type="submit" data-knowledge-submit>提问 ${icon('arrow')}</button>
        </div>
      </form>
      <div class="knowledge-response lab-feedback">
        <div role="status" aria-atomic="true">
          <p data-previous-question hidden></p>
          <div data-current-answer>
            <span data-verdict></span>
            <h3 data-answer-title></h3>
            <p data-answer-text></p>
          </div>
        </div>
        <div class="lab-row knowledge-citations" data-citations role="group" aria-label="查看答复引用的手册条款"></div>
      </div>
      <div class="knowledge-actions">
        <div class="knowledge-variants" data-variants role="group" aria-labelledby="knowledge-follow">
          <span class="lab-label" data-follow-label id="knowledge-follow"></span>
          ${variants.map(hours => `<button type="button" data-hours="${hours}">${hours} 小时</button>`).join('')}
        </div>
        <a class="text-link" data-try-order hidden></a>
      </div>
    </section>
    <section class="lab-panel lab-stack" aria-labelledby="knowledge-manual">
      <h2 class="lab-title" id="knowledge-manual">
        ${icon('book', 24)} 门店手册 <span class="lab-muted">v${policy.version}</span>
      </h2>
      <div class="knowledge-passages">
        ${manual()}
        <details class="lab-details knowledge-archive" data-archive hidden>
          <summary>
            ${icon('refresh', 21)}<span data-archive-title></span>
          </summary>
          <p data-old-text></p>
          <p data-old-note></p>
        </details>
      </div>
      <button data-back-to-query class="lab-link" type="button">回到提问 ${icon('up')}</button>
    </section>
  </div>`;
}

export function mount(host, query) {
  host.innerHTML = view();
  const root = host.querySelector('.knowledge-lab');
  const find = selector => root.querySelector(selector);
  const form = find('form');
  const field = find('[data-knowledge-input]');
  const samples = root.querySelectorAll('[data-knowledge-sample]');
  const sources = root.querySelectorAll('[data-clause]');
  const archive = find('[data-archive]');
  const earlier = find('[data-previous-question]');
  const order = find('[data-try-order]');
  const times = find('[data-variants]');
  const timeButtons = root.querySelectorAll('[data-hours]');
  const citations = find('[data-citations]');
  const restore = find('[data-restore-question]');
  let lastQuestion = '';
  let previous, lastContext;

  function markQuestion() {
    const draft = field.value.trim();
    const current = draft === lastQuestion;
    earlier.hidden = current;
    const tip = previous.pending
      ? '可直接输入剩余时间，再点「提问」。'
      : draft ? '点「提问」查看新的答复。' : '请输入问题，也可以选一个上面的例子。';
    if (!current && earlier.textContent !== tip) earlier.textContent = tip;
    restore.hidden = current;
    find('[data-current-answer]').hidden = !current;
    citations.hidden = !current || !previous.citations.length;
    archive.hidden = !current || !previous.archive;
    samples.forEach((button, i) => button.setAttribute('aria-pressed', String(current && draft === sampleQuestions[i])));
    for (const disclosure of sources) {
      const cited = current && previous.citations.some(clause => clause.id === disclosure.dataset.clause);
      disclosure.querySelector('.knowledge-used').hidden = !cited;
      if (!current) disclosure.removeAttribute('data-located');
    }

    // Only the submitted answer owns the shortcuts. Restoring its question
    // reactivates them without losing the context of a time clarification.
    const compare = current && previous.compareTime;
    times.hidden = !compare;
    timeButtons.forEach(button => {
      button.disabled = !compare;
      button.setAttribute('aria-pressed', String(!!compare && previous.hours === Number(button.dataset.hours)));
    });
    const example = previous.hours === 18 ? '6104' : previous.hours === policy.cutoffHours ? '6102' : '';
    order.hidden = !compare || !example;
    if (order.hidden) {
      order.removeAttribute('href');
      order.textContent = '';
    } else {
      order.href = '#/apps/reschedule?order=' + example;
      order.innerHTML = `用模拟订单试试改期 ${icon('arrow')}`;
    }
  }

  function ask(question, context) {
    const answer = queryKnowledge(question, context);
    const flow = [18, policy.cutoffHours].includes(answer.hours) ? 'hours-' + answer.hours : '';
    linkArchitecture(host, 'knowledge', flow);
    previous = answer;
    lastContext = context;
    lastQuestion = question;
    field.value = question;
    const [label, tone] = verdicts[answer.outcome];
    const verdict = find('[data-verdict]');
    verdict.dataset.outcome = answer.outcome;
    verdict.className = `lab-status ${tone}`;
    verdict.textContent = label;
    find('[data-answer-title]').textContent = answer.title;
    find('[data-answer-text]').textContent = answer.text;
    citations.innerHTML = answer.citations.map(clause =>
      `<button type="button" class="lab-link" data-cite="${clause.id}" aria-controls="knowledge-${clause.id}">`
      + `第 ${Number(clause.number)} 条 · ${clause.title}</button>`
    ).join('');
    for (const disclosure of sources) {
      disclosure.open = answer.citations.some(clause => clause.id === disclosure.dataset.clause);
      disclosure.removeAttribute('data-located');
    }
    if (answer.archive) {
      find('[data-archive-title]').textContent = `旧版改期规定 v${answer.archive.version}（已停用）`;
      find('[data-old-text]').textContent = answer.archive.text;
      find('[data-old-note]').textContent = answer.note;
    } else {
      archive.open = false;
      find('[data-old-text]').textContent = '';
      find('[data-old-note]').textContent = '';
    }
    find('[data-follow-label]').textContent = answer.pending ? '也可以直接选择剩余时间' : '离原定取机还有多久？';
    markQuestion();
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
    if (question) ask(question, question === lastQuestion ? lastContext : previous);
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
    if (!button || button.disabled) return;
    const { knowledgeSample, cite, hours, backToQuery, restoreQuestion } = button.dataset;
    if (knowledgeSample != null) ask(sampleQuestions[Number(knowledgeSample)]);
    if (hours != null) ask(timingQuestion(hours));
    if (cite) locate(cite);
    if (restoreQuestion != null) {
      field.value = lastQuestion;
      markQuestion();
    }
    if (backToQuery != null || restoreQuestion != null) {
      field.focus();
      field.select();
    }
  }
  const hours = variants.find(value => String(value) === query?.get('hours'));
  ask(hours == null ? sampleQuestions[0] : timingQuestion(hours));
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
