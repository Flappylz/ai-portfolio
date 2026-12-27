import { productNames } from '../data/product-names.js';
import { demoThumbnail } from '../cover.js';
import { icon } from '../icons.js';
import { esc } from '../template.js';
import { courseLink, lessons, number, readRoute } from './lessons.js';
import { practice } from './practice.js';
import { questions } from './questions.js';
import { change, noteLabels, noteLimit, noteText, ready, score, workbook } from './workbook.js';
import { experiment, experimentState, runAction, setOption, sliderChart } from './experiments.js';

const tabs = { lab: '实验', exercise: '动手练习', quiz: '随堂自测', notes: '我的笔记' };
const localOnly = '此浏览器无法保存，请在离开前导出笔记。';
const next = (day, tab, label) =>
  `<a class="button primary" href="${courseLink(day, tab)}">${label} ${icon('arrow', 17)}</a>`;
const book = workbook();
// The hash router replaces the view on each tab change. Switching to the quiz
// and back should keep the current experiment, without persisting it to disk.
const labs = lessons.map((_, day) => experimentState(day));
const attempts = lessons.map(() => null);
let catalogExpanded = false;

function progressBar(records) {
  const complete = records.slice(1).filter(row => row.done).length;
  return `<span>已完成 ${complete} / 10</span>
    <progress max="10" value="${complete}" aria-label="课程进度"></progress>`;
}

const evidenceLink = `<a class="text-link" href="./evidence/builder/">查看实验记录 ${icon('arrow',16)}</a>`;

function catalog(crumbs, records) {
  const notes = lessons.flatMap((lesson, day) => records[day].notes.some(text => text.trim())
    ? [`<a class="text-link" href="${courseLink(day, 'notes')}">${number(day)} ${lesson.name} ${icon('arrow',16)}</a>`] : []);
  return `<section class="portfolio-page section-pad builder" data-builder data-day="catalog">
    ${crumbs}
    <div class="demo-heading">${demoThumbnail('builder')}<div>
      <h1>${productNames.builder}</h1>
      <p>10 堂课，30 道自测题。从查资料到调用工具，亲手搭一个 AI 助手。</p>
      <p class="bl-source">实验数据为当时实测回放，模型版本以各卡标注为准。</p>
    </div></div>
    <div class="bl-main bl-catalog">
      <div class="bl-catalog-head">
        <nav class="tab-links" aria-label="课程导航">
          <h2><a href="#/course" aria-current="page">课程目录</a></h2>
          <a class="text-link" href="${courseLink(0)}">课前摸底 ${icon('arrow',16)}</a>
          ${evidenceLink}
        </nav>
        <div class="bl-progress">${progressBar(records)}</div>
        <button type="button" class="button bl-expand" aria-controls="bl-questions" aria-expanded="${catalogExpanded}">${catalogExpanded ? '收起目录' : '展开全部 10 课'}</button>
      </div>
      <nav id="bl-questions" class="bl-questions" aria-label="按问题进入实验">
        ${lessons.slice(1).map(({ title }, i) => `<a href="${courseLink(i + 1)}">
          <span>${number(i + 1)}</span><strong>${title}</strong>
          ${records[i + 1].done ? `<span class="bl-ok">${icon('check')}<span class="sr-only">已完成</span></span>` : icon('arrow')}
        </a>`).join('')}
      </nav>
      <section class="bl-samples">
        <h2>随堂自测</h2>
        <div>${[3, 10].map(day => `<a href="${courseLink(day, 'quiz')}">
          <span>第 ${number(day)} 课 · ${lessons[day].name}</span>
          <strong>${questions[day][0][0]}</strong>${icon('arrow',17)}
        </a>`).join('')}</div>
      </section>
      ${notes.length ? `<nav class="bl-saved" aria-label="我的笔记"><h2>我的笔记</h2>${notes.join('')}</nav>` : ''}
    </div>
  </section>`;
}

function courseMenu(day, records) {
  const label = (i, full = false) => `${number(i)}　${i && full ? lessons[i].title : lessons[i].name}${records[i].done ? ' · 已完成' : ''}`;
  return `<nav class="bl-menu" aria-label="课程目录">
    <div class="bl-progress"><strong>课程目录</strong>${progressBar(records)}</div>
    <label class="bl-mobile"><span class="sr-only">选择课程</span>
      <span class="bl-picker">
        <span aria-hidden="true">${label(day)}</span>
        <select data-lessons>
          ${lessons.map((_, i) => `<option value="${i}"${day === i ? ' selected' : ''}>${label(i, true)}</option>`).join('')}
        </select>
      </span>
    </label>
    <div class="bl-days">${lessons.map((item, i) => `<a href="${courseLink(i)}"${day === i ? ' aria-current="page"' : ''}>
      <span>${number(i)}</span><span class="bl-question">${i ? item.title : item.name}</span>${records[i].done ? `<span class="bl-ok">${icon('check')}<span class="sr-only">已完成</span></span>` : ''}
    </a>`).join('')}</div>
  </nav>`;
}

function confirmation(day, record) {
  const done = ready(day, record);
  const remaining = record.checks.filter(value => !value).length;
  const hint = day && score(day, record) < 3 ? '先答对 3 道题，再确认两项练习。' :
    remaining ? `按实际情况勾选，还有 ${remaining} 项待确认。` :
    record.done ? (day ? '本课已完成。' : '已完成独立摸底。') : '请确认是否完成本课。';
  return `<div class="bl-confirm">
    <h3>${day ? '核对动手练习' : '摸底记录'}</h3>
    ${lessons[day].checks.map((check, i) => `<label class="bl-tick"><input type="checkbox" data-check="${i}"${record.checks[i] ? ' checked' : ''}>${check}</label>`).join('')}
    <p class="bl-hint">${hint}${day ? '' : ' 摸底不计入 10 堂课的进度。'}</p>
    <div class="bl-actions">${record.done
      ? `<span class="bl-ok">${icon('check',18)} 已完成</span>` + (day < 10 ? next(day + 1, 'lab', '下一课') : next(day, 'notes', '整理笔记'))
      : `<button type="button" class="button primary" data-book="complete"${done ? '' : ' disabled'}>确认已完成</button>`}
      <a class="text-link" href="${courseLink(day, 'notes')}">记一笔</a>
    </div>
  </div>`;
}

function exercise(day, lesson, record) {
  const item = practice[day];
  const selected = attempts[day];
  const right = selected === item.answer;
  return `<div class="bl-box">
    <h3>${day === 10 ? '答辩练习' : '自己试一次'}</h3><p>${lesson.task}</p>
    <details><summary>做完后，核对思路</summary><p>${lesson.review}</p></details>
    <div class="bl-sub bl-quiz bl-practice">
      <div class="bl-heading"><h3>换个场景试试</h3><span>选答，不计分</span></div>
      <fieldset><legend>${item.prompt}</legend>
        ${item.choices.map((choice, i) => `<label class="bl-option">
          <input type="radio" name="practice-${day}" data-practice value="${i}"${selected === i ? ' checked' : ''}>${choice}
        </label>`).join('')}
        ${selected === null ? '' : `<p class="bl-feedback ${right ? 'bl-ok' : 'bl-bad'}">
          <strong>${right ? '答对了。' : '再想一想。'}</strong>${item.reason}</p>`}
      </fieldset>
    </div>
    ${day ? `<div class="bl-actions">${next(day,'quiz','开始自测')}
      <a class="text-link" href="${courseLink(day, 'lab')}">返回实验</a></div>` : confirmation(day, record)}
  </div>`;
}

function quiz(day, record) {
  return `<div class="bl-quiz">
    <div class="bl-heading"><h3>答对 ${score(day, record)} / 3 题</h3>
      <button type="button" class="text-link" data-book="retry">${icon('refresh', 16)}重新答题</button></div>
    ${questions[day].map(([prompt, options, correct, reason], i) => {
      const answer = record.answers[i];
      const right = answer === correct;
      return `<fieldset><legend>${i + 1}. ${prompt}</legend>
        ${options.map((item, j) => `<label class="bl-option">
          <input type="radio" name="builder-${day}-${i}" data-answer="${i}" value="${j}"${answer === j ? ' checked' : ''}>${item}
        </label>`).join('')}
        ${answer === null ? '' : `<p class="bl-feedback ${right ? 'bl-ok' : 'bl-bad'}">
          <strong>${right ? '答对了。' : '再想一想。'}</strong>${reason}</p>`}
      </fieldset>`;
    }).join('')}
    ${confirmation(day, record)}
  </div>`;
}

function notes(record) {
  return `<div class="bl-box">
    <h3>用三句话记下这一课</h3><p class="bl-hint">笔记和答题进度只保存在当前浏览器。请勿填写个人信息或密钥。</p>
    ${noteLabels.map((label, i) => `<label class="bl-field"><span>${label}</span>
      <textarea data-note="${i}" rows="2" maxlength="${noteLimit}" placeholder="最多 ${noteLimit} 字">${esc(record.notes[i])}</textarea></label>`).join('')}
    <div class="bl-actions"><button class="button" type="button" data-book="export">${icon('download',17)}导出全部笔记</button>
      <span class="bl-hint" data-save-status role="status"></span></div>
    <details><summary>清除学习记录</summary>
      <p>这会清除本浏览器中全部课程的作答、进度和笔记。建议先导出笔记。</p>
      <button type="button" class="button bl-bad" data-book="clear">确认清除全部记录</button>
    </details>
  </div>`;
}

function content(day, tab, progress) {
  const record = progress.records[day];
  if (tab === 'exercise') return exercise(day, lessons[day], record);
  if (tab === 'quiz') return quiz(day, record);
  if (tab === 'notes') return notes(record);
  return `<div class="bl-box bl-experiment">${experiment(day,labs[day],progress)}</div>
    <div class="bl-foot">
      <span>${day ? '本课有 3 道自测题和 2 项实操检查。' : '摸底单独记录，不计入课程进度。'}</span>
      <a href="${courseLink(day, 'exercise')}" class="text-link">动手练习 ${icon('arrow',17)}</a>
    </div>`;
}

export function builderView(crumbs = '', query = new URLSearchParams(), store = book) {
  if (!query.has('day') && !query.has('tab')) return catalog(crumbs, store.state.records);
  const { day, tab } = readRoute(query);
  const lesson = lessons[day];
  return `<section class="portfolio-page section-pad builder" data-builder data-day="${day}" data-tab="${tab}">
    ${crumbs}
    <div class="course-tools">
      <h1>${productNames.builder}</h1>
      <a class="text-link" href="#/course">课程目录 ${icon('arrow',16)}</a>
      ${evidenceLink}
    </div>
    <div class="bl-grid">
      <div data-menu>${courseMenu(day,store.state.records)}</div>
      <div class="bl-main">
        <div class="bl-eyebrow">${day ? '第 ' + number(day) + ' 课 · ' + lesson.name : '课前 · 独立摸底'}</div>
        <h2>${lesson.title}</h2><p class="bl-lead">${lesson.lead}</p>
        <nav class="tab-links" aria-label="本课内容">
          ${Object.entries(tabs).filter(([key]) => day || key !== 'quiz').map(([key,label]) =>
            `<a href="${courseLink(day, key)}"${key === tab ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
        </nav>
        <p data-save-warning class="bl-bad"${store.persistent ? ' hidden' : ''}>${localOnly}</p>
        <div data-content>${content(day,tab,store.state)}</div>
        <p class="sr-only" role="status" data-announce></p>
      </div>
    </div>
  </section>`;
}

function downloadNotes(document, progress) {
  const url = URL.createObjectURL(new Blob([noteText(progress)], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = productNames.builder + '-我的笔记.txt';
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bindBuilder(host, store = book) {
  const root = host.querySelector('[data-builder]');
  const expand = root.querySelector('.bl-expand');
  if (expand) {
    expand.addEventListener('click', () => {
      catalogExpanded = !catalogExpanded;
      expand.setAttribute('aria-expanded', String(catalogExpanded));
      expand.textContent = catalogExpanded ? '收起目录' : '展开全部 10 课';
    });
    return;
  }
  const { tab } = root.dataset;
  const day = Number(root.dataset.day);
  const panel = root.querySelector('[data-content]');
  const menu = root.querySelector('[data-menu]');
  const announce = message => { root.querySelector('[data-announce]').textContent = message; };
  const record = () => store.state.records[day];
  const sync = () => {
    store.save();
    root.querySelector('[data-save-warning]').hidden = store.persistent;
  };

  function refresh(selector, message, refreshMenu = false) {
    const open = Array.from(panel.querySelectorAll('details'), el => el.open);
    panel.innerHTML = content(day, tab, store.state);
    if (refreshMenu) menu.innerHTML = courseMenu(day,store.state.records);
    panel.querySelectorAll('details').forEach((el, i) => { el.open = Boolean(open[i]); });
    panel.querySelector(selector)?.focus({ preventScroll: true });
    announce(message || panel.querySelector('.bl-result')?.textContent || '内容已更新');
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { run, choice, setting, book: action } = button.dataset;
    if (run) {
      if (run === 'reset') labs[day] = experimentState(day);
      else runAction(labs[day],run);
      const target = run === 'repeat' ? 'edit' : run === 'edit' ? 'repeat' :
        run === 'ask' ? 'finish' : run === 'finish' ? 'reset' : run === 'cancel' ? 'ask' : run;
      refresh(`[data-run="${target}"]`, run === 'reset' ? '实验已重置' : '');
    } else if (choice !== undefined) {
      setOption(labs[day],setting,Number(choice));
      refresh(`[data-setting="${setting}"][data-choice="${choice}"]`);
    } else if (action === 'export') {
      downloadNotes(root.ownerDocument, store.state);
    } else if (action === 'clear') {
      store.reset();
      attempts.fill(null);
      lessons.forEach((_, i) => { labs[i] = experimentState(i); });
      refresh('details summary','已清除全部学习记录',true);
      panel.querySelector('details').open = false;
      panel.querySelector('[data-save-status]').textContent = '已清除全部学习记录';
    } else if (action === 'retry' || action === 'complete') {
      change(record(),day,action);
      sync();
      const retry = action === 'retry';
      refresh(retry ? '[data-answer="0"]' : '.bl-confirm a', retry ? '本课答案已重置' : '本课已完成',true);
    }
  });

  root.addEventListener('input', ({ target }) => {
    const { note, criterion, slider } = target.dataset;
    if (slider) {
      const n = Number(target.value);
      labs[day][slider] = n;
      const chart = panel.querySelector('[data-chart]');
      chart.innerHTML = sliderChart(slider,n);
      if (slider === 'count') panel.querySelector('[data-run="next"]').textContent = n === 15 ? '回到起点' : '下一次提交';
    } else if (note !== undefined || criterion !== undefined) {
      if (note !== undefined) record().notes[Number(note)] = target.value.slice(0, noteLimit);
      else store.state.criteria[Number(criterion)] = target.value.slice(0, noteLimit);
      sync();
      const status = panel.querySelector('[data-save-status]');
      if (status) status.textContent = store.persistent ? '已保存到此浏览器' : '仅本次可用';
    }
  });

  root.addEventListener('change', ({ target }) => {
    const { lessons: jump, answer, check, setting } = target.dataset;
    if (jump !== undefined) {
      root.ownerDocument.defaultView.location.hash = courseLink(Number(target.value));
    } else if (target.hasAttribute('data-practice')) {
      const value = Number(target.value);
      attempts[day] = value;
      const result = value === practice[day].answer ? '答对了。' : '再想一想。';
      refresh(`[data-practice][value="${value}"]`, result + practice[day].reason);
    } else if (setting) {
      setOption(labs[day],setting,target.type === 'checkbox' ? target.checked : Number(target.value));
      refresh(`[data-setting="${setting}"]`);
    } else if (answer !== undefined || check !== undefined) {
      const question = answer !== undefined;
      const index = Number(question ? answer : check);
      const value = question ? Number(target.value) : target.checked;
      change(record(),day,question ? 'answer' : 'check',index,value);
      sync();
      const message = question ? (questions[day][index][2] === value ? '答对了。' : '再想一想。') + questions[day][index][3]
        : ready(day,record()) ? '现在可以确认完成。' : '已更新实操记录。';
      refresh(question ? `[data-answer="${index}"][value="${value}"]` : `[data-check="${index}"]`,message,true);
    }
  });
}
