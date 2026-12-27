import { clock, escape as e, playhead } from './transport.js';
import { fileUrl } from './catalog.js';
import { episodeTitle } from './issue-copy.js';
import { recordings } from './recordings.js';
import { icon } from '../icons.js';

// Explicit art direction, independent of publication order. Future releases
// use the programme's studio artwork until their own sleeve is available.
const sleeves = [
  '12-22', '12-21', '12-20', '12-19', '12-18',
  '12-17', '12-16', '12-15', '12-14', '12-12',
  '12-11', '12-10', '12-09', '12-08', '12-07',
  '12-05', '12-03', '12-02', '12-01', '11-30',
].map(day => '2026-' + day);

export const magnifier = '<svg class="icon" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>';

export function art(date) {
  const index = sleeves.indexOf(date);
  if (index < 0) return '<span class="studio-cover" aria-hidden="true"></span>';
  return `<span class="studio-cover edition-art" aria-hidden="true" data-art-x="${index % 5}" data-art-y="${Math.floor(index / 5)}"></span>`;
}

export function dayLabel(date, year = false) {
  const [y, m, d] = String(date || '').split('-');
  if (!m) return '';
  const value = m.startsWith('W') ? `第 ${+m.slice(1)} 周` : `${+m} 月 ${+d} 日`;
  return (year ? y + ' 年 ' : '') + value;
}

export function entries(library) {
  const first = library.current;
  const dates = [...new Set([first.week, ...library.episodes.map(row => row.date)])];
  const year = dates.some(date => date.slice(0, 4) !== first.week.slice(0, 4));
  return dates.map(date => {
    const live = date === first.week;
    const current = live && episodeTitle(first, first.transcript_timing === 'measured_turns' && first.chapters?.[0]?.title, '');
    const summary = recordings[date];
    const duration = live && Number(first.audio_duration || first.duration);
    return { date, label: dayLabel(date, year),
      title: current || summary?.title || 'AI 中文晨报',
      duration: Number.isFinite(duration) && duration > 0 ? duration : summary?.seconds || 0 };
  });
}

export function matchesShow(row, term) {
  const compact = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const value = compact(term);
  const calendar = row.date.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  const formats = [row.title, row.date, row.label];
  if (calendar) {
    const [,y,m,d] = calendar;
    formats.push(`${y}${m}${d}`, `${+m}/${+d}`, `${m}/${d}`, `${+m}-${+d}`, `${+m}.${+d}`);
  }
  return formats.some(text => compact(text).includes(value));
}

export function playlistView(library, prefix, date) {
  const list = entries(library);
  return `<div class="library-head">
      <h2 id="library-title">节目单 <small data-filter-total aria-live="polite">${list.length} 期</small></h2>
      <button type="button" data-close-library aria-label="关闭节目单">${icon('close', 20)}</button>
    </div>
    <label class="library-search">${magnifier}<input type="search" autocomplete="off" data-filter-show placeholder="搜索标题或日期" aria-label="搜索节目标题或日期" maxlength="90"></label>
    <nav class="library-list" aria-label="晨报节目单">
      ${list.map(row => `<a data-issue="${e(row.date)}" href="${e(prefix + 'daily/' + row.date)}"${row.date === date ? ' aria-current="page"' : ''}>
        <span class="issue-sleeve">${art(row.date)}<progress hidden aria-label="收听进度"></progress></span>
        <span class="issue-info"><strong>${e(row.title)}</strong>
          <span class="issue-detail">${e(row.label)}${row.duration ? ' · ' + clock(row.duration) : ''}</span>
        </span>
      </a>`).join('')}
      <p class="library-empty" role="status" hidden>没有匹配的节目。<button type="button" class="text-link" data-clear-shows>清除搜索</button></p>
    </nav>`;
}

// One search, scroll position and list on both sides of the breakpoint.
// The phone sheet is modal so focus returns to the opener on Escape.
export function mountLibrary(host, prefix, origin) {
  const slot = host.querySelector('[data-library-slot]');
  const sheet = host.querySelector('dialog[data-library-dialog]');
  const open = host.querySelector('[data-open-library]');
  const list = host.querySelector('[data-show-library]');
  if (!list?.querySelector || !sheet?.showModal) return;
  let active, source, rows = [], field, scroller, links, total;
  function progress(index, time) {
    const { date, duration } = rows[index];
    const mark = links[index].querySelector('progress');
    const seconds = time ?? playhead(fileUrl(`/digest/${date}/podcast.mp3`, origin), duration);
    mark.hidden = !(seconds > 0 && seconds < duration);
    if (!mark.hidden) {
      mark.max = duration;
      mark.value = seconds;
      mark.setAttribute('aria-valuetext', `已听 ${clock(seconds)}，共 ${clock(duration)}`);
    }
  }
  const fitActive = force => {
    const item = links?.find(link => link.dataset.issue === active);
    if (!item || !scroller.clientHeight || item.hidden) return;
    const { top, bottom } = item.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    if (force || top < frame.top || bottom > frame.bottom) {
      scroller.scrollTop += top - frame.top - (frame.height - item.offsetHeight) / 2;
    }
  };
  function filter() {
    let matches = 0;
    links.forEach((link, i) => {
      link.hidden = !matchesShow(rows[i], field.value);
      if (!link.hidden) matches++;
    });
    list.querySelector('.library-empty').hidden = !!matches;
    total.textContent = field.value.trim() ? `匹配 ${matches} 期` : `${rows.length} 期`;
    scroller.scrollTop = 0;
    if (!field.value) fitActive();
  }
  function close() {
    if (sheet.open) sheet.close();
    if (list.parentElement !== slot) slot.append(list);
    open.setAttribute('aria-expanded', 'false');
  }
  sheet.onclose = () => { if (!sheet.open) close(); };
  sheet.onclick = event => {
    if (event.target !== sheet) return;
    const r = sheet.getBoundingClientRect();
    if (event.clientY < r.top || event.clientX < r.left || event.clientX > r.right || event.clientY > r.bottom) close();
  };
  open.onclick = () => {
    if (!source || sheet.open) return;
    sheet.append(list);
    sheet.showModal();
    open.setAttribute('aria-expanded', 'true');
    list.querySelector('[data-close-library]').focus({ preventScroll: true });
    fitActive();
  };
  const wide = window.matchMedia('(min-width: 1001px)');
  const layout = () => {
    if (wide.matches) { close(); fitActive(); }
  };
  wide.addEventListener('change', layout);
  function show(library, date) {
    active = date;
    open.hidden = slot.hidden = false;
    if (library !== source) {
      source = library;
      rows = entries(library);
      list.innerHTML = playlistView(library, prefix, date);
      links = [...list.querySelectorAll('[data-issue]')];
      field = list.querySelector('[data-filter-show]');
      scroller = list.querySelector('.library-list');
      open.querySelector('small').textContent = rows.length;
      open.setAttribute('aria-label', `打开节目单，共 ${rows.length} 期`);
      list.querySelector('[data-close-library]').onclick = close;
      list.querySelector('[data-clear-shows]').onclick = () => {
        field.value = '';
        filter();
        field.focus();
      };
      total = list.querySelector('[data-filter-total]');
      field.oninput = filter;
      field.onkeydown = event => {
        if (event.isComposing || event.key !== 'Enter') return;
        event.preventDefault();
        links.find(link => !link.hidden)?.click();
      };
      scroller.onclick = event => {
        const a = event.target.closest('[data-issue]');
        if (!a || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (a.dataset.issue === active && host.querySelector('[data-ai-sources-audio]')) event.preventDefault();
        close();
      };
    }
    for (const [index, link] of links.entries()) {
      progress(index);
      if (link.dataset.issue === date) {
        link.setAttribute('aria-current', 'page');
        if (link.hidden) { field.value = ''; filter(); }
      } else link.removeAttribute('aria-current');
    }
    fitActive();
  }
  function update(date, title, duration) {
    const index = rows.findIndex(row => row.date === date);
    if (index < 0 || !title || !Number.isFinite(duration) || duration <= 0) return;
    const row = rows[index];
    if (row.title === title && row.duration === duration) return;
    row.title = title;
    row.duration = duration;
    const info = links[index];
    info.querySelector('strong').textContent = title;
    info.querySelector('.issue-detail').textContent = row.label + ' · ' + clock(duration);
    if (field.value && !matchesShow(row, field.value)) { field.value = ''; filter(); }
    fitActive();
  }
  return {
    show, update,
    position(time) {
      const index = rows.findIndex(row => row.date === active);
      if (index >= 0) progress(index, time);
    },
    hide() { close(); open.hidden = slot.hidden = true; },
    destroy() { close(); wide.removeEventListener('change', layout); }
  };
}

// Preserve the original portfolio links and their event handlers. In the small
// player the same header opens from the app bar instead of taking two rows.
export function mountPortfolioMenu(host) {
  const header = host.ownerDocument?.querySelector('.portfolio-header');
  const bar = host.querySelector('.listen-bar .demo-crumbs');
  if (!bar || typeof header?.showPopover !== 'function') return;
  const trigger = host.ownerDocument.createElement('button');
  trigger.type = 'button';
  trigger.className = 'listen-menu';
  trigger.setAttribute('aria-label', '作品集导航');
  trigger.title = '作品集导航';
  trigger.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
  trigger.popoverTargetElement = header;
  const compact = window.matchMedia('(max-width: 760px)');
  function layout() {
    if (compact.matches) {
      header.popover = 'auto';
      header.classList.add('listen-navigation');
      bar.append(trigger);
    } else restore();
  }
  function restore() {
    if (header.matches(':popover-open')) header.hidePopover();
    header.classList.remove('listen-navigation');
    header.removeAttribute('popover');
    trigger.remove();
  }
  layout();
  compact.addEventListener('change', layout);
  return () => {
    compact.removeEventListener('change', layout);
    restore();
  };
}
