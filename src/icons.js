// A single stroke weight and view box keeps actions legible across the demos.
const paths = {
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7 7-7-7 7-7',
  up: 'M12 20V4m-7 7 7-7 7 7',
  open: 'M5 19 19 5M6 5h13v13',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  wave: 'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  mail: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 6l9 7 9-7',
  copy: 'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5a2 2 0 0 0-2 2v8q0 2 2 2',
  check: 'm4 12 5 5L20 6',
  close: 'M5 5l14 14M5 19 19 5',
  refresh: 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  chat: 'M20.5 11a8.5 8.5 0 0 1-8.5 8.5q-2 0-4-.85L3 20l1.4-5A8.5 8.5 0 1 1 20.5 11Z',
  call: 'M4 3h4l2 5-3 2a17 17 0 0 0 7 7l2-3 5 2v4q0 2-3 1.3A20 20 0 0 1 2.7 6Q2 3 4 3Z',
  mic: 'M9 6a3 3 0 1 1 6 0v5a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0m-7 7v3',
  mute: 'M9 6a3 3 0 1 1 6 0v5M5 11a7 7 0 0 0 12 5m-5 2v3M3 3l18 18',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  speaker: 'M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  play: 'M6 4q0-1 1-.5l13 8q1 .5 0 1l-13 8q-1 .5-1-.5Z',
  layers: 'm12 3 10 5-10 5L2 8 12 3Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14',
  list: 'M4 5h.1m4 0H20M4 12h.1m4 0H20M4 19h.1m4 0H20',
  scan: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M2 12h20',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
};

export function icon(name, size = 18) {
  return `<svg class="icon icon-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="${paths[name]}"/></svg>`;
}

export function mark() {
  return '<svg class="brand-mark" width="34" height="34" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path fill="#2857ed" d="M1 13 35 2 23 34 15 22 10 28 10 19Z"/><path fill="#152d68" d="M10 19 35 2 15 22 10 28Z"/><path fill="#52bcca" d="M1 13 35 2 10 19Z"/><path fill="#ff8154" d="M15 22 23 34 11 30Z"/></svg>';
}
