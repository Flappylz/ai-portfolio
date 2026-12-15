// Data in the public snapshots is editorial content. Keep it out of markup and paths.
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const mediaPattern = /^\/(?:digest\/\d{4}-(?:\d{2}-\d{2}|W\d{2})|learning\/[a-z0-9-]+\/chapter-\d{2,3})\/(?:podcast\.mp3|(?:digest|script|summary)\.md|deck\.pdf|deck\.pptx)$/;

export function fileUrl(path, origin) {
  if (typeof path !== 'string' || !mediaPattern.test(path)) return '';
  // The recordings changed length. Version both the media cache and the
  // playhead key, leaving archived paths and non-audio assets unchanged.
  return origin + path + (path.endsWith('/podcast.mp3') ? '?v=chat1' : '');
}
export function externalUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Show the title without a link. */ }
  return '';
}

export const lessonNumber = index => String(index + 1).padStart(2, '0');

export function catalogue(data) {
  if (!data?.week || !data?.podcast) throw new Error('晨报目录暂时不可用。');
  const episodes = (data.episodes || []).filter(item => datePattern.test(item.date));
  const lessons = data.pinned_playlist?.chapters || [];
  return { current: data, episodes, lessons };
}

export function selection(route, library) {
  const [mode, value, ...extra] = route.replace(/^\/|\/$/g, '').split('/');
  if (!extra.length && mode === 'course') {
    const index = value ? Number(value) - 1 : 0;
    if ((value && !/^\d{1,3}$/.test(value)) || !library.lessons[index]) {
      throw new Error('这节课暂时不可用。');
    }
    return { kind: 'course', index, item: library.lessons[index] };
  }
  if (!extra.length && (!mode || mode === 'daily')) {
    if (!value || value === library.current.week) return { kind: 'daily', item: library.current };
    if (datePattern.test(value) && library.episodes.some(episode => episode.date === value)) {
      return { kind: 'daily', date: value };
    }
  }
  throw new Error('没有找到这期节目。');
}

// Older lessons have a script but no measured timing. Estimate boundaries from dialogue length.
export function estimateLines(script, duration) {
  const turns = String(script).split(/\r?\n/)
    .map(line => line.trim().match(/^(林岚|周行|主持人|分析师)\s*[：:]\s*(.+)$/))
    .filter(Boolean);
  const sum = turns.reduce((n, turn) => n + turn[2].length, 0);
  let cursor = 0;
  return turns.map(([, speaker, text]) => {
    const start = cursor;
    cursor += text.length;
    return { speaker, text, start_seconds: duration * start / sum, end_seconds: duration * cursor / sum };
  });
}

export function currentIndex(items, time) {
  return items.findLastIndex(item => +item.start_seconds <= time + 0.001);
}
