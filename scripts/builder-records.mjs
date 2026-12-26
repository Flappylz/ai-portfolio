import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { applySave, cache, createBoard, replay } from '../src/builder/lab.js';
import { course } from '../src/data/projects.js';
import { esc } from '../src/template.js';

const { productTitle, route } = course;
const date = '2026-12-20';
const board = createBoard();
const retry = applySave(board, 'retry');
const conflict = applySave(retry, 'rename');
const created = applySave(conflict, 'new');
const batch = replay();
assert.deepEqual([retry.status, conflict.status, created.status], ['replayed', 'conflict', 'created']);
assert.deepEqual(retry.items, board.items);
assert.deepEqual(conflict.items, board.items);
assert.deepEqual(created.items.map(item => item.id), [1, 2]);
assert.equal(created.items[1].title, board.items[0].title);
assert.notEqual(created.items[1].key, board.items[0].key);
assert.deepEqual(batch, { before: 15, after: 10, replays: 5 });
assert.deepEqual(cache.map(row => [row.input, row.cached, row.output]), [[3326, 0, 6], [3326, 2816, 6], [3326, 0, 6]]);

const record = {
  date, scenario: 'builder',
  scope: '第 9 课为本地模拟提交，第 1 课回放历史记录。验证时没有调用在线模型或写入真实任务库。',
  tasks: { initial: board, retry, conflict, created, batch },
  cache: { model: 'GPT-5.4 nano', observations: cache },
};
const title = '15 次提交里有 5 次重试，最后建了几条任务？';
const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#ffffff">
    <title>${title} · ${productTitle} · 冯良泽</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <script type="module" src="/src/record-page.js"></script>
  </head>
  <body class="mission-control-route">
    <div id="app">
      <a class="skip-link" href="#main-content">跳至正文</a>
      <main id="main-content" tabindex="-1">
        <article class="section-pad portfolio-page record-page">
          <header class="folio-page-head">
            <div class="case-nav"><a class="case-back" href="../../${route}">← 返回课程</a><span>${date.replaceAll('-', '.')} · ${productTitle}</span></div>
            <h1>${title}</h1>
            <p class="folio-lede">我用第 9 课的同一组数据试了两种保存方式。其中有 ${batch.after} 个新请求和 ${batch.replays} 次重试，下面是两种方式各自生成的任务数。</p>
          </header>
          <dl class="record-stats">
            <div><dt>每次都新建</dt><dd>${batch.before} 条</dd></div>
            <div><dt>按请求编号去重</dt><dd>${batch.after} 条</dd></div>
            <div><dt>重试时返回原任务</dt><dd>${batch.replays} 次</dd></div>
          </dl>
          <div class="record-notes">
            <section>
              <h2>重复提交和主动新建有什么区别？</h2>
              <p>以「${esc(board.items[0].title)}」为例，第一次保存后得到任务 01。用相同的请求编号再按一次保存，列表里仍只有 ${retry.items.length} 条。沿用这个编号却换了标题，系统拒绝写入，任务 01 没有被覆盖。</p>
              <p>再点「另建同名任务」，新请求有了自己的编号，列表里出现 ${created.items.length} 条同名任务。</p>
              <a class="text-link" href="../../${route}?day=09">试试第 9 课 →</a>
            </section>
            <section>
              <h2>第 1 课的缓存数据从哪来？</h2>
              <p>我核对了课程保留的三次 GPT-5.4 nano 调用。每次输入 ${cache[0].input} 个 Token，输出 ${cache[0].output} 个。第一次命中 ${cache[0].cached} 个，原样重发时命中 ${cache[1].cached} 个，改动开头后命中 ${cache[2].cached} 个。</p>
              <p class="record-caption">${record.scope}这组记录无法预测下一次调用的缓存命中情况，也不能用来估算真实用户重复提交的比例。</p>
              <a class="text-link" href="../../${route}?day=01">回看三次调用 →</a>
            </section>
          </div>
          <div class="case-card-actions"><a class="text-link" href="../../${route}">打开 ${productTitle} →</a>
            <a class="text-link" href="./observations.json" download>下载验证数据（JSON） ↓</a></div>
        </article>
      </main>
    </div>
  </body>
</html>
`;

for (const [path, body] of [
  ['evidence/builder/index.html', html],
  ['public/evidence/builder/observations.json', JSON.stringify(record, null, 2) + '\n'],
]) {
  if (process.argv.includes('--write')) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }
  assert.equal(await readFile(path, 'utf8'), body, 'Review course results and refresh ' + path);
}
console.log('Verified the course replay, retry behavior and public evidence.');
