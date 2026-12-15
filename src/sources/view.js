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
  return `<section class="source-reading">
    <h2>原始来源 <small>${items.length} 条</small></h2>
    <details class="source-coverage">
      <summary>查看采集范围与频道状态</summary>
      <p>${e(episode.window?.from)} 至 ${e(episode.window?.to)} · 成功读取 ${history.filter(row => row.status === 'ok').length} 个频道，收录 ${items.length} 条更新。</p>
      <ul>${history.map(row => `<li>${e(names.get(row.source_id) || row.source_id)} <span>${statuses[row.status] || '未读取'}</span></li>`).join('')}</ul>
    </details>
    <ol class="source-list">${items.map(item => {
      const href = externalUrl(item.url);
      return `<li>
        <div><span>${e(item.source_name)}</span><span>${e(item.platform === 'bilibili' ? '哔哩哔哩' : item.platform === 'youtube' ? 'YouTube' : item.platform)}</span></div>
        <h3>${externalLink(href, item.title, 'source-title') || e(item.title)}</h3>
        ${item.summary ? `<p>${e(item.summary)}</p>` : ''}
      </li>`;
    }).join('')}</ol>
  </section>`;
}

function exercises(lesson) {
  return `<section class="source-reading"><h2>本课练习</h2>
    <h3>动手试试</h3><p>${e(lesson.action)}</p>
    <h3>完成标准</h3><p>${e(lesson.acceptance)}</p></section>`;
}

function chapterMenu(data, course, lessons, index, prefix) {
  if (course) return `<aside class="track-index" aria-label="课程目录">
    <h2>课程目录 <small>${lessons.length} 课</small></h2>
    <nav aria-label="选择课程">${lessons.map((lesson, i) => `<a data-lesson="${i}" href="${prefix}course/${lessonNumber(i)}"${i === index ? ' aria-current="page"' : ''}><span>${lessonNumber(i)}</span>${e(lesson.title)}</a>`).join('')}</nav>
  </aside>`;
  return `<aside class="track-index" aria-label="本期章节">
    <h2>本期章节 <small>${data.chapters.length} 章</small></h2>
    <div>${data.chapters.map((chapter, i) => `<button type="button" data-chapter-index="${i}"><span>${clock(chapter.start_seconds)}</span>${e(chapter.title)}</button>`).join('')}</div>
  </aside>`;
}

function captions(lines, measured) {
  return `<section aria-label="字幕与讲稿" class="caption-section">
    <div class="caption-heading">
      <h2>边听边读</h2>
      <div class="caption-controls">
        <button type="button" data-caption-size="-1" aria-label="缩小字幕">小</button>
        <button type="button" data-caption-size="1" aria-label="放大字幕">大</button>
        <button type="button" data-caption-toggle aria-expanded="true" aria-controls="caption-lines">收起字幕</button>
      </div>
    </div>
    <div id="caption-lines" tabindex="0" role="region" aria-label="逐句讲稿">
      ${lines.map((line, i) => `<button type="button" data-line="${i}"><span>${e(line.speaker)} · ${clock(line.start_seconds)}</span>${e(line.text)}</button>`).join('') || '<p>本集暂无分句字幕。</p>'}
    </div>
    <div class="caption-hint">${lines.length ? `<span>${measured ? '字幕按录音时间对齐' : '字幕和章节时间为估算值'}，点击句子即可跳转。</span>
      <button type="button" data-follow-line aria-controls="caption-lines">定位当前句</button>` : ''}</div>
  </section>`;
}

export function playerView({ data, lines, course, index, library, prefix, urls, duration, topic }) {
  const { episodes, lessons } = library;
  const title = course ? data.title : topic || '中文晨报';
  const label = course ? '第 ' + (index + 1) + ' 课' : data.week;
  const summary = course ? data.objective : `${data.items.length} 条更新 · 双人 AI 合成播客`;
  const select = course
    ? `<label>第 ${index + 1} 课，共 ${lessons.length} 课</label>`
    : `<label>按日期收听 <select data-edition aria-label="选择节目日期">${episodes.map(row =>
      `<option value="${row.date}"${data.week === row.date ? ' selected' : ''}>${row.date}</option>`).join('')}</select></label>
      <span>共 ${episodes.length} 期</span>`;
  return `<div class="listening-layout">
    <section class="current-track" aria-label="当前节目">
      <div class="edition-picker">${select}</div>
      <h2 class="track-title">${e(title)}</h2>
      <p class="track-summary">${urls.original ? '本机重制试听 · ' : ''}${e(summary)}</p>
      ${transport(urls.audio, label, duration)}
      <div class="transport-nav">
        <button type="button" data-skip="-1">上一${course ? '课' : '章'}</button>
        <button type="button" data-skip="1">下一${course ? '课' : '章'}</button>
        ${externalLink(urls.audio, '音频文件')}
      </div>
      ${captions(lines, data.transcript_timing === 'measured_turns')}
    </section>
    ${chapterMenu(data, course, lessons, index, prefix)}
  </div>
  <div class="track-materials" aria-label="配套资料">
    <details class="source-notes"><summary>${course ? '本课摘要' : '阅读完整简报'}</summary><div class="source-reading" data-notes></div></details>
    <div class="track-links">${externalLink(urls.original, '原版音频') + externalLink(urls.script, '讲稿原件') + externalLink(urls.pdf, '本期 PDF') + externalLink(urls.deck, '本期 PPTX') + externalLink(urls.notes, course ? '摘要原件' : '简报原件')}</div>
  </div>
  ${course ? exercises(data) : sourceView(data)}`;
}
