import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, currentIndex, estimateLines, externalUrl, fileUrl, selection } from '../src/sources/catalog.js';
import { notesView, playerView } from '../src/sources/view.js';
import { clock, sourceOrigin, transport } from '../src/sources/transport.js';
import { header, footer, shell } from '../src/site-frame.js';

const latest = { week: '2026-12-15', podcast: '/digest/2026-12-15/podcast.mp3' };
const lib = catalogue({
  ...latest,
  episodes: [{ date: latest.week }, { date: '2026-12-14' }, { date: 'unsafe' }],
  pinned_playlist: { chapters: [{ title: '第一课' }, { title: '第二课' }] }
});

test('站内与独立入口使用相同的最新一期、指定日期及课程目录', () => {
  for (const route of ['', 'daily', 'daily/', 'daily/2026-12-15']) {
    assert.equal(selection(route, lib).item.week, latest.week);
  }
  assert.equal(lib.episodes.length, 2);
  assert.equal(selection('daily/2026-12-14', lib).date, '2026-12-14');
  assert.equal(selection('course', lib).item.title, '第一课');
  assert.equal(selection('course/02', lib).item.title, '第二课');
  for (const route of ['daily/2026-12-16', 'daily/../private', 'course/-1', 'course/00', 'course/999']) {
    assert.throws(() => selection(route, lib));
  }
  assert.throws(() => catalogue({}));
});

test('频道标题和讲稿仅输出文字及 HTTPS 原文链接，音频只取已公开的目录', () => {
  const text = notesView('## <img src=x onerror=1>\n- [原片](https://www.youtube.com/watch?v=x)\n<script>1</script>');
  assert.doesNotMatch(text, /<img|<script/);
  assert.match(text, /target="_blank" rel="noopener noreferrer"/);
  for (const url of ['javascript:foo()', 'http://example.org', 'https://x@y', '//example.org']) {
    assert.equal(externalUrl(url), '');
  }
  for (const url of ['//example.org', '/digest/../overview.json', '/api/config', '/config.json', '/learning/../chapter-01/script.md']) {
    assert.equal(fileUrl(url, sourceOrigin), '');
  }
  for (const path of [latest.podcast, '/digest/2026-12-15/deck.pdf', '/learning/roadmap-2026/chapter-01/podcast.mp3']) {
    assert.equal(fileUrl(path, sourceOrigin), sourceOrigin + path);
  }
});

test('时间、章节边界和没有实录时码的多轮讲稿', () => {
  assert.equal(clock(408.74), '06:49');
  const lines = estimateLines('# 标题\n林岚：甲乙\n周行：丙丁\n[原文]', 214);
  assert.deepEqual(lines.map(line => line.start_seconds), [0, 107]);
  assert.equal(currentIndex(lines, 106.9), 0);
  assert.equal(currentIndex(lines, 107), 1);
  assert.equal(currentIndex([], 999), -1);
  assert.deepEqual(estimateLines('', 0), []);
});

test('双入口都具备播放、倍速、逐句稿、讲稿字号、课程切换和返回作品集入口', () => {
  for (const prefix of ['#', '#/apps/ai-sources/']) {
    const html = playerView({ course:true, index:0, data:lib.lessons[0], lines:[], library:lib, prefix,
      urls:{ audio:sourceOrigin + latest.podcast }, duration:400 });
    assert.ok(html.includes('href="' + prefix + 'course/02"'));
    for (const feature of ['data-seek','data-rate','data-caption-toggle','data-caption-size','data-skip','data-episode-toggle']) {
      assert.ok(html.includes(feature), feature);
    }
    assert.doesNotMatch(html, /autoplay/);
  }
  assert.match(transport('/abc.mp3', '样本', 30), /preload="none"/);
  const base = 'https://flappylz.github.io/ai-portfolio/';
  for (const path of [base,'../../','']) {
    assert.ok(header('apps', path).includes('href="' + path + '#/projects"'));
    assert.ok(footer(path).includes('href="' + path + 'resume/fengliangze-ai-product-manager.pdf'));
    assert.equal((shell('', 'apps', path).match(/aria-current="page"/g) || []).length, 1);
  }
});
