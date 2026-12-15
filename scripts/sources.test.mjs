import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, currentIndex, estimateLines, externalUrl, fileUrl, selection } from '../src/sources/catalog.js';
import { editionView, notesView, playerView } from '../src/sources/view.js';
import { clock, sourceOrigin, transport } from '../src/sources/transport.js';
import { followCaptions } from '../src/sources/follow.js';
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
  for (const url of ['//example.org', '/digest/../overview.json', '/api/config', '/config.json', '/learning/../chapter-01/script.md',
    latest.podcast + '?v=other', latest.podcast + '#end']) {
    assert.equal(fileUrl(url, sourceOrigin), '');
  }
  for (const path of [latest.podcast, '/digest/2026-W48/podcast.mp3', '/learning/roadmap-2026/chapter-01/podcast.mp3']) {
    assert.equal(fileUrl(path, sourceOrigin), sourceOrigin + path + '?v=chat1');
  }
  for (const path of ['/digest/2026-12-15/deck.pdf', '/learning/roadmap-2026/chapter-01/script.md']) {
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

test('日期选择跨年时保留年份，课程选择与当前课号一致', () => {
  const daily = editionView({ course: false, data: latest, library: lib });
  assert.match(daily, /value="2026-12-15" selected>12 月 15 日/);
  const mixed = editionView({ course: false, data: latest, library: { episodes: [{ date: '2025-12-15' }] } });
  assert.match(mixed, /2025 年 12 月 15 日/);
  assert.match(mixed, /2026 年 12 月 15 日/);
  assert.match(editionView({ course: true, index: 1, library: lib }), /value="02".* selected>第 2 课/);
});

test('完整播放器提供跳转、听读与可展开资料，首页试听保持精简', () => {
  const full = playerView({ data: { ...latest, chapters: [], items: [] }, lines: [], course: false,
    library: lib, prefix: '#', urls: { audio: sourceOrigin + latest.podcast }, duration: 300 });
  assert.match(full, /data-jump="-15" aria-label="后退 15 秒"/);
  assert.match(full, /data-jump="15" aria-label="快进 15 秒"/);
  assert.match(full, /data-index-toggle aria-expanded="true" aria-controls="track-chapters"/);
  assert.match(full, /<details class="source-panel">\s*<summary>原始来源/);
  assert.match(full, /<details class="source-notes">\s*<summary>节目资料/);
  assert.match(full, /data-audio-duration>05:00/);
  const cover = transport(latest.podcast, '试听', 300, '<span class="episode-wave"></span>');
  assert.doesNotMatch(cover, /data-jump|data-seek|data-rate/);
  assert.match(cover, /data-audio-time>00:00 \/ 05:00/);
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
    assert.ok(header('apps', path).includes('href="' + path + 'resume/fengliangze-ai-product-manager.pdf'));
    assert.ok(footer(path).includes('href="' + path + '#/"'));
    assert.equal((shell('', 'apps', path).match(/aria-current="page"/g) || []).length, 1);
  }
});

test('长字幕对齐开头。用户翻稿时暂停跟随，定位按钮只移动字幕框', () => {
  const list = Object.assign(new EventTarget(), {
    clientHeight: 198, clientTop: 0, scrollTop: 0, scrollHeight: 3500,
    getBoundingClientRect: () => ({ top: 50, bottom: 248 }),
  });
  function line(y, height = 140) {
    return { getBoundingClientRect() {
      const top = 50 + y - list.scrollTop;
      return { top, bottom: top + height };
    } };
  }
  const locate = { textContent: '定位当前句' };
  const follow = followCaptions(list, locate);
  follow.update(line(6));
  assert.equal(list.scrollTop, 0);
  follow.update(line(896, 318));
  assert.equal(list.scrollTop, 890);
  list.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: -40 }));
  list.scrollTop = 240;
  follow.update(line(1286));
  assert.equal(list.scrollTop, 240);
  assert.equal(locate.textContent, '恢复跟随');
  locate.onclick();
  assert.equal(list.scrollTop, 1280);
  assert.equal(locate.textContent, '定位当前句');
  list.dispatchEvent(Object.assign(new Event('keydown'), { key: 'PageUp' }));
  follow.update(line(1526));
  assert.equal(list.scrollTop, 1280);
  follow.resume();
  assert.equal(list.scrollTop, 1520);
  list.clientHeight = 0;
  follow.update(line(2006));
  assert.equal(list.scrollTop, 1520);
  list.clientHeight = 198;
  follow.resize();
  assert.equal(list.scrollTop, 2000);
});

test('每日节目和课程都能定位当前句，没有分句时不显示无效按钮', () => {
  for (const prefix of ['#', '#/apps/ai-sources/']) {
    for (const course of [true, false]) {
      const view = lines => playerView({ course, lines, index: 0, library: lib, prefix,
        data: course ? lib.lessons[0] : { ...latest, chapters: [], items: [] },
        urls: { audio: sourceOrigin + latest.podcast }, duration: 400 });
      assert.match(view([{ speaker: '主持人', start_seconds: 0, text: '今天聊客服。' }]),
        /data-follow-line aria-controls="caption-lines">定位当前句/);
      assert.doesNotMatch(view([]), /data-follow-line/);
    }
  }
});
