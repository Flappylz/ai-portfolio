// All service symbols share the same 32px drawing grid and folded colour accent.
const drawings = {
  account: [
    'M5 13h22L16 5 5 13Zm3 3v8m5-8v8m6-8v8m5-8v8M5 27h22',
    'M15 9.5h2M4 27h24',
  ],
  transfer: ['M4 11h22l-6-6M28 21H6l6 6', 'M4 11h22l-6-6'],
  bills: [
    'M7 4h18v24l-4-2.7-5 2.7-5-2.7L7 28ZM12 21h8',
    'm12 9 4 4 4-4m-4 4v5m-4-4h8',
  ],
  credit: [
    'M4 10q0-3 3-3h18q3 0 3 3v12q0 3-3 3H7q-3 0-3-3ZM4 13h24',
    'M8 20h5m9-2v2m3-3v4',
  ],
  repay: [
    'M4 13V9q0-3 3-3h18q3 0 3 3v13q0 3-3 3h-8M4 11h24',
    'M17 18H9a5 5 0 0 0 0 10h1m2-15-5 5 5 5',
  ],
  lock: ['M7 14h18v13H7zM10 14V9a6 6 0 0 1 12 0v5', 'M16 19v4'],
  unlock: ['M7 14h18v13H7zM10 14V9a6 6 0 0 1 12 0', 'm12 21 3 3 6-6'],
  pay: [
    'M4 16 16 5l12 11m-20-3v12q0 2 2 2h12q2 0 2-2V13M21 6h3v5',
    'm17 12-5 7h4l-1 5 6-8h-5z',
  ],
  phone: [
    'M10 3h12q2 0 2 2v22q0 2-2 2H10q-2 0-2-2V5q0-2 2-2Zm4 4h4m-3 18h2',
    'm13 12 3 3 3-3m-3 3v6m-3-5h6m-6 3h6',
  ],
  limits: [
    'M5 23a13 13 0 1 1 22 0M10 25h12M7 17h1m2-7 1 1m5-4v1m8 9h1',
    'm16 18 6-8m-4 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  ],
  records: [
    'M7 6h18v16q0 5-5 5H8m-1-6V6m13 21q-4 0-4-5H3q0 5 5 5M11 11h6m-6 5h3',
    'm17 16 3 3 7-8',
  ],
  safe: [
    'M16 3 5 7v9c0 6 6 11 11 13 5-2 11-7 11-13V7Z',
    'M12 14h8v7h-8zm1-1v-1a3 3 0 0 1 6 0v1',
  ],
  gift: [
    'M5 10h22v6H5zM7 16v11h18V16M16 10v17',
    'M16 10C14-1 3 4 8 9l2 1zm0 0c2-11 13-6 8-1l-2 1z',
  ],
  ticket: [
    'M4 8h24v5a3 3 0 1 0 0 6v5H4v-5a3 3 0 1 0 0-6ZM21 11v2m0 6v2',
    'm9 12 3 3 3-3m-3 3v5m-3-4h6',
  ],
  points: [
    'M5 12 10 5h12l5 7-11 15ZM5 12h22m-11 15-5-15 5-7 5 7-5 15',
    'M24 7V2m-2 2.5h5',
  ],
  human: [
    'M5 15q0-11 11-11t11 11v3q0 8-10 9M5 13h5v9H7q-2 0-2-2zm22 0h-5v9h3q2 0 2-2z',
    'M14 27h4m-5-10q3 3 6 0',
  ],
  more: [
    'M5 5h8v8H5zm14 0h8v8h-8zM5 19h8v8H5z',
    'M23 19v8m-4-4h8',
  ],
  home: [
    'M4 14 16 4l12 10v12q0 2-2 2h-7v-8h-6v8H6q-2 0-2-2Z',
    'M12 14h8',
  ],
  me: [
    'M22 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM5 27q0-8 11-8t11 8z',
    'M14 12q2 2 4 0',
  ],
  life: [
    'M6 9h20l2 16q0 3-3 3H7q-3 0-3-3zM11 11V8a5 5 0 0 1 10 0v3',
    'M12 18c3 0 6-4 6-4m2 3-7 6',
  ],
  scan: ['M4 11V6q0-2 2-2h5m10 0h5q2 0 2 2v5m0 10v5q0 2-2 2h-5m-10 0H6q-2 0-2-2v-5','M4 16h24'],
  message: ['M13 25H6q-3 0-3-3V8q0-3 3-3h20q3 0 3 3v14q0 3-3 3h-7l-3 4-3-4Z','M10 15h.2m5.8 0h.2m5.8 0h.2'],
  notice: ['M4 13h6l13-7v20l-13-7H4zm6 0v6m-3 0 2 7h4l-1-6','M27 12q3 4 0 8'],
  spark: ['M15 5q1 10 11 11-10 1-11 11-1-10-11-11Q14 15 15 5Z','M25 2v7m-3.5-3.5h7'],
}
export function symbol(name, size = 28) {
  const [base, accent] = drawings[name]
  return `<svg class="lw-symbol" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" fill="none"><path d="${base}"/><path class="lw-accent" d="${accent}"/></svg>`
}

// Printed artwork for the mock card. All lettering and account digits are live DOM text.
export const cardSea = `<svg viewBox="0 0 204 126" class="lw-sea" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <path fill="#5478cb" d="m-10 96 73-25 40 9 44-16 28 27 30-7v43H-10z"/>
  <path fill="#2449a3" d="M0 98 82 78l64 9 20-15 39 16v38H0z"/>
  <path fill="#99cbea" d="m38 110 64-19 65 12 38-18v41H38z"/>
  <path fill="#35c6ad" d="M0 108 68 94l41 9 43-4 53 6v21H0z"/>
  <path fill="#147baf" d="m0 107 69-13 38 22 82-11 15 16v5H0z"/>
  <path fill="#112c6a" d="m0 108 107 8 39-4 59 12v2H0z"/>
  <path fill="#f6d692" d="m113 86 48-67-11 67z"/>
  <path fill="#fff8e3" d="m113 86 48-67-29 63zM156 85l9-51 25 49z"/>
  <path fill="#ff8154" d="m156 85 9-51 3 42z"/>
  <path fill="#ebac5a" d="m112 90 79-3-15 11h-49z"/>
  <path fill="#fff6d1" d="m112 90 79-3-57 7z"/>
  <path d="M97 46q5 0 8 3 3-6 9-7m-23-8q4 0 6 2 2-4 7-5" fill="none" stroke="#fff8e2" stroke-width="1.6"/>
</svg>`


// Artwork occupies the right half of a card. The cash amount and the identifying
// digits stay in the DOM on the plain left-hand side, including in narrow shells.
const scenes = {
  daily: `<path fill="#9ebfff" d="m7 113 31-27 21 5 42-34 39 27 16-6 16 1v62H7z"/>
    <path fill="#4f80dd" d="m18 112 83-55-7 27 55 27z"/>
    <path fill="#b7fcf2" d="M0 110l69-15 63 4 40-16v58H0z"/>
    <path fill="#13baa9" d="m0 124 60-21 25 8 69-19 18 8v41H0z"/>
    <path fill="#134193" d="m23 139 43-23 39 6 67-18v37H23z"/>
    <path fill="#ffe1a2" d="M68 97l35-67-5 65Z"/>
    <path fill="#fff" d="m68 97 35-67-18 61zm35-1 4-54 31 46z"/>
    <path fill="#ff8c5d" d="m107 42 31 46-17-5zM103 29V16l-22 6Z"/>
    <path fill="#1c3177" d="m64 101 76-9-11 13-46 6z"/>
    <path fill="#ffd38a" d="m64 101 76-9-33 11z"/>
    <path d="m49 46 7 2 8-6m8-11 5 2 5-3" fill="none" stroke="#fff" stroke-width="1.8"/>`,
  save: `<circle cx="109" cy="49" r="25" fill="#ffdd9b"/>
    <path fill="#ff9c59" d="M84 50h50a25 25 0 0 1-50 0Z"/>
    <path d="m0 107 44-49 22 12 26-28 46 36 34-20v83H0z" fill="#94e4dc"/>
    <path d="M25 115 92 42l-3 28 42 25zm100-30 47-27v57z" fill="#4da9ac"/>
    <path fill="#20828b" d="m8 109 80-39 20 17 44-15 20 12v57H8z"/>
    <path fill="#69d1c7" d="m8 109 65-12 68-1 31-15v60H8z"/>
    <path fill="#fff3bf" d="m110 101 21 4-46 3 39 1 18 7-86-6 49-3-17-3z"/>
    <path fill="#03656b" d="m37 141 66-18 21-5 48-19v42z"/>
    <path stroke="#ffefce" d="m118 35 7 1 4-4m-15 3 1-1m23-6 4 1 4-3" stroke-width="1.6" fill="none"/>`,
  credit: `<path fill="#ffdc9e" d="m0 24 104 31-2 6L0 51Z" opacity=".17"/>
    <path fill="#9eb8ef" d="m18 103 47-32 41 18 66-28v80H18z"/>
    <path fill="#435e9c" d="m8 113 57-42-3 21 37 6 73-37v80H8z"/>
    <path fill="#243b80" d="m0 124 96-31 21 3 55-18v63H0z"/>
    <path fill="#3562ae" d="m0 124 79-13 52-1 41-19v50H0z"/>
    <path fill="#f6c469" d="M98 101l6-39h13l7 39zM96 51l14-12 15 12z"/>
    <path fill="#fff6da" d="m98 101 6-39h6v39zm3-49h19v9h-19z"/>
    <path fill="#eb8455" d="m101 81 18-6 2 8-21 6z"/>
    <path fill="#152854" d="M98 60h25v4H98zm4-8h4v8h-4zm13 0h4v8h-4zM46 140l27-23 29-18 28-3 42-6v51Z"/>
    <path fill="#4265ae" d="m73 117 29-18 28-3-8 8zm48 5 51-32v20z"/>
    <path stroke="#ffda84" d="M69 27h8m-4-4v8m65 6h5m-2.5-2.5v5m-83 14h6m-3-3v6" stroke-width="1.8"/>`,
}
export const accountScene = key => '<svg class="lw-card-art" aria-hidden="true" viewBox="0 0 172 140" preserveAspectRatio="xMaxYMax meet">' + scenes[key] + '</svg>'
