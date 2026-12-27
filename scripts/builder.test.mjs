import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { builderView, bindBuilder } from '../src/builder/view.js';
import { productNames } from '../src/data/product-names.js';
import { lessons, readRoute, courseLink } from '../src/builder/lessons.js';
import { practice } from '../src/builder/practice.js';
import { questions } from '../src/builder/questions.js';
import { auditGroups, documents, prompts, requests, sdk, searches } from '../src/builder/data.js';
import { cache, createBoard, applySave, estimate, lookup, permission, replay, save } from '../src/builder/lab.js';
import { experiment, experimentState, runAction, setOption } from '../src/builder/experiments.js';
import { normalize, workbook, ready, score, change, storageKey, noteText } from '../src/builder/workbook.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) || null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

test('the course index links ten questions straight to labs, plus the ungraded exercise and two real quizzes', () => {
  const index = builderView();
  assert.match(index, /data-builder data-day="catalog"/);
  assert.ok(index.includes(`<h1>${productNames.builder}</h1>`));
  assert.match(index, /实验数据为当时实测回放，模型版本以各卡标注为准/);
  assert.match(index, /class="bl-main bl-catalog"[\s\S]*?<h2><a href="#\/course" aria-current="page">课程目录/);
  assert.ok(index.includes(`href="${courseLink(0)}">课前摸底`));
  const list = index.match(/<nav id="bl-questions"[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = [...list.matchAll(/<a href="([^"]+)">[\s\S]*?<strong>(.*?)<\/strong>/g)];
  assert.deepEqual(links.map(([, href, title]) => [href, title]),
    lessons.slice(1).map((lesson, i) => [courseLink(i + 1), lesson.title]));
  assert.doesNotMatch(index, /<select|data-answer|bl-feedback/);
  for (const day of [3, 10]) {
    assert.ok(index.includes(`href="${courseLink(day, 'quiz')}"`));
    assert.ok(index.includes(questions[day][0][0]));
    assert.ok(!index.includes(questions[day][0][3]));
  }
  assert.match(builderView('', new URLSearchParams('tab=quiz')), /data-day="1" data-tab="quiz"/);
});

test('one toggle expands all ten lessons and the index remembers the choice on return', () => {
  let click;
  const button = {
    addEventListener(type, listener) { assert.equal(type, 'click'); click = listener; },
    setAttribute(key, value) { this[key] = value; },
  };
  const root = { querySelector: selector => selector === '.bl-expand' ? button : null };
  const collapsed = /aria-controls="bl-questions" aria-expanded="false">展开全部 10 课/;
  assert.match(builderView(), collapsed);
  bindBuilder({ querySelector: () => root });
  click();
  assert.equal(button['aria-expanded'], 'true');
  assert.equal(button.textContent, '收起目录');
  assert.match(builderView(), /aria-controls="bl-questions" aria-expanded="true">收起目录/);
  click();
  assert.equal(button['aria-expanded'], 'false');
  assert.equal(button.textContent, '展开全部 10 课');
  assert.match(builderView(), collapsed);
});

test('the index shows completion and saved note links without exposing note text or counting the warm-up', () => {
  const book = workbook(memoryStorage);
  const render = () => builderView('', new URLSearchParams(), book);
  assert.doesNotMatch(render(), /bl-saved/);
  for (const day of [0, 9]) {
    const record = book.state.records[day];
    questions[day].forEach((q, i) => change(record, day, 'answer', i, q[2]));
    record.checks.fill(true);
    change(record, day, 'complete');
  }
  book.state.records[9].notes[1] = '笔记仅在课内显示';
  book.state.records[2].notes[0] = '   ';
  const index = render();
  assert.match(index, /已完成 1 \/ 10/);
  assert.match(index, /<progress max="10" value="1"/);
  assert.ok(index.includes(`href="${courseLink(9, 'notes')}"`));
  assert.doesNotMatch(index, /笔记仅在课内显示|day=02&tab=notes/);
  assert.equal((index.match(/class="bl-ok"/g) || []).length, 1);
  book.reset();
  assert.doesNotMatch(render(), /bl-saved|class="bl-ok"/);
});

test('lesson pages keep the native picker, current tab, course return and same-window evidence link', () => {
  for (const day of lessons.keys()) {
    const html = builderView('', new URLSearchParams({ day, tab: 'notes' }));
    assert.match(html, /<a class="text-link" href="#\/course">课程目录 <svg class="icon icon-arrow"/);
    assert.match(html, /<label class="bl-mobile">[\s\S]*?选择课程[\s\S]*?class="bl-picker"[\s\S]*?<select data-lessons>/);
    assert.ok(html.includes(`<option value="${day}" selected>`));
    assert.equal(html.match(/<option /g).length, 11);
    assert.ok(html.includes(`href="${courseLink(day, 'notes')}" aria-current="page"`));
    assert.doesNotMatch(html, /id="bl-questions"/);
  }
  for (const html of [builderView(), builderView('', new URLSearchParams('day=01'))]) {
    assert.match(html, /href="\.\/evidence\/builder\/">查看实验记录 <svg class="icon icon-arrow"/);
    assert.doesNotMatch(html, /icon-open|target=/);
  }
});

test('进入任一实验后，侧边目录和移动端选项仍能按完整问题找课', async () => {
  const css = await readFile(new URL('../src/builder/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.bl-days a > span:first-child\s*\{[^}]*flex: none;[^}]*white-space: nowrap/);
  assert.match(css, /\.bl-days \.bl-question\s*\{[^}]*min-width: 0/);
  const html = builderView('', new URLSearchParams('day=01'));
  const desktop = html.split('class="bl-days"')[1].split('</nav>')[0];
  const mobile = html.split('<select data-lessons>')[1].split('</select>')[0];
  for (const { title } of lessons.slice(1)) {
    assert.ok(desktop.includes(title), title);
    assert.ok(mobile.includes(title), title);
  }
});

test('replay labels use the archived run dates and distinguish simulations and undated observations', () => {
  const panels = lessons.map((_, day) => experiment(day, experimentState(day), normalize()));
  const measured = panels.flatMap(html => [...html.matchAll(/<h3>[^<]+<\/h3><span>([^<]*实测回放[^<]*)<\/span>/g)]);
  assert.equal(measured.length, 5);
  for (const [, label] of measured) assert.match(label, /2026-12-15 实测回放/);
  assert.match(panels[1], /GPT-5\.4 nano · 2026-12-15 实测回放/);
  assert.match(panels[2], /GPT-5\.4 nano · 2026-12-15 实测回放 · 内容节选/);
  for (const [model, name] of ['GPT-5.4 nano', 'GPT-5.4 mini', 'GPT-5.4'].entries()) {
    for (const mode of [0, 1]) {
      const html = experiment(4, { ...experimentState(4), model, mode });
      assert.ok(html.includes(name + ' · 2026-12-15 实测回放 · 三档共 180 次'));
    }
  }
  assert.match(panels[8], /Agents SDK · GPT-5\.4 nano · 2026-12-15 实测回放/);
  assert.match(panels[9], /历史回放 · 2026-12-15 本地复核/);
  assert.match(panels[10], /按 2026-12-15 实测用量估算/);
  for (const day of [3, 6, 7]) assert.match(panels[day], /历史回放（未记录采集日期）/);
  for (const day of [0, 3, 5, 6, 7, 9]) assert.doesNotMatch(panels[day], /实测回放/);
  assert.doesNotMatch(panels.join(''), /2026-03-|GPT-6/);
});

test('11 lesson pages and all 43 public routes resolve to a working view', () => {
  assert.equal(lessons.length, 11);
  assert.equal(questions.flat().length, 30);
  const routes = new Set();
  for (const [day, lesson] of lessons.entries()) {
    for (const tab of ['lab', 'exercise', 'quiz', 'notes']) {
      if (!day && tab === 'quiz') continue;
      const link = courseLink(day, tab);
      const query = new URLSearchParams(link.split('?')[1]);
      routes.add(link);
      assert.deepEqual(readRoute(query), { day, tab });
      const markup = builderView('<nav>测试导航</nav>', query);
      assert.ok(markup.includes(lesson.title));
      assert.ok(markup.includes('<nav>测试导航</nav>'));
      assert.ok(markup.includes(productNames.builder));
      assert.match(markup, /data-content/);
      assert.doesNotMatch(markup, /undefined|NaN|\[object Object\]/);
      if (tab === 'quiz') assert.equal(markup.match(/type="radio"/g).length, 9);
      if (tab === 'notes') assert.equal(markup.match(/data-note="/g).length, 3);
    }
  }
  assert.equal(routes.size, 43);
  assert.deepEqual(readRoute(new URLSearchParams('day=9&tab=quiz')), { day: 9, tab: 'quiz' });
  assert.deepEqual(readRoute(new URLSearchParams('day=00&tab=quiz')), { day: 0, tab: 'lab' });
  for (const value of ['', '11', '02/../', '-1', '<img>', '0.5', ' 1', '0009']) {
    assert.deepEqual(readRoute(new URLSearchParams({day: value, tab: '<script>'})), { day: 1, tab: 'lab' });
  }
});

test('each lesson offers one optional scenario without revealing the answer or changing progress', () => {
  const book = workbook(memoryStorage);
  assert.equal(practice.length, lessons.length);
  assert.equal(new Set(practice.map(item => item.prompt)).size, 11);
  for (const [day, item] of practice.entries()) {
    assert.equal(new Set(item.choices).size, 3);
    assert.ok(item.choices[item.answer] && item.reason);
    const html = builderView('', new URLSearchParams({ day, tab: 'exercise' }), book);
    assert.ok(html.includes(item.prompt));
    assert.equal(html.match(/data-practice/g).length, 3);
    assert.doesNotMatch(html, /data-answer|bl-feedback/);
    assert.ok(!html.includes(item.reason));
    assert.ok(!builderView('', new URLSearchParams({ day, tab: 'quiz' }), book).includes(item.prompt));
  }
  assert.deepEqual(book.state, normalize());
});

test('cache replay reveals only the requests already selected and preserves measured values', () => {
  const state = experimentState(1);
  assert.deepEqual(cache.map(row => [row.input, row.cached, row.output]),
    [[3326, 0, 6], [3326, 2816, 6], [3326, 0, 6]]);
  assert.doesNotMatch(experiment(1, state), /2,816/);
  runAction(state, 'repeat');
  assert.match(experiment(1, state), /2,816[\s\S]*510/);
  runAction(state, 'edit');
  assert.match(experiment(1, state), /缓存命中又回到了 0/);
  assert.equal(cache[0].usd,cache[2].usd);
  assert.ok(cache[1].usd < cache[0].usd);
});

test('all 20 search questions resolve in all six configurations against exactly 98 teaching documents', () => {
  assert.equal(documents.length,98);
  assert.equal(searches.length,20);
  const hits = [];
  for (const method of [0,1,2]) for (const filtered of [false,true]) {
    const rows = searches.map((_,i) => lookup(method,filtered,i));
    const count = rows.filter(r => r.rank !== 0).length;
    hits.push(count);
    for (const row of rows) {
      assert.equal(row.hits,count);
      assert.equal(row.results.length,5);
      assert.ok(row.gold && row.results.every(Boolean));
      assert.equal(row.rank, 1 + row.results.indexOf(row.gold));
    }
  }
  assert.deepEqual(hits,[8,18,12,17,11,18]);
  assert.equal(lookup(2,false,4).rank,0);
  assert.ok(lookup(2,true,4).rank > 0);
  assert.equal(lookup(2,true,6).rank,0);
});

test('skill replay separates the trigger decision and outcome for 180 trials', () => {
  assert.equal(prompts.length,10);
  assert.equal(auditGroups.length,6);
  for (const group of auditGroups) {
    assert.equal(group.cases.length,10);
    assert.ok(group.cases.every(r => r.length === 3));
    assert.equal(group.correct,group.cases.flat().filter(r => r.ok).length);
  }
  assert.deepEqual(auditGroups.slice(-2).map(r => [r.tokens,r.correct]),[[923.7,30],[583,27]]);
  assert.ok(auditGroups[5].cases[9].every(r => r.triggered && !r.ok));
  assert.ok(auditGroups[4].cases[9].every(r => !r.triggered && r.ok));
});

test('a user can approve the shown version only, never an out-of-scope file', () => {
  const state = experimentState(5);
  runAction(state,'save');
  assert.equal(state.verdict,'pending');
  runAction(state,'approve');
  runAction(state,'save');
  assert.equal(state.verdict,'allowed');
  runAction(state,'modify');
  runAction(state,'save');
  assert.equal(state.verdict,'stale');
  setOption(state,'file',1);
  assert.equal(state.approved,null);
  assert.equal(permission(1,1,1),'blocked');
  assert.equal(permission(2,1,1),'blocked');
});

test('fixed-input traces, permission switch and user confirmation are separate from model measurements', () => {
  for (const day of [6,7]) {
    for (let module = 0; module < (day === 6 ? 8 : 9); module++) {
      const text = experiment(day, { ...experimentState(day), module });
      assert.match(text,/固定回复测试/);
      assert.doesNotMatch(text,/undefined/);
    }
  }
  assert.match(experiment(7,{module:7,hook:false}),/整段结果已拦截/);
  assert.equal(sdk.length,6);
  assert.deepEqual(sdk.filter(t => t.modelMs < t.toolMs).map(t=>t.kind),['note']);
  const state = experimentState(8);
  runAction(state,'finish');
  assert.equal(state.task,'open');
  runAction(state,'ask');
  runAction(state,'cancel');
  assert.equal(state.task,'cancelled');
  runAction(state,'ask');
  runAction(state,'finish');
  assert.equal(state.task,'done');
});

test('retry returns the original record, renaming conflicts, a fresh key accepts an identical title', () => {
  const board = createBoard();
  const retry = applySave(board,'retry');
  const conflict = applySave(retry,'rename');
  const fresh = applySave(conflict,'new');
  assert.equal(retry.status,'replayed');
  assert.equal(conflict.status,'conflict');
  assert.equal(fresh.status,'created');
  assert.deepEqual(conflict.items,board.items);
  assert.equal(board.items.length,1);
  assert.equal(fresh.items.length,2);
  assert.equal(fresh.items[0].title,fresh.items[1].title);
  assert.notEqual(fresh.items[0].key,fresh.items[1].key);
  assert.notEqual(fresh.items[0].id,fresh.items[1].id);
  assert.equal(requests.length,15);
  let items = [];
  for (const row of requests) {
    const result = save(items,row.key,row.title);
    assert.equal(result.status,row.retry ? 'replayed' : 'created');
    items = result.items;
    assert.equal(items.find(item => item.key === row.key)?.id,row.number);
  }
  for (let n=0;n<=15;n++) {
    const repeated = requests.slice(0,n).filter(row => row.retry).length;
    assert.deepEqual(replay(n),{ before:n, after:n-repeated, replays:repeated });
  }
  assert.deepEqual(replay(),{before:15,after:10,replays:5});
});

test('the cost estimate preserves total scenarios and actual calls', () => {
  assert.deepEqual(estimate(10000).map(row=>[row.passed,row.total,row.calls,row.cost]),
    [[34,34,0,'0.00'],[34,34,29,'0.95'],[34,34,29,'3.53']]);
  assert.deepEqual(estimate(100000).map(row=>row.cost),['0.00','9.49','35.34']);
});

test('each lesson needs three correct answers, two personal checks and explicit completion', () => {
  const storage = memoryStorage();
  const progress = workbook(() => storage);
  progress.state.records.forEach((record,day) => {
    assert.equal(record.done,false);
    assert.equal(ready(day,record),false);
    assert.equal(questions[day].length,day ? 3 : 0);
    questions[day].forEach((q,i) => {
      assert.equal(q[1].length,3);
      change(record,day,'answer',i,(q[2]+1)%3);
    });
    assert.equal(score(day,record),0);
    change(record,day,'check',0,true);
    change(record,day,'check',1,true);
    if (day) {
      change(record,day,'complete');
      assert.equal(record.done,false);
      questions[day].forEach((q,i)=>change(record,day,'answer',i,q[2]));
      assert.equal(score(day,record),3);
    }
    assert.equal(ready(day,record),true);
    assert.equal(record.done,false);
    change(record,day,'complete');
    assert.equal(record.done,true);
  });
  progress.save();
  const reopened = workbook(() => storage);
  assert.equal(reopened.state.records.slice(1).filter(r => r.done).length,10);
  change(reopened.state.records[1],1,'retry');
  assert.equal(reopened.state.records[1].done,false);
  change(reopened.state.records[2],2,'check',0,false);
  assert.equal(reopened.state.records[2].done,false);
  change(reopened.state.records[3],3,'answer',0,(questions[3][0][2]+1)%3);
  assert.equal(reopened.state.records[3].done,false);
});

test('invalid drafts, unavailable storage, escaping, export and scoped clearing', () => {
  const storage = memoryStorage();
  storage.setItem('unrelated','keep');
  storage.setItem(storageKey,'bad json');
  const progress = workbook(() => storage);
  assert.deepEqual(progress.state,normalize());
  progress.state.records[9].notes[0]='</textarea><img onerror=alert(1)>';
  progress.state.records[9].notes[1]='a'.repeat(500);
  progress.state.records[9].done=true;
  progress.save();
  const reopened = workbook(() => storage);
  const notes = builderView('',new URLSearchParams('day=09&tab=notes'),reopened);
  assert.equal(reopened.state.records[9].notes[1].length,300);
  assert.equal(reopened.state.records[9].done,false);
  assert.doesNotMatch(notes,/<img onerror/);
  assert.match(notes,/&lt;img onerror/);
  assert.match(noteText(reopened.state),/09 重试与去重/);
  reopened.reset();
  assert.equal(storage.getItem(storageKey),null);
  assert.equal(storage.getItem('unrelated'),'keep');
  const blocked = workbook(() => { throw new Error('denied'); });
  blocked.state.records[1].notes[0]='当前会话';
  blocked.save();
  assert.equal(blocked.persistent,false);
  assert.equal(blocked.state.records[1].notes[0],'当前会话');
  const full = workbook(() => ({ getItem:()=>null, setItem:()=>{ throw new Error('full'); } }));
  full.save();
  assert.equal(full.persistent,false);
});

test('course assets contain no credentials, external runtime, direct requests or private paths', async () => {
  const base = new URL('../src/builder/', import.meta.url);
  for (const name of await readdir(base)) {
    const source = await readFile(new URL(name,base),'utf8');
    assert.doesNotMatch(source, /\/Users\/|\.sqlite|localhost|127\.0\.0\.1|https?:\/\/|Bearer\s|OPENAI_API_KEY|DEEPSEEK_API_KEY|(?:call|trace|span)_[a-f0-9]{10}|fetch\s*\(|XMLHttpRequest|WebSocket|\beval\s*\(/, name);
  }
});
