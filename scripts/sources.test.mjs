import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, currentIndex, estimateLines, externalUrl, fileUrl, selection } from '../src/sources/catalog.js';
import { editionView, notesView, playerView } from '../src/sources/view.js';
import { excerptStart, issueGuide } from '../src/sources/issue-copy.js';
import { aiSourcesCaseView } from '../src/ai-sources-case.js';
import { clock, sourceOrigin, transport } from '../src/sources/transport.js';
import { followCaptions } from '../src/sources/follow.js';
import { header, footer, shell } from '../src/site-frame.js';

const latest = { week: '2026-12-15', podcast: '/digest/2026-12-15/podcast.mp3' };
const lib = catalogue({
  ...latest,
  episodes: [{ date: latest.week }, { date: '2026-12-14' }, { date: 'unsafe' }, null,
    { date: '2026-02-29' }, { date: '2026-12-14', title: '重复' }],
  pinned_playlist: { chapters: [{ title: '不应显示' }] },
});

test('目录只保留节目字段和有效日期，拒绝未收录的日期和额外路径', () => {
  assert.deepEqual(lib, { current: latest, episodes: [{ date: latest.week }, { date: '2026-12-14' }] });
  for (const route of ['', 'daily', 'daily/', '/daily/2026-12-15/']) {
    assert.equal(selection(route, lib).item.week, latest.week);
  }
  assert.equal(selection('daily/2026-12-14', lib).date, '2026-12-14');
  for (const route of ['daily/2026-12-16', 'daily/../private', 'daily/2026-12-14/extra', 'daily/2026-02-29']) {
    assert.throws(() => selection(route, lib), /没有找到这期节目/);
  }
  assert.throws(() => catalogue({}));
  assert.throws(() => catalogue({ ...latest, week: '../invalid' }));
  assert.deepEqual(catalogue({ ...latest, episodes: 'invalid' }).episodes, []);
});

test('频道标题和讲稿仅输出文字及 HTTPS 原文链接，音频只取已公开的目录', () => {
  const text = notesView('## <img src=x onerror=1>\n- [原片](https://www.youtube.com/watch?v=x)\n<script>1</script>');
  assert.doesNotMatch(text, /<img|<script/);
  assert.match(text, /target="_blank" rel="noopener noreferrer"/);
  for (const url of ['javascript:foo()', 'http://example.org', 'https://x@y', '//example.org']) {
    assert.equal(externalUrl(url), '');
  }
  for (const url of ['//example.org', '/digest/../overview.json', '/api/config', '/config.json', '/learning/demo/chapter-01/script.md',
    '/learning/demo/chapter-01/podcast.mp3', '/learning/demo/chapter-01/summary.md',
    '/digest/2026-W54/script.md', '/digest/2026-12-32/podcast.mp3',
    latest.podcast + '?v=other', latest.podcast + '#end']) {
    assert.equal(fileUrl(url, sourceOrigin), '');
  }
  for (const path of [latest.podcast, '/digest/2026-W48/podcast.mp3']) {
    assert.equal(fileUrl(path, sourceOrigin), sourceOrigin + path + '?v=chat1');
  }
  for (const path of ['/digest/2026-12-15/deck.pdf', '/digest/2026-12-15/script.md', '/digest/2026-12-15/digest.md']) {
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

test('周刊归档与闰日节目按原标识定位，不会出现无效日期', () => {
  const week = '2026-W48';
  const library = catalogue({ week, podcast: '/digest/' + week + '/podcast.mp3',
    episodes: [{ date: '2024-02-29' }, { date: '2024-W00' }] });
  assert.equal(selection('daily/' + week, library).item.week, week);
  assert.equal(selection('daily/2024-02-29', library).date, '2024-02-29');
  const picker = editionView({ data: library.current, library });
  assert.match(picker, /2026 年 第 48 周/);
  assert.match(picker, /2024 年 2 月 29 日/);
  assert.doesNotMatch(picker, /W00|NaN/);
});

test('日期选择跨年时保留年份，归档列表遗漏本期时仍能返回最新一期', () => {
  const daily = editionView({ data: latest, library: lib });
  assert.match(daily, /value="2026-12-15" selected>12 月 15 日/);
  const mixed = editionView({ data: latest, library: { episodes: [{ date: '2025-12-15' }] } });
  assert.match(mixed, /2025 年 12 月 15 日/);
  assert.match(mixed, /2026 年 12 月 15 日/);
  const older = editionView({ data: { week: '2026-12-14' },
    library: catalogue({ ...latest, episodes: [{ date: '2026-12-14' }] }) });
  assert.match(older, /value="2026-12-15"/);
  assert.match(older, /value="2026-12-14" selected/);
});

test('完整播放器提供跳转、听读与可展开资料，首页试听保持精简', () => {
  const full = playerView({ data: { ...latest, chapters: [], items: [] }, lines: [], urls: { audio: sourceOrigin + latest.podcast }, duration: 300 });
  assert.match(full, /data-jump="-15" aria-label="后退 15 秒"/);
  assert.match(full, /data-jump="15" aria-label="快进 15 秒"/);
  assert.match(full, /data-index-toggle aria-expanded="true" aria-controls="track-chapters"/);
  assert.match(full, /<details class="source-panel">\s*<summary>原始来源/);
  assert.match(full, /<details class="source-notes">\s*<summary>节目资料/);
  assert.match(full, /data-audio-duration>05:00/);
  assert.match(full, /<button type="button" class="rate-control" data-rate aria-label="播放速度" aria-describedby="podcast-speed">1×/);
  assert.match(full, /id="podcast-speed" role="status"/);
  assert.doesNotMatch(full, /<select data-rate|data-skip/);
  assert.doesNotMatch(full, /data-show-chapters|data-show-sources/);
  const cover = transport(latest.podcast, '试听', 300, '<span class="episode-wave"></span>');
  assert.doesNotMatch(cover, /data-jump|data-seek|data-rate/);
  assert.match(cover, /data-audio-time>00:00 \/ 05:00/);
});

test('旧晨报用本期主题和各条原视频标题，隐藏编辑提醒，保留真实摘要、来源和链接', () => {
  const items = [
    '待编辑环节补充公开描述、章节或字幕摘要。',
    '待编辑环节补充公开描述或字幕摘要。',
    '嘉宾讨论了怎样与客户确定交付范围。'
  ].map((summary,i) => ({ title:'视频 ' + i, summary, source_name:'同一个频道', platform:'youtube',
    url:'https://www.youtube.com/watch?v=' + i }));
  const chapters = items.map(({title},i) => ({ title:'同一个频道', subtitle:title,
    timing_mode:'estimated_source_segment', start_seconds:i * 10 }));
  const render = (week,title) => playerView({ data:{week,title,chapters,items}, topic:'同一个频道',
    lines:[], urls:{audio:'https://example.org/a.mp3'}, duration:30 });
  const html = render('2026-12-12');
  assert.doesNotMatch(html,/待编辑|<h2 class="track-title">同一个频道/);
  assert.match(html,/几个报名页都能打开，怎么选？/);
  for (const [i,item] of items.entries()) {
    assert.ok(html.includes('data-chapter-index="' + i + '"><span>' + clock(i * 10) + '</span>' + item.title));
    assert.ok(html.includes('href="' + item.url + '"'));
  }
  assert.ok(html.includes(items[2].summary));
  assert.match(render('2026-12-12','节目原题'),/<h2 class="track-title">节目原题<\/h2>/);
  assert.match(render('2027-01-01'),/<h2 class="track-title">AI 中文晨报<\/h2>/);
});

test('录音时间发生变化时，简报只校正同名章节的实测时间，不改来源文字和估算时间', () => {
  const text = '*编辑说明*\n- 00:25　客服回复\n- 02:11　别的话题\n- 04:00　未分章\n正文里也有 00:25。';
  const updated = notesView(text,{chapters:[
    {title:'客服回复',start_seconds:27.5,timing_mode:'measured_turns'},
    {title:'别的话题',start_seconds:121,timing_mode:'estimated_source_segment'}
  ]});
  assert.match(updated,/当前录音.*原始简报/);
  assert.match(updated,/00:28　客服回复.*02:11　别的话题.*04:00　未分章.*正文里也有 00:25/);
  assert.doesNotMatch(updated,/\*编辑说明\*|00:25　客服回复/);
  assert.match(notesView(text),/00:25　客服回复/);
  assert.doesNotMatch(notesView(text),/当前录音/);
});

test('旧简报不显示编辑标记，表格按话题拆开，原链接和新节目的正文不变', () => {
  const text = [
    '## 主题地图',
    '**共同结论（编辑归纳）：** 这是主持人的推断。**边界：** 还缺少数据。该 Bilibili 条目未标为 `background_only`，属于本窗口。**动作：** 看原视频。',
    '| 主题 | 涉及来源／标题 | 共同结论（编辑归纳） | 分歧或证据边界 | 可执行动作 |',
    '|---|---|---|---|---|',
    '| 先试用 | [原始视频](https://example.org/topic) | 编辑观点 | 只有一份报告 | 询问同事 |',
  ].join('\n');
  const html = notesView(text, {week:'2026-12-11'});
  assert.doesNotMatch(html,/background_only|涉及来源／标题|本窗口|可执行动作/);
  assert.match(html,/<h3>本期话题与来源<\/h3>.*这是主持人的推断。.*还缺少数据。.*看原视频。/);
  assert.match(html,/<h3>先试用<\/h3>.*href="https:\/\/example.org\/topic".*编辑观点.*只有一份报告.*询问同事/);
  assert.match(notesView(text, {week:'2027-01-01'}),/background_only/);
});

test('往期导读根据原声字幕定位，换录音、换日期或无法核对台词时不提供错误的时间', () => {
  const weeks = ['11-30','12-01','12-02','12-03','12-05','12-07','12-08','12-09','12-10','12-11','12-12','12-14','12-15'];
  const titles = new Set();
  for (const date of weeks) {
    const week = '2026-' + date;
    const guide = issueGuide(week);
    assert.ok(guide.title && guide.intro && guide.phrase);
    titles.add(guide.title);
    const lines = [{ text: '欢迎收听', start_seconds: 0 }, { text: guide.phrase, start_seconds: 61.75 }];
    const data = { week, chapters: [{ title:'开场', timing_mode:'measured_turns', start_seconds:0 }],
      items: [], transcript_timing:'measured_turns' };
    const model = { data, lines, duration: 80, urls: { audio:'/episode.mp3', notes:'/brief.md' } };
    const html = playerView(model);
    assert.ok(html.includes(guide.intro) && html.includes(guide.title));
    assert.match(html, /data-issue-excerpt="61.75">从 01:02 听这段对话/);
    assert.ok(html.includes('阅读当期简报全文和引用') && html.includes('href="/brief.md"'));
    assert.doesNotMatch(playerView({ ...model, lines: lines.slice(0,1) }), /data-issue-excerpt|本期导读/);
    assert.doesNotMatch(playerView({ ...model, data:{...data, transcript_timing:'estimated'} }), /data-issue-excerpt/);
    assert.equal(excerptStart(guide, lines, 60), null);
    assert.equal(excerptStart(guide, [{ text: guide.phrase, start_seconds: -1 }],80), null);
  }
  assert.equal(titles.size, weeks.length);
  assert.equal(issueGuide('2027-01-01'), undefined);
  assert.equal(issueGuide('__proto__'), undefined);
});

test('播客案例把响应时长标明为假设，区分有原片的晨报和听众自选话题', () => {
  const html = aiSourcesCaseView({route:'#/apps/ai-sources'},'',path=>path);
  assert.match(html,/假设顾客.*2 分钟.*20 秒/);
  assert.match(html,/原始来源.*自选主题.*AI.*核实.*不会加入公开节目库/);
  assert.match(html,/两人共发言 29 次.*10 段.*6 个章节/);
  assert.match(html,/href="#\/apps\/ai-sources\/topic"/);
});

test('播放器有完整的播放与讲稿控制，双入口都能返回作品集', () => {
  const html = playerView({ data: { ...latest, chapters: [{ start_seconds: 0 }, { start_seconds: 30 }], items: [] }, lines: [],
    urls: { audio: sourceOrigin + latest.podcast }, duration: 400 });
  for (const feature of ['data-seek','data-rate','data-caption-toggle','data-caption-size','data-skip','data-episode-toggle']) {
    assert.ok(html.includes(feature), feature);
  }
  assert.doesNotMatch(html, /autoplay/);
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

test('有逐句稿时能定位当前句，没有分句时不显示无效按钮', () => {
  const view = lines => playerView({ lines, data: { ...latest, chapters: [], items: [] },
    urls: { audio: sourceOrigin + latest.podcast }, duration: 400 });
  assert.match(view([{ speaker: '主持人', start_seconds: 0, text: '今天聊客服。' }]),
    /data-follow-line aria-controls="caption-lines">定位当前句/);
  assert.doesNotMatch(view([]), /data-follow-line/);
});

test('小屏下字幕框底部超出视口时仍能看见当前句，用户翻稿时保持原位', () => {
  const list = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: { innerHeight: 740 } },
    clientHeight: 240, clientTop: 0, scrollTop: 0, scrollHeight: 2400,
    getBoundingClientRect: () => ({ top: 560, bottom: 800 }),
  });
  const line = top => ({ getBoundingClientRect: () => ({
    top: top - list.scrollTop, bottom: top + 46 - list.scrollTop,
  }) });
  const follow = followCaptions(list);
  follow.update(line(694));
  assert.equal(list.scrollTop, 128);
  list.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: -30 }));
  follow.update(line(880));
  assert.equal(list.scrollTop, 128);
  follow.resume();
  assert.equal(list.scrollTop, 314);
  follow.destroy();
});

test('逐句来源、实测章节频道、无对应来源的整期入口区分展示，不把同频道多个视频猜成单句引用', () => {
  const items = [
    { title: '对谈 A', source_name: "Lenny's Podcast", url: 'https://example.org/a' },
    { title: '对谈 B', source_name: '频道二', url: 'https://example.org/b' },
    { title: '录音一', source_name: '同名频道', source_id: 'c', url: 'https://example.org/c' },
    { title: '录音二', source_name: '同名频道', source_id: 'c' },
  ];
  const lines = [
    { text: '开场', start_seconds: 0 },
    { text: '本章对谈', start_seconds: 10 },
    { text: '逐句原文', start_seconds: 15, source_url: items[1].url },
    { text: '同名', start_seconds: 20, source_id: 'c' },
    { text: '同名但提供了原文链接', start_seconds: 25, source_id: 'c', source_url: items[2].url },
  ];
  const chapters = ['开场', 'Lenny’s Podcast、频道二', '同名频道'].map((subtitle, i) => ({
    subtitle, title: '话题', timing_mode: 'measured_turns', start_seconds: i * 10, end_seconds: i * 10 + 10,
  }));
  const data = { ...latest, items, chapters, transcript_timing: 'measured_turns' };
  const render = () => playerView({ data, lines, urls: { audio: '/podcast.mp3' }, duration: 30 });
  const shortcuts = [...render().matchAll(/data-line-source="([^"]*)"[^>]*>([^<]+)/g)].map(match => match.slice(1));
  assert.deepEqual(shortcuts, [['', '本期来源'], ['0,1', '本章来源'], ['1', '本句来源'], ['', '本期来源'], ['2', '本句来源']]);
  data.transcript_timing = 'estimated';
  assert.doesNotMatch(render(), /本章来源/);
});
