import { escape as e, clock, transport } from './transport.js';
import { externalUrl, lessonNumber } from './catalog.js';
import { lessonGuide } from './lesson-copy.js';

export function externalLink(url, label, className = 'text-link') {
  return url ? `<a class="${className}" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} <span aria-hidden="true">↗</span></a>` : '';
}

// Only the subset used by the published notes is displayed. No raw Markdown HTML.
function prose(line) {
  const match = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>]+)/g;
  let result = '';
  let start = 0;
  for (const part of line.matchAll(match)) {
    const url = externalUrl(part[2] || part[3]);
    result += e(line.slice(start, part.index));
    result += url ? externalLink(url, part[1] || '查看原文') : e(part[0]);
    start = part.index + part[0].length;
  }
  return result + e(line.slice(start));
}

// Early briefs include acquisition flags and editor-only column names.
// These substitutions are restricted to the archived briefs, never the
// speakers' transcript, original downloads, source titles or new episodes.
function briefLabels(text) {
  return text
    .replace(/^## 主题地图(?:｜AI Big Bang 晨间简报)?$/, '## 本期话题与来源')
    .replace(/^## 三条可执行建议$/, '## 今天可以试的三件事')
    .replace(/^## 可执行建议$/, '## 可以试试这些做法')
    .replace(/^## (?:三条)?跨主题观察/, '## 这些话题有什么共同点？')
    .replace(/^## 简报正文｜(?:AI Big Bang )?(?:双主持|两位主持人).*/, '## 两位主播聊了什么？')
    .replace(/(?:来源发布|来源|记录)窗口：/g, '视频发布日期　')
    .replace(/(?:本期只依据所附记录；|所给记录|本批记录)?没有 Bilibili 条目，也没有(?:需标记为)?“窗口外背景”(?:的内容)?/g, '本期视频都来自 YouTube')
    .replace('（窗口内）', '')
    .replace('；该条未标为“窗口外背景”', '')
    .replace('这条 Bilibili 记录在窗口内，并非“窗口外背景”。', '')
    .replace('本批两条 Bilibili 均未标记为“窗口外背景”', '本期收录了两条哔哩哔哩视频')
    .replace('的窗口内记录提出', '的视频简介提出')
    .replace('本批没有标为「窗口外背景」的 Bilibili 条目。', '')
    .replace('唯一一条 Bilibili 记录未被标为“窗口外背景”', '本期收录了一条哔哩哔哩视频')
    .replace('该 Bilibili 条目未标为 `background_only`，属于本窗口。', '')
    .replace(' 这条 Bilibili 记录未标为「窗口外背景」；简介指出', '的视频简介指出')
    .replaceAll('共同结论（编辑归纳）：', '编辑归纳　')
    .replace(/(^- |^|。)(?:证据)?边界：/g, '$1还不能确定的事　')
    .replace(/(^- |^|。)动作：/g, '$1可以试试　');
}

export function notesView(text, data) {
  const guide = lessonGuide(data);
  const rows = text.split(/\r?\n/);
  if (guide && rows.some(row => row.startsWith('# '))) {
    // The archived summary repeats the exercise above in production shorthand.
    // Show the listener's guide and keep the original production credits.
    const credits = rows.filter(line => /^- (主模型|TTS 模型|主持人音色|分析师音色)：/.test(line));
    return `<h3>${e(guide.title)}</h3><p>${e(guide.intro)}</p>` +
      credits.map(line => `<p class="production-note">${e(line.slice(2).replace(/^主模型/, '讲稿模型').replace(/^TTS 模型/, '配音模型'))}</p>`).join('');
  }
  // A re-recorded episode can have different chapter times than its original brief.
  const chapters = new Map((data?.chapters || []).filter(chapter =>
    chapter.timing_mode === 'measured_turns' && Number.isFinite(chapter.start_seconds))
    .map(chapter => [chapter.title, clock(chapter.start_seconds)]));
  let retimed = false;
  const archived = Object.hasOwn(issueTitles, data?.week);
  const body = rows.map(line => {
    const plain = line.trim().replaceAll('**', '').replace(/^\*(.+)\*$/, '$1');
    const value = archived ? briefLabels(plain) : plain;
    if (!value || value.startsWith('# ') || value === '---') return '';
    const marker = /^- (\d+:\d\d)\s+(.+)$/.exec(value);
    if (marker && chapters.has(marker[2])) {
      const time = chapters.get(marker[2]);
      retimed ||= marker[1] !== time;
      return `<p>${time}　${e(marker[2])}</p>`;
    }
    if (/^#{2,5} /.test(value)) return `<h3>${prose(value.replace(/^#+ /, ''))}</h3>`;
    if (/^\|[- :|]+\|$/.test(value)) return '';
    // December 5 and 9 used wide tables. Pair each value with its own
    // heading, instead of flattening a table row into one long sentence.
    if (archived && value.startsWith('|') && value.endsWith('|')) {
      const cells = value.slice(1,-1).split('|').map(cell => cell.trim());
      if (cells[0] === '主题' && cells[1] === '涉及来源／标题') return '';
      if (cells.length === 4 || cells.length === 5) {
        const [title, sources, conclusions] = cells;
        return `<h3>${prose(title)}</h3><p><strong>来源</strong>　${prose(sources)}</p>` +
          `<p><strong>编辑归纳</strong>　${prose(conclusions)}</p>` +
          (cells.length === 5 ? `<p><strong>还不能确定的事</strong>　${prose(cells[3])}</p>` : '') +
          `<p><strong>可以试试</strong>　${prose(cells.at(-1))}</p>`;
      }
    }
    const content = value.replace(/^- /, '').replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' · ');
    return content.split(/(?<=。)(?=(?:还不能确定的事|可以试试)　)/).map(paragraph => {
      const label = /^(编辑归纳|还不能确定的事|可以试试)　\s*/.exec(paragraph);
      return label ? `<p><strong>${label[1]}</strong>　${prose(paragraph.slice(label[0].length))}</p>` : `<p>${prose(paragraph)}</p>`;
    }).join('');
  }).join('');
  return (retimed ? '<p class="production-note">下方章节时间已按当前录音更新。原始简报保留了首发录音的时间。</p>' : '') + body;
}

const statuses = { ok: '已读取', deferred: '本期未读取', watchlist_only: '候选频道', error: '读取失败' };
// Some archived feeds put an editor's reminder in the optional summary field.
const editorialReminder = /^待编辑环节补充公开描述(?:、章节)?或字幕摘要。?$/;
function sourceView(episode) {
  const items = episode.items || [];
  const history = episode.statuses || [];
  const names = new Map((episode.sources || []).map(source => [source.id, source.name]));
  return `<details class="source-panel">
    <summary>原始来源 <small>${items.length} 条</small></summary>
    ${history.length ? `<details class="source-coverage">
      <summary>本期查看了哪些频道？</summary>
      <p>${episode.window?.from && episode.window?.to ? e(episode.window.from) + ' 至 ' + e(episode.window.to) + '，' : ''}系统读取了 ${history.filter(row => row.status === 'ok').length} 个频道的更新，本期共收录 ${items.length} 条视频。</p>
      <ul>${history.map(row => `<li>${e(names.get(row.source_id) || row.source_id)} <span>${statuses[row.status] || '未查看'}</span></li>`).join('')}</ul>
    </details>` : ''}
    <ol class="source-list">${items.map(item => {
      const href = externalUrl(item.url);
      return `<li>
        <div><span>${e(item.source_name)}</span><span>${e(item.platform === 'bilibili' ? '哔哩哔哩' : item.platform === 'youtube' ? 'YouTube' : item.platform)}</span></div>
        <h3>${externalLink(href, item.title, 'source-title') || e(item.title)}</h3>
        ${item.summary && !editorialReminder.test(String(item.summary).trim()) ? `<p>${e(item.summary)}</p>` : ''}
      </li>`;
    }).join('')}</ol>
    ${items.length ? '' : '<p>本期没有提供来源链接。</p>'}
  </details>`;
}

function exercises(lesson) {
  const guide = lessonGuide(lesson) || lesson;
  return `<details class="source-panel"><summary>本课练习</summary>
    <div class="source-reading">
      <h3>这节课学什么</h3><p>${e(guide.objective)}</p>
      <h3>动手试试</h3><p>${e(guide.action)}</p>
      <h3>怎么检查结果</h3><p>${e(guide.acceptance)}</p>
    </div>
  </details>`;
}

function lessonTitle(lesson) {
  return lessonGuide(lesson)?.title || lesson.title;
}

// These issues have no episode title. Their first chapter names a source
// channel or an opening segment, rather than the topic of the whole program.
const issueTitles = {
  '2026-11-30': '怎样判断 AI 写的初稿能不能用？',
  '2026-12-01': '把检查代码的时间也算进工期',
  '2026-12-02': '写代码快了，工程师把时间花在哪儿了？',
  '2026-12-03': 'AI 工具更强了，工程师怎么反而更忙？',
  '2026-12-05': '代码写完了，客户还要等多久才能用？',
  '2026-12-07': '新功能上线前，谁来确认客户需要它？',
  '2026-12-08': 'AI 论文阅读量高，结论就可靠吗？',
  '2026-12-09': 'AI 写的代码由谁验收？',
  '2026-12-10': '客户说想加个 AI 功能，该先问什么？',
  '2026-12-11': '让用户早点试，看看哪一步最难',
  '2026-12-12': 'AI 写完了代码，为什么还不能上线？',
  '2026-12-14': '产品做得更快，怎么判断它有没有用？',
  '2026-12-15': '客服回得快，问题解决了吗？',
};

function episodeTitle(data, topic) {
  const chapter = data.chapters?.[0];
  const headline = chapter?.timing_mode && Object.hasOwn(issueTitles, data.week) && issueTitles[data.week];
  return data.title || headline || (chapter?.timing_mode !== 'estimated_source_segment' && topic) || 'AI 中文晨报';
}

function chapterMenu(data, course, lessons, index, prefix) {
  const heading = course ? '课程目录' : '本期章节';
  const unit = course ? '课' : '章';
  const entries = course
    ? lessons.map((lesson, i) => `<a data-lesson="${i}" href="${prefix}course/${lessonNumber(i)}"${i === index ? ' aria-current="page"' : ''}><span>${lessonNumber(i)}</span>${e(lessonTitle(lesson))}</a>`)
    : data.chapters.map((chapter, i) => {
      // Older issues used a channel name for every one of its videos.
      const title = chapter.timing_mode === 'estimated_source_segment' && chapter.subtitle ? chapter.subtitle : chapter.title;
      return `<button type="button" data-chapter-index="${i}"><span>${clock(chapter.start_seconds)}</span>${e(title)}</button>`;
    });
  return `<section class="track-index" aria-label="${heading}">
    <header class="index-heading">
      <h2><button type="button" data-index-toggle aria-expanded="true" aria-controls="track-chapters">${heading}</button></h2>
      <div class="transport-nav">
        <button type="button" data-skip="-1" aria-label="上一${unit}" title="上一${unit}"></button>
        <button type="button" data-skip="1" aria-label="下一${unit}" title="下一${unit}"></button>
      </div>
    </header>
    <nav id="track-chapters" aria-label="${course ? '选择课程' : '选择章节'}">${entries.join('') || '<p>这期节目没有分章。</p>'}</nav>
    ${!course && data.chapters.some(item => item.timing_mode === 'estimated_source_segment')
      ? '<p class="chapter-hint">章节起点为估算时间。想听某句话，可以直接点字幕。</p>' : ''}
  </section>`;
}

export function captionRows(lines, showSpeaker = false) {
  return lines.map((line, i) => `<button type="button" data-line="${i}" title="${e(line.speaker)} · 从 ${clock(line.start_seconds)} 播放">
    <span>${clock(line.start_seconds)}</span><span><span class="${showSpeaker ? 'caption-speaker' : 'listen-sr'}">${e(line.speaker)}　</span>${e(line.text)}</span>
  </button>`).join('');
}

export function captions(lines, measured, course, script, showSpeaker = false) {
  const hint = measured ? '字幕按录音时间对齐' : course ? '字幕时间为估算值' : '字幕和章节时间为估算值';
  const hasScript = lines.length || script;
  const empty = script
    ? '<div class="script-state"><p role="status" data-script-status>正在加载讲稿，可以先听音频。</p><button type="button" class="button" data-script-retry hidden>重新加载讲稿</button></div>'
    : '<p>暂时没有字幕，可以直接听音频。</p>';
  return `<section aria-label="字幕与讲稿" class="caption-section">
    <div class="caption-heading">
      <h2><button type="button" data-caption-toggle aria-expanded="true" aria-controls="caption-lines">边听边读</button></h2>
      <div class="caption-controls">
        ${hasScript ? '<button type="button" data-follow-line aria-controls="caption-lines">定位当前句</button>' : ''}
        <button type="button" data-caption-size="-1" aria-label="缩小字幕" title="缩小字幕">−</button>
        <button type="button" data-caption-size="1" aria-label="放大字幕" title="放大字幕">+</button>
      </div>
    </div>
    <div id="caption-lines" tabindex="0" role="region" aria-label="逐句讲稿" aria-describedby="caption-hint">
      ${lines.length ? captionRows(lines, showSpeaker) : empty}
    </div>
    <div id="caption-hint" class="caption-hint${measured ? ' listen-sr' : ''}">${hasScript ? hint + '。点击句子即可跳转。' : ''}</div>
  </section>`;
}

export function editionView({ course, data, index, library }) {
  if (course) return `<select data-course aria-label="选择课程，共 ${library.lessons.length} 课">
    ${library.lessons.map((item, i) => `<option value="${lessonNumber(i)}" aria-label="第 ${i + 1} 课　${e(lessonTitle(item))}"${i === index ? ' selected' : ''}>第 ${i + 1} 课</option>`).join('')}
  </select>`;
  const dates = library.episodes.map(row => row.date);
  if (!dates.includes(data.week)) dates.unshift(data.week);
  const showYear = dates.some(date => date.slice(0, 4) !== dates[0].slice(0, 4));
  return `<select data-edition aria-label="选择节目日期，共 ${dates.length} 期">
    ${dates.map(date => {
      const [year, month, day] = date.split('-').map(Number);
      return `<option value="${e(date)}"${data.week === date ? ' selected' : ''}>${showYear ? year + ' 年 ' : ''}${month} 月 ${day} 日</option>`;
    }).join('')}
  </select>`;
}

export function playerView({ data, lines, course, index, library, prefix, urls, duration, topic }) {
  const title = course ? lessonTitle(data) : episodeTitle(data, topic);
  const label = course ? '第 ' + (index + 1) + ' 课' : data.week + ' 晨报';
  const measured = data.transcript_timing === 'measured_turns';
  return `<section class="current-track" aria-label="当前节目">
      ${urls.original ? '<span>试听重新配音的版本</span>' : ''}
      <h2 class="track-title">${e(title)}</h2>
      ${transport(urls.audio, label, duration)}
    </section>
    <div class="listening-layout">
      ${captions(lines, measured, course, urls.script)}
      ${chapterMenu(data, course, library.lessons, index, prefix)}
    </div>
    <div class="track-materials">
      ${course ? exercises(data) : sourceView(data)}
      <details class="source-notes">
        <summary>${course ? '课程资料' : '节目资料'}</summary>
        <div class="track-links">
          ${externalLink(urls.audio, '音频文件') + externalLink(urls.original, '原版音频') + externalLink(urls.script, '原始讲稿') + externalLink(urls.pdf, '幻灯片（PDF）') + externalLink(urls.deck, '幻灯片（PPTX）') + externalLink(urls.notes, course ? '原始摘要' : '原始简报')}
        </div>
        <p class="production-note">两位主播的声音由 AI 合成。${course && lessonGuide(data) ? '原始讲稿和摘要保留了录制时的课名。' : ''}</p>
        <h2>${course ? '本课摘要' : '完整简报'}</h2>
        <div class="source-reading" data-notes></div>
      </details>
    </div>`;
}
