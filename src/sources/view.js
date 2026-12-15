import { escape as e, clock, transport } from './transport.js';
import { externalUrl, lessonNumber } from './catalog.js';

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

export function notesView(text) {
  return text.split(/\r?\n/).map(line => {
    const value = line.trim().replaceAll('**', '');
    if (!value || value.startsWith('# ') || value === '---') return '';
    if (/^#{2,5} /.test(value)) return `<h3>${prose(value.replace(/^#+ /, ''))}</h3>`;
    if (/^\|[- :|]+\|$/.test(value)) return '';
    return `<p>${prose(value.replace(/^- /, '').replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' · '))}</p>`;
  }).join('');
}

const statuses = { ok: '读取成功', deferred: '暂停采集', watchlist_only: '观察中', error: '读取失败' };
function sourceView(episode) {
  const items = episode.items || [];
  const history = episode.statuses || [];
  const names = new Map((episode.sources || []).map(source => [source.id, source.name]));
  return `<details class="source-panel">
    <summary>原始来源 <small>${items.length} 条</small></summary>
    ${history.length ? `<details class="source-coverage">
      <summary>采集范围与频道状态</summary>
      <p>${e(episode.window?.from)} 至 ${e(episode.window?.to)} · 成功读取 ${history.filter(row => row.status === 'ok').length} 个频道，收录 ${items.length} 条更新。</p>
      <ul>${history.map(row => `<li>${e(names.get(row.source_id) || row.source_id)} <span>${statuses[row.status] || '未读取'}</span></li>`).join('')}</ul>
    </details>` : ''}
    <ol class="source-list">${items.map(item => {
      const href = externalUrl(item.url);
      return `<li>
        <div><span>${e(item.source_name)}</span><span>${e(item.platform === 'bilibili' ? '哔哩哔哩' : item.platform === 'youtube' ? 'YouTube' : item.platform)}</span></div>
        <h3>${externalLink(href, item.title, 'source-title') || e(item.title)}</h3>
        ${item.summary ? `<p>${e(item.summary)}</p>` : ''}
      </li>`;
    }).join('')}</ol>
    ${items.length ? '' : '<p>本期没有收录新条目。</p>'}
  </details>`;
}

function exercises(lesson) {
  return `<details class="source-panel"><summary>本课练习</summary>
    <div class="source-reading">
      <h3>学习目标</h3><p>${e(lesson.objective)}</p>
      <h3>动手试试</h3><p>${e(lesson.action)}</p>
      <h3>完成标准</h3><p>${e(lesson.acceptance)}</p>
    </div>
  </details>`;
}

function chapterMenu(data, course, lessons, index, prefix) {
  const heading = course ? '课程目录' : '本期章节';
  const unit = course ? '课' : '章';
  const entries = course
    ? lessons.map((lesson, i) => `<a data-lesson="${i}" href="${prefix}course/${lessonNumber(i)}"${i === index ? ' aria-current="page"' : ''}><span>${lessonNumber(i)}</span>${e(lesson.title)}</a>`)
    : data.chapters.map((chapter, i) => `<button type="button" data-chapter-index="${i}"><span>${clock(chapter.start_seconds)}</span>${e(chapter.title)}</button>`);
  return `<section class="track-index" aria-label="${heading}">
    <header class="index-heading">
      <h2><button type="button" data-index-toggle aria-expanded="true" aria-controls="track-chapters">${heading}</button></h2>
      <div class="transport-nav">
        <button type="button" data-skip="-1" aria-label="上一${unit}" title="上一${unit}"></button>
        <button type="button" data-skip="1" aria-label="下一${unit}" title="下一${unit}"></button>
      </div>
    </header>
    <nav id="track-chapters" aria-label="${course ? '选择课程' : '选择章节'}">${entries.join('') || '<p>本期没有章节标记。</p>'}</nav>
    ${!course && data.chapters.some(item => item.timing_mode === 'estimated_source_segment')
      ? '<p class="chapter-hint">章节起点为估算时间。</p>' : ''}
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
    ? '<div class="script-state"><p role="status" data-script-status>正在读取讲稿，可先播放音频。</p><button type="button" class="button" data-script-retry hidden>重试加载讲稿</button></div>'
    : '<p>本集暂无分句字幕，仍可收听音频。</p>';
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
    ${library.lessons.map((item, i) => `<option value="${lessonNumber(i)}" aria-label="第 ${i + 1} 课　${e(item.title)}"${i === index ? ' selected' : ''}>第 ${i + 1} 课</option>`).join('')}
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
  const title = course ? data.title : data.title || topic || 'AI 中文晨报';
  const label = course ? '第 ' + (index + 1) + ' 课' : data.week + ' 晨报';
  const measured = data.transcript_timing === 'measured_turns';
  return `<section class="current-track" aria-label="当前节目">
      ${urls.original ? '<span>本机重制试听</span>' : ''}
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
          ${externalLink(urls.audio, '音频文件') + externalLink(urls.original, '原版音频') + externalLink(urls.script, '讲稿原件') + externalLink(urls.pdf, '本期 PDF') + externalLink(urls.deck, '本期 PPTX') + externalLink(urls.notes, course ? '摘要原件' : '简报原件')}
        </div>
        ${course ? '' : '<p class="production-note">本期为 AI 合成双人播客。</p>'}
        <h2>${course ? '本课摘要' : '完整简报'}</h2>
        <div class="source-reading" data-notes></div>
      </details>
    </div>`;
}
