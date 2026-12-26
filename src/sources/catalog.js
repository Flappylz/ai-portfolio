// Data in the public snapshots is editorial content. Keep it out of markup and paths.
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const weekPattern = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;
const mediaPattern = /^\/digest\/([^/]+)\/(?:podcast\.mp3|(?:digest|script|summary)\.md|deck\.pdf|deck\.pptx)$/;

function isIssueDate(value) {
  if (typeof value !== 'string') return false;
  if (weekPattern.test(value)) return true;
  if (!datePattern.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}

export function fileUrl(path, origin) {
  const match = typeof path === 'string' && mediaPattern.exec(path);
  if (!match || !isIssueDate(match[1])) return '';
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

// Keep only the fields used by the player. The overview may contain other feeds.
const episodeFields = [
  'week', 'title', 'podcast', 'audio_duration', 'duration', 'script', 'digest', 'summary', 'deck', 'pdf',
  'chapters', 'transcript', 'transcript_timing', 'items', 'sources', 'statuses', 'window', 'local_review',
];

export function catalogue(data) {
  if (!isIssueDate(data?.week) || !data.podcast) throw new Error('晨报目录暂时不可用。');
  const current = Object.fromEntries(episodeFields.filter(key => Object.hasOwn(data, key)).map(key => [key, data[key]]));
  const archive = Array.isArray(data.episodes) ? data.episodes : [];
  const dates = new Set(archive.map(row => row?.date).filter(isIssueDate));
  return { current, episodes: [...dates].map(date => ({ date })) };
}

export function selection(route, library) {
  const [mode, value, ...extra] = route.replace(/^\/+|\/+$/g, '').split('/');
  if (!extra.length && (!mode || mode === 'daily')) {
    if (!value || value === library.current.week) return { item: library.current };
    if (library.episodes.some(episode => episode.date === value)) return { date: value };
  }
  throw new Error('没有找到这期节目。');
}

// Some early broadcasts only have a script. Estimate boundaries from dialogue length.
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
