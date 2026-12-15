import { assessChange } from './policy.js';

// All times are in the same simulated store month. No dependence on the visitor's timezone.
const slot = (day, hour) => day * 24 + hour;
export const clock = slot(12, 18);
export const dayLabel = time => `6 月 ${Math.floor(time / 24)} 日`;
export const hourLabel = time => `${time % 24}:00`;
export const dateLabel = time => `${dayLabel(time)} ${hourLabel(time)}`;

export const requests = [
  {
    id: '6102', label: '提前 24 小时', name: '小林', camera: '微单套机',
    message: '外拍推迟了，能改到 15 号下午两点吗？16 号同一时间也行。',
    pickup: slot(13, 18), changes: 0, options: [slot(15, 14), slot(16, 14)], stock: [1, 1]
  },
  {
    id: '6103', label: '同款约满', name: '阿南', camera: '全画幅相机',
    message: '拍摄场地还没布置好，想改到 16 号上午十点，没货就选 17 号上午十点。',
    pickup: slot(14, 10), changes: 0, options: [slot(16, 10), slot(17, 10)], stock: [0, 1]
  },
  {
    id: '6104', label: '只剩 18 小时', name: '小夏', camera: '运动相机',
    message: '航班晚点，明天中午赶不到了。14 号或者 15 号中午取可以吗？',
    pickup: slot(13, 12), changes: 0, options: [slot(14, 12), slot(15, 12)], stock: [1, 1]
  },
  {
    id: '6105', label: '已改过一次', name: '阿舟', camera: '旁轴相机',
    message: '我已经改过一次时间了，能再往后推吗？17 号下午三点最好，18 号同一时间也可以。',
    pickup: slot(15, 15), changes: 1, options: [slot(17, 15), slot(18, 15)], stock: [1, 1]
  }
];

export function begin(request) {
  return {
    request, choice: 0, stock: [...request.stock],
    booking: { pickup: request.pickup, changes: request.changes },
    event: 'start', closed: false
  };
}

export function check(state) {
  return assessChange({
    hours: state.booking.pickup - clock,
    changes: state.booking.changes,
    inStock: state.stock[state.choice] > 0
  });
}

// Each transition creates a new snapshot. An action from a finished request cannot write twice.
export function advance(state, event, choice) {
  if (state.closed) return state;
  if (event === 'choose') {
    if (!Number.isInteger(choice) || !state.request.options[choice] || choice === state.choice) return state;
    return { ...state, choice, event };
  }
  const ready = check(state) === 'ready';
  if (!ready) return event === 'handoff' ? { ...state, event, closed: true } : state;
  if (event === 'decline') return { ...state, event, closed: true };
  if (event !== 'confirm' && event !== 'race') return state;

  // A different reservation can take the last unit after review but before the write.
  const stock = [...state.stock];
  if (event === 'race') stock[state.choice] = 0;
  const latest = { ...state, stock, event };
  if (check(latest) !== 'ready') return latest;

  stock[state.choice]--;
  const pickup = state.request.options[state.choice];
  return { ...latest, booking: { pickup, changes: state.booking.changes + 1 }, closed: true };
}
