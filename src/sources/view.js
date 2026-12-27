import { escape as e, clock, transport } from './transport.js';
import { art, dayLabel, magnifier } from './library.js';
import { searchView } from './finder.js';
import { soundline } from './soundline.js';
import { icon } from '../icons.js';
import { currentIndex, externalUrl } from './catalog.js';
import { episodeTitle, excerptStart, issueGuide } from './issue-copy.js';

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

// Apply only to the production note, never to a quoted passage about HTTP
// or an original source. The plain Markdown download remains verbatim.
function readerNote(line) {
  return line
    .replace(/^## 采集说明$/, '## 资料范围与制作说明')
    .replace(/OpenAI 摘要接口返回 HTTP 429，(?:改)?由 Codex 编写，双人声音由 AI 合成。/, '本期讲稿由 Codex 编写，两位主播的声音由 AI 合成。')
    .replace('另有 3 个 B 站候选账号缺少 UID，8 个公众号未接入。', '本期未收录另外 3 个 B 站账号和 8 个公众号的内容。')
    .replace('9 个 YouTube 频道和 3 个 B 站账号均读取成功，失败源为 0。', '本期查看了 9 个 YouTube 频道和 3 个 B 站账号。')
    .replace('B 站通过公开 RSS 获取投稿，', 'B 站的公开投稿中，')
    .replace('B 站通过公开 RSS 读取，', 'B 站的公开投稿中，')
    .replace('均通过公开 RSS 读取。', '的投稿来自公开订阅。')
    .replace('的公开 RSS 在窗口内均未检出投稿', '的公开订阅中，这段时间都没有查到新投稿')
    .replace('在本期窗口内未检出投稿', '在这段时间没有查到新投稿')
    .replace('在窗口内没有检出投稿', '在这段时间没有查到新投稿')
    .replace('在窗口内未检出新投稿', '在这段时间没有查到新投稿')
    .replace('未检出投稿', '没有查到新投稿');
}

export function notesView(text, data) {
  const rows = text.split(/\r?\n/);
  // A re-recorded episode can have different chapter times than its original brief.
  const chapters = new Map((data?.chapters || []).filter(chapter =>
    chapter.timing_mode === 'measured_turns' && Number.isFinite(chapter.start_seconds) && chapter.start_seconds >= 0)
    .map(chapter => [chapter.title, chapter.start_seconds]));
  let retimed = false;
  let productionNote = false;
  const archived = !!issueGuide(data?.week);
  const body = rows.map(line => {
    const plain = line.trim().replaceAll('**', '').replace(/^\*(.+)\*$/, '$1');
    if (/^## /.test(plain)) productionNote = plain === '## 采集说明';
    const value = productionNote ? readerNote(plain) : archived ? briefLabels(plain) : plain;
    if (!value || value.startsWith('# ') || value === '---') return '';
    const marker = /^(?:-|#{2,5})\s+(\d+:\d\d)\s+(.+)$/.exec(value);
    if (marker && chapters.has(marker[2])) {
      const start = chapters.get(marker[2]);
      const time = clock(start);
      retimed ||= marker[1] !== time;
      const button = `<button type="button" data-note-start="${start}" aria-label="从 ${time} 播放，${e(marker[2])}">
        ${icon('play', 13)}<span>${time}　${e(marker[2])}</span>
      </button>`;
      return value.startsWith('#') ? `<h3>${button}</h3>` : button;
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
    <ol class="source-list">${items.map((item, index) => {
      const href = externalUrl(item.url);
      return `<li data-source-index="${index}" tabindex="-1">
        <div><span>${e(item.source_name)}</span><span>${e(item.platform === 'bilibili' ? '哔哩哔哩' : item.platform === 'youtube' ? 'YouTube' : item.platform)}</span></div>
        <h3>${externalLink(href, item.title, 'source-title') || e(item.title)}</h3>
        ${item.summary && !editorialReminder.test(String(item.summary).trim()) ? `<p>${e(item.summary)}</p>` : ''}
      </li>`;
    }).join('')}</ol>
    ${history.length ? `<details class="source-coverage">
      <summary>本期查看了哪些频道？</summary>
      <p>${episode.window?.from && episode.window?.to ? e(episode.window.from) + ' 至 ' + e(episode.window.to) + '，' : ''}系统读取了 ${history.filter(row => row.status === 'ok').length} 个频道的更新，本期共收录 ${items.length} 条视频。</p>
      <ul>${history.map(row => `<li>${e(names.get(row.source_id) || row.source_id)} <span>${statuses[row.status] || '未查看'}</span></li>`).join('')}</ul>
    </details>` : ''}
    ${items.length ? '' : '<p>本期没有提供来源链接。</p>'}
  </details>`;
}

function readingView(data, lines, duration, hasNotes) {
  const notes = hasNotes ? '<div class="source-reading" data-notes></div>' : '';
  const guide = issueGuide(data.week);
  const start = data.transcript_timing === 'measured_turns' ? excerptStart(guide, lines, duration) : null;
  if (start == null) return notes ? `<h2>完整简报</h2>${notes}` : '';
  return `<div class="source-reading">
      <h2>本期导读</h2>
      <p>${e(guide.intro)}</p>
      <button class="button" type="button" data-issue-excerpt="${start}">从 ${clock(start)} 听这段对话</button>
    </div>
    ${notes ? `<details class="source-archive">
      <summary>阅读当期简报全文和引用</summary>
      ${notes}
    </details>` : ''}`;
}

function chapterMenu(data) {
  const entries = data.chapters.map((chapter, i) => {
    // Older issues used a channel name for every one of its videos.
    const title = chapter.timing_mode === 'estimated_source_segment' && chapter.subtitle ? chapter.subtitle : chapter.title;
    return `<button type="button" data-chapter-index="${i}"><span>${clock(chapter.start_seconds)}</span>${e(title)}</button>`;
  });
  return `<section class="track-index" aria-label="本期章节">
    <header class="index-heading">
      <h2><button type="button" data-index-toggle aria-expanded="true" aria-controls="track-chapters">
        本期章节 <small>${entries.length} 章 · <span data-index-action>收起</span></small>
      </button></h2>
    </header>
    <nav id="track-chapters" aria-label="选择章节">${entries.join('') || '<p>这期节目没有分章。</p>'}</nav>
    ${data.chapters.some(item => item.timing_mode === 'estimated_source_segment')
      ? '<p class="chapter-hint">章节起点为估算时间。想听某句话，可以直接点字幕。</p>' : ''}
  </section>`;
}

// A chapter's channel list is not evidence of a citation by a specific speaker.
// Link only unambiguous matches and label the scope of each shortcut.
function sourceShortcut(line, data) {
  if (!data?.items?.length) return '';
  const { items, chapters } = data;
  const matches = items.flatMap((item, index) => {
    const match = line.source_url ? line.source_url === item.url :
      line.item_id != null ? line.item_id === item.id :
      line.source_id != null && line.source_id === item.source_id;
    return match ? [index] : [];
  });
  let targets = matches.length === 1 ? matches : [];
  let scope = '本句';
  if (!targets.length && data.transcript_timing === 'measured_turns') {
    const chapter = chapters[currentIndex(chapters, line.start_seconds)];
    if (chapter?.timing_mode === 'measured_turns' && chapter.subtitle && line.start_seconds < chapter.end_seconds) {
      const normalize = name => String(name || '').replaceAll('’', "'").trim();
      const channels = String(chapter.subtitle).split('、').map(normalize).filter(Boolean);
      for (const channel of channels) {
        const ids = items.flatMap((item, i) => normalize(item.source_name) === channel ? [i] : []);
        if (ids.length === 1) targets.push(ids[0]);
      }
      scope = '本章';
    }
  }
  // Issue-wide links appear once in the index, never on every line.
  if (!targets.length) return '';
  const label = scope + '来源';
  return `<button type="button" data-line-source="${targets.join(',')}" aria-label="${clock(line.start_seconds)}，查看${label}">${label}</button>`;
}

export function captionRows(lines, showSpeaker = false, data) {
  return lines.map((line, i) => {
    const name = showSpeaker && line.speaker ? `<span class="caption-speaker">${e(line.speaker)}</span>` : '';
    const play = `<button type="button" data-line="${i}" title="${line.speaker ? e(line.speaker) + ' · ' : ''}从 ${clock(line.start_seconds)} 播放">
      <span class="cue-stamp">${clock(line.start_seconds)}${name}</span><span data-cue-text>${e(line.text)}</span>
    </button>`;
    const shortcut = sourceShortcut(line, data);
    if (shortcut) return `<div class="caption-entry">${play}${shortcut}</div>`;
    return data?.items?.length ? `<div class="cue-row">${play}</div>` : play;
  }).join('');
}

export function captions(lines, measured, { script, showSpeaker = false, data } = {}) {
  const hint = measured ? '字幕按录音时间对齐' : '字幕时间为估算值';
  const hasScript = lines.length || script;
  const empty = script
    ? '<div class="script-state"><p role="status" data-script-status>正在加载讲稿，可以先听音频。</p><button type="button" class="button" data-script-retry hidden>重新加载讲稿</button></div>'
    : '<p>暂时没有字幕，可以直接听音频。</p>';
  return `<section aria-label="字幕与讲稿" class="caption-section">
    <div class="caption-heading" id="reading-controls">
      <h2><button type="button" data-caption-toggle aria-expanded="true" aria-controls="caption-lines">边听边读</button></h2>
      <div class="caption-controls">
        <span class="cue-tools">
          ${hasScript ? `<button type="button" data-find-text aria-label="搜索讲稿" title="搜索讲稿" aria-expanded="false">${magnifier}</button>` : ''}
          ${hasScript ? '<button type="button" title="定位当前句" data-follow-line aria-controls="caption-lines">定位当前句</button>' : ''}
        </span>
        <output data-size-label aria-live="polite"></output>
        <button type="button" data-caption-size="-1" aria-label="缩小字幕" title="缩小字幕">−</button>
        <button type="button" data-caption-size="1" aria-label="放大字幕" title="放大字幕">+</button>
      </div>
    </div>
    ${hasScript ? searchView() : ''}
    <div id="caption-hint" class="caption-hint${measured ? ' listen-sr' : ''}">${hasScript ? `<span${measured ? ' class="listen-sr"' : ''}>${hint}。</span>点一句字幕，从这里开始听。` : ''}</div>
    <div id="caption-lines" tabindex="0" role="region" aria-label="逐句讲稿" aria-describedby="caption-hint">
      ${lines.length ? captionRows(lines, showSpeaker, data) : empty}
    </div>
  </section>`;
}

export function editionView({ data, library }) {
  const dates = library.episodes.map(row => row.date);
  const latest = library.current?.week;
  if (latest && !dates.includes(latest)) dates.unshift(latest);
  if (!dates.includes(data.week)) dates.unshift(data.week);
  const showYear = dates.some(date => date.slice(0, 4) !== dates[0].slice(0, 4));
  return `<label><span class="listen-sr">节目日期</span><select data-edition aria-label="选择节目日期，共 ${dates.length} 期">
    ${dates.map(date => {
      const [year, month, day] = date.split('-');
      const label = month.startsWith('W') ? `第 ${Number(month.slice(1))} 周` : `${Number(month)} 月 ${Number(day)} 日`;
      return `<option value="${e(date)}"${data.week === date ? ' selected' : ''}>${showYear ? e(year) + ' 年 ' : ''}${label}</option>`;
    }).join('')}
  </select></label>`;
}

// The programme illustration also identifies custom recordings.
export const studioCover = art();

export function playerView({ data, lines, urls, duration, topic }) {
  const title = episodeTitle(data, topic);
  const label = (data.week || '') + ' 晨报';
  const speakers = [...new Set(lines.map(line => line.speaker).filter(Boolean))].slice(0, 2).join('、');
  const measured = data.transcript_timing === 'measured_turns' && lines.length > 0;
  const details = [
    data.chapters.length && `<button type="button" data-show-chapters aria-controls="track-chapters" aria-label="查看本期章节，共 ${data.chapters.length} 章">${icon('list', 15)}<span class="tab-long">${data.chapters.length} 个章节</span><span class="tab-short">章节<small>${data.chapters.length}</small></span></button>`,
    data.items?.length && `<button type="button" data-show-sources aria-label="查看原始来源，共 ${data.items.length} 条">${icon('book', 15)}<span class="tab-long">${data.items.length} 条来源</span><span class="tab-short">来源<small>${data.items.length}</small></span></button>`,
  ].filter(Boolean).join('');
  const graph = soundline(data.week, urls.audio, duration, data.chapters);
  return `<div class="daily-reader" data-reading="transcript">
    <div class="track-dock">
    <section class="current-track" aria-label="当前节目">
      ${art(data.week)}
      <div class="track-copy">
        <p class="track-meta">
          <span>${e(dayLabel(data.week))}${speakers ? ' · ' + e(speakers) : ''}${urls.original ? ' · 试听重新配音的版本' : ''}</span>
        </p>
        <h2 class="track-title">${e(title)}</h2>
      </div>
      ${transport(urls.audio, label, duration, '', data.chapters.length > 0, graph)}
    </section>
    <div class="track-shortcuts" role="group" aria-label="本期内容">
      <button type="button" data-read-text aria-pressed="true">讲稿</button>
      ${details}
      <button type="button" data-read-notes aria-pressed="false">${urls.notes ? '简报' : '文件'}</button>
      <span class="reader-tools" hidden>
        <button type="button" data-read-size aria-label="调整讲稿字号" aria-controls="reading-controls" aria-expanded="false">Aa</button>
      </span>
    </div>
    </div>
    <div class="listening-layout">
      <div class="episode-sidebar">
        ${chapterMenu(data)}
        ${sourceView(data)}
      </div>
      ${captions(lines, measured, { script: urls.script, showSpeaker: true, data })}
      ${data.items?.length ? '<button type="button" data-playing-source hidden>本期来源</button>' : ''}
    </div>
    <div class="track-materials">
      <details class="source-notes">
        <summary>节目资料</summary>
        <div class="track-links">
          ${externalLink(urls.audio, '音频文件') + externalLink(urls.original, '原版音频') + externalLink(urls.script, '原始讲稿') + externalLink(urls.pdf, '幻灯片（PDF）') + externalLink(urls.deck, '幻灯片（PPTX）') + externalLink(urls.notes, '原始简报')}
        </div>
        <p class="production-note">两位主播的声音由 AI 合成。</p>
        ${readingView(data, lines, duration, !!urls.notes)}
      </details>
    </div>
  </div>`;
}
