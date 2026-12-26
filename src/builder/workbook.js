import { productNames } from '../data/product-names.js';
import { lessons, number } from './lessons.js';
import { questions } from './questions.js';

export const storageKey = 'portfolio.builder.v1';
export const noteLabels = ['我得到了什么结论？', '哪条记录能支持它？', '还想验证什么？'];
export const brief = ['梳理工具调用的往返顺序', '标注二十个检索问题', '复测失败的重复提交'];
export const noteLimit = 300;

export function score(day, record) {
  return questions[day].filter((q, i) => q[2] === record.answers[i]).length;
}

export function ready(day, record) {
  return score(day, record) === questions[day].length && record.checks.every(Boolean);
}

function safeText(value) {
  return typeof value === 'string' ? value.slice(0, noteLimit) : '';
}

// Explicitly rebuild the limited set of known fields. Recheck completion
// against the current answer key even when a prior session marked it done.
export function normalize(saved) {
  const records = lessons.map((lesson, day) => {
    const raw = saved?.records?.[day];
    const record = {
      answers: questions[day].map((q, i) => {
        const n = raw?.answers?.[i];
        return Number.isInteger(n) && n >= 0 && n < q[1].length ? n : null;
      }),
      checks: lesson.checks.map((_, i) => raw?.checks?.[i] === true),
      notes: noteLabels.map((_, i) => safeText(raw?.notes?.[i])),
    };
    record.done = raw?.done === true && ready(day, record);
    return record;
  });
  return { records, criteria: brief.map((_, i) => safeText(saved?.criteria?.[i])) };
}

export function workbook(getStorage = () => window.localStorage) {
  let storage;
  let saved;
  try {
    storage = getStorage();
    saved = storage.getItem(storageKey);
  } catch {
    storage = undefined;
  }
  let state;
  try {
    state = normalize(JSON.parse(saved || 'null'));
  } catch {
    state = normalize();
  }
  return {
    get state() { return state; },
    get persistent() { return Boolean(storage); },
    save() {
      try {
        storage?.setItem(storageKey, JSON.stringify(state));
      } catch {
        storage = undefined;
      }
    },
    reset() {
      state = normalize();
      try {
        storage?.removeItem(storageKey);
      } catch {
        storage = undefined;
      }
    },
  };
}

export function change(record, day, action, item, value) {
  if (action === 'answer') record.answers[item] = value;
  if (action === 'check') record.checks[item] = value;
  if (action === 'retry') {
    record.answers.fill(null);
    record.done = false;
  }
  if (action === 'complete' && ready(day, record)) record.done = true;
  if (!ready(day, record)) record.done = false;
}

export function noteText({ records, criteria }) {
  const lines = [productNames.builder + ' · 我的笔记', ''];
  records.forEach((record, day) => {
    lines.push(number(day) + ' ' + lessons[day].name + (record.done ? '（已确认完成）' : ''));
    if (day) lines.push('自测答对 ' + score(day, record) + ' / 3');
    else brief.forEach((row, i) => lines.push(row + '　' + (criteria[i] || '未填写')));
    record.notes.forEach((note, i) => lines.push(noteLabels[i] + '　' + (note || '未填写')));
    lines.push('');
  });
  return lines.join('\n');
}
