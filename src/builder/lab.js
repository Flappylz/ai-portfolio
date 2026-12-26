import { documents, metrics, requests, searches } from './data.js';
export { cache } from './data.js';

const notes = new Map(documents.map(note => [note.id, note]));

export function lookup(method, filtered, index) {
  const column = method * 2 + Number(filtered);
  const { gold, top5 } = searches[index];
  const results = top5[column].map(id => notes.get(id));
  const hits = searches.filter(row => row.top5[column].includes(row.gold)).length;
  return { results, gold: notes.get(gold), hits, rank: top5[column].indexOf(gold) + 1 };
}

// A decision is valid only for the version that was actually reviewed.
export function permission(file, version, approvedVersion) {
  if (file !== 0) return 'blocked';
  if (approvedVersion == null) return 'pending';
  return approvedVersion === version ? 'allowed' : 'stale';
}

// A single synthetic user. Each deliberate new request gets a fresh key.
// The two retry experiments always replay the first request.
export function save(items, key, title) {
  const item = items.find(row => row.key === key);
  if (item) return { items, status: item.title === title ? 'replayed' : 'conflict' };
  return { items: [...items, { id: items.length + 1, key, title }], status: 'created' };
}

export function createBoard() {
  return save([], 'K1', requests[0].title);
}

export function applySave(board, action) {
  const first = board.items[0];
  if (action === 'retry') return save(board.items, first.key, first.title);
  if (action === 'rename') return save(board.items, first.key, '核验两笔金额');
  if (action === 'new') return save(board.items, 'K' + (board.items.length + 1), first.title);
  return board;
}

export function replay(n = requests.length) {
  const slice = requests.slice(0, n);
  let items = [];
  let replays = 0;
  // Re-run the interactive save rule on the original inputs. The archived
  // task number and outcome are checked by tests, never used as inputs.
  for (const { key, title } of slice) {
    const result = save(items, key, title);
    if (result.status === 'replayed') replays += 1;
    items = result.items;
  }
  return { before: slice.length, after: items.length, replays };
}

export function estimate(volume) {
  return metrics.map(row => ({ ...row, cost: (row.usd * volume).toFixed(2) }));
}
