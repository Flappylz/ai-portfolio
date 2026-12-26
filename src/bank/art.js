// Original folded sails, harbour and line icons. No external assets.
const paths = {
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  collapse: 'M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4',
  home: 'M3 10 12 3l9 7v10c0 .6-.4 1-1 1h-5v-7H9v7H4c-.6 0-1-.4-1-1Z',
  bills: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6m-6 5h4',
  offers: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13m0-13C9 8 5 8 5 5a2 2 0 0 1 4-1l3 4c3 0 7 0 7-3a2 2 0 0 0-4-1z',
  me: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0Z',
  back: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7', arrow: 'M4 12h16m-7-7 7 7-7 7',
  send: 'M12 20V4m-7 7 7-7 7 7', close: 'M6 6l12 12M6 18 18 6',
  transfer: 'M3 8h17l-5-5m6 13H4l5 5', pay: 'M14 2 4 14h7l-1 8 10-12h-7z',
  cards: 'M3 6h18v13H3zM3 10h18M7 15h3', credit: 'M3 6h18v13H3zM9 9l3 3 3-3m-3 3v4m-3-3h6',
  repay: 'M19 9V4l-3 3A8 8 0 1 0 20 15M8.5 9l3.5 3.5L15.5 9M12 13v4M9 14h6',
  eye: 'M2 12S5 5 12 5s10 7 10 7-3 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hide: 'M3 9a10 10 0 0 0 18 0m-9 6v4m-6-6-2 3m14-3 2 3',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4Zm6 3q2 2 4 0M12 2v1',
  check: 'm5 12 5 5 9-10', search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  more: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm13 0v6m-3-3h6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  limits: 'M3 18a10 10 0 1 1 18 0M12 15l5-6m-6 6a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  human: 'M4 14v-4a8 8 0 0 1 16 0v6q0 5-8 5M4 11h3v6H4zm13 0h3v6h-3z',
  points: 'm3 9 4-5h10l4 5-9 12zm0 0h18M9 9l3 12 3-12-3-5z',
  coupons: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM14 5v3m0 3v2m0 3v3',
  reset: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  coffee: 'M4 8h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6Zm13 1h2a3 3 0 1 1-2 6M4 21h14M8 3v2m5-2v2',
  travel: 'M5 16V6Q5 3 8 3h8q3 0 3 3v10q0 2-2 2H7q-2 0-2-2ZM5 11h14M8 14v.5m8-.5v.5M8 18l-2 3m10-3 2 3',
  dining: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18m11 0V3q-5 2-4 10h4',
  shopping: 'M5 7h14l1 14H4zm4 2V6a3 3 0 1 1 6 0v3',
  film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m10 0h4M3 14h4m10 0h4',
  stats: 'M4 20V9h3v11zm7 0V4h3v16zm7 0v-8h3v8z',
  chat: 'M3 11a9 8 0 1 1 5 7l-5 2 1.5-5A8 8 0 0 1 3 11Zm5 0h.2m3.8 0h.2m3.8 0h.2',
  shield: 'M12 2 3 6l1 8q2 5 8 8 6-3 8-8l1-8Zm-4 9 3 3 5-5',
}
export const icon = (key, size = 20) => '<svg class="lw-icon" aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[key] + '"/></svg>'
// Two-tone folded symbols for the four shortcuts on the first screen.
const shortcuts = {
  transfer: '<path d="M2 10h17V4l11 9H2z"/><path fill="#35c6ad" d="M30 22H13v6L2 19h28z"/><path fill="#143abb" d="M19 4v6l11 3z"/><path fill="#087d75" d="m2 19 11 3v6z"/>',
  pay: '<path d="m3 11 13-8 13 8v16H3z"/><path fill="#143abb" d="M16 3v24H3V11z"/><path fill="#ffb079" d="m18 6-9 12h6l-1 8 10-13h-7z"/><path fill="#fff" d="M18 6 9 18l8-5z"/>',
  credit: '<path fill="#35c6ad" d="m2 10 24-7 4 15-24 7z"/><rect x="3" y="9" rx="3" width="27" height="18"/><path fill="#163dbd" d="M12 27 30 13v11q0 3-3 3z"/><path fill="#ffbc89" d="M7 14h6v5H7z"/><path stroke="white" stroke-width="2" d="M19 22h7"/>',
  more: '<path d="m3 3 11 1v10H3zM18 3h11v11H18zM3 18h11v11H3z"/><path fill="#659aff" d="M3 3h11v11zM18 3h11v11zM3 18h11v11z"/><path fill="#1eb59f" d="M22 17h4v5h5v4h-5v5h-4v-5h-5v-4h5z"/>',
}
export const shortcut = key => shortcuts[key]
  ? '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="#2456eb">' + shortcuts[key] + '</svg>'
  : icon(key, 24)

export const chip = '<svg width="43" height="22" viewBox="0 0 43 22" aria-hidden="true"><rect x="1" y="1" width="26" height="20" rx="4" fill="#ffe2a9"/><path d="M1 7h7l3-6m-3 6v8l3 6m-3-6H1M27 7h-7l-3-6m3 6v8l-3 6m3-6h7" stroke="#ae7b46" fill="none"/><path stroke="white" stroke-linecap="round" fill="none" stroke-width="1.5" d="M32 9q2 2 0 4m3-6q3 4 0 8m3-10q4 6 0 12"/></svg>'
export const cardSails = '<svg class="lw-card-sails" viewBox="0 0 174 140" aria-hidden="true"><path fill="#ffffff30" d="m5 101 86-97-25 99zM75 104l22-84 69 80z"/><path fill="#ffffff2a" d="m5 101 86-97-33 73zM97 20l69 80-44-20z"/><path fill="#ffffff40" d="m10 109 156-4-42 31H45z"/><path fill="#65ead969" d="m10 109 156-4-87 20z"/></svg>'

// Small merchant illustrations for the benefits directory.
const merchants = {
  coffee: '<path fill="#e3f2ec" d="M0 0h68v68H0z"/><path fill="#99dfcd" d="M0 54 68 37v31H0z"/><path fill="#49979f" d="m16 57 18-7 28 6-23 6z"/><path fill="#ff8154" d="M15 20h36l-5 36H22z"/><path fill="#cb4b2d" d="M33 56 51 20l-5 36z"/><path fill="#fff" d="M18 15h30l6 7H12zM16 30h34l-3 15H19z"/><path fill="#112842" d="M13 22h40v3H13zM28 41l8-10-1 10zM36 41l2-7 4 7z"/>',
  travel: '<path fill="#e1eeff" d="M0 0h68v68H0z"/><circle cx="51" cy="17" r="10" fill="#ffae76"/><path fill="#8ddad3" d="M0 26 23 40l34-12 11 6v34H0z"/><path fill="#fff" d="M22 46h22l23 22H0z"/><path fill="#2762ea" d="M16 46V15l4-5h28l4 5v31l-5 5H21z"/><path fill="#143799" d="m16 46 36-24v24l-5 5H21z"/><path fill="white" d="M20 18h28v14H20zm2 21h6v4h-6zm18 0h6v4h-6z"/><path fill="#bee1ef" d="M22 32 41 18h7v14z"/><path stroke="#143799" stroke-width="3" d="m26 51-9 11m26-11 9 11"/>',
  dining: '<path fill="#ffecde" d="M0 0h68v68H0z"/><path fill="#ffb288" d="m0 59 68-18v27H0z"/><path fill="#cf582f" d="M13 41h42L44 55H24z"/><path fill="#fff" d="M11 40h46L44 25l-21 2z"/><path fill="#35c6ad" d="m12 38 9-16 10 8 6-5 10 12z"/><path fill="#2456eb" d="m16 38 14-9-4 9z"/><path stroke="#112842" stroke-linecap="round" stroke-width="2" d="m39 35 19-24M34 34l15-23"/><path fill="#ff8154" d="m11 40 46-1-18 15H24z"/>',
}
export const merchant = key => '<svg class="lw-merchant" viewBox="0 0 68 68" aria-hidden="true">' + merchants[key] + '</svg>'

export const mark = '<svg class="lw-mark" aria-hidden="true" viewBox="0 0 34 34"><path fill="#2456eb" d="M2 24 19 1l-4 23zM17 24l4-17 11 17z"/><path fill="#35c6ad" d="m1 26 31-1-9 7H8z"/><path fill="#112842" d="m1 26 31-1-16 5z"/></svg>'
export const gull = '<svg class="lw-gull" aria-hidden="true" viewBox="0 0 66 58"><path fill="#88efe1" d="m1 9 34 13 28-18-14 33-25 13z"/><path fill="#ffffff" d="m1 9 45 20 17-25-31 15z"/><path fill="#c1d7ff" d="M1 9l36 31-13 10z"/><path fill="#fff" d="m24 50 22-21-14-10z"/><path fill="#ff8154" d="m46 29 15 8-16-1z"/><circle fill="#112842" cx="40" cy="29" r="2.1"/></svg>'
export const status = '<svg viewBox="0 0 72 15" width="69" height="15" aria-hidden="true" fill="currentColor"><rect x="0" y="9" width="3" height="5" rx=".7"/><rect x="4.5" y="7" width="3" height="7" rx=".7"/><rect x="9" y="4" width="3" height="10" rx=".7"/><rect x="13.5" y="1" width="3" height="13" rx=".7"/><path d="M22 5Q30-2 38 5L36 7Q30 2 24 7ZM25 8Q30 4 35 8L33 10Q30 8 27 10ZM28 11Q30 9 32 11L30 14Z"/><rect x="44" y="2" width="24" height="11" rx="3" stroke="currentColor" fill="none"/><rect x="46" y="4" width="20" height="7" rx="1.5"/><path d="M70 5q3 2 0 5z"/></svg>'

// Keep the lighthouse and sun at the right edge. Wider canvases reveal more coast
// on the left, using the same uniform scale for every point in the illustration.
export const bay = `<svg class="lw-bay" aria-hidden="true" viewBox="-1200 0 1600 200" preserveAspectRatio="xMaxYMax slice">
  <path fill="#bed7f4" d="M-1200 135l165-9 113 7 106-3 128 9 125-6 103-7 63 7 110-15 39 7 82-25 37 7 53-23 51 29 64 25v46h-1240z"/>
  <path fill="#93b6ed" d="m-275 121 30 13 78-34 37 7-35 29 90-52 34 51 44 4-67 15z"/>
  <path fill="#628ce0" d="m-189 144 60-37-18 33 93-30 58 26z"/>
  <path fill="#fff" d="m-204 68 32-6 40 7zM-351 53l23-6 16 3 12 5z"/>
  <circle cx="326" cy="75" r="31" fill="#ffae76"/>
  <path fill="#ff865a" d="M295 78h62l-6 15-46 6z"/>
  <path fill="#fff" d="m254 55 16-6 16 3 12 5zM345 67l17-7 17 5 9 1zM214 82l14-6 21 6z"/>
  <path fill="#bed7f4" d="m136 153 82-39 17 3 39-31 13 10 15-3 34 24 40-25 24 8v68z"/>
  <path fill="#93b6ed" d="m228 127 46-41 3 42 25-35 15 34z"/>
  <path fill="#638dea" d="m258 144 61-29 19 7 39-32 23 6v55z"/>
  <path fill="#285ed7" d="m285 146 34-31 10 24 48-49-15 48z"/>
  <path fill="#365398" d="m305 142 60-34 35-6v52z"/>
  <path fill="#45b9b4" d="M-1200 140l103-5 87 7 86-6 115 10 109-12 139 6 117-4 94 6 148-10 92 5 79-4L0 136l35-5 45 18 42-17 46 17 55-13 46 10 131-13v67h-1600z"/>
  <path fill="#99e4d6" d="M-1200 147l590 6 332-7L0 148 400 139l-167 24L0 177l-1200-2z"/>
  <path fill="#6bcbd8" d="M-1200 150l425 11 265-12 195 7L0 149l126 3 74 5-200 10-1200 4zM400 139l-92 10 92 14z"/>
  <path fill="#53aede" d="M-1200 158l432 9 320-8L0 167l223-11 177 7v37h-1600z"/>
  <path fill="#367ee8" d="M-1200 176l246 7 304-11 216 8 226-7L0 192l228-23 172 5v26h-1600z"/>
  <path fill="#2f5dc8" d="m162 200 123-23 115 14v9z"/>
  <path fill="#b7ecf1" d="M-815 157l151-3-38 6zm375 12 78-4-20 5zm305-11 57-3-32 4zM80 163l84-5-11 5zM234 171l37-7 59 3zM174 184l69-4 13 4z"/>
  <path fill="#123e77" d="m330 147 21-22 17-4 32-18v51z"/>
  <path fill="#348885" d="m330 147 21-22 17-4 8 17z"/>
  <path fill="#35c6ad" d="m351 125 49-22-24 35z"/>
  <path fill="#fff8e4" d="m351 121 4-38h9l4 38z"/>
  <path fill="#ff8154" d="m354 92 11-4 1 10-13 5zm-2 20 15-5 1 10-16 4z"/>
  <path fill="#112842" d="M351 81h17v4h-17zm3-9h11v9h-11zm-3 0 8-6 9 6z"/>
  <path fill="#fff7c8" d="M356 74h6v6h-6z"/>
  <g class="lw-boat">
    <path fill="#112842" d="m236 151 80-4-16 14-51 1zM279 76h2v73h-2z"/>
    <path fill="#fffdf3" d="m236 144 39-64 1 63zm48-53 28 52-28 1z"/>
    <path fill="#d6e6ff" d="m236 144 39-64-13 52z"/>
    <path fill="#ff8154" d="m284 91 28 52-28-10zM279 76V65l-19 6z"/>
    <path fill="#2456eb" d="m236 151 80-4-23 10z"/>
  </g>
  <path fill="#fff" d="m226 164 68-4 16 4zM116 171l30-2 15 3z"/>
  <path fill="#112842" d="M-1200 182l151-19 180 21 135-6 203 11 139-13 115 6 94-9 46-2 54-26 42 12L0 147l40 10 30 23 62 20h-1332z"/>
  <path fill="#165499" d="M-1200 182l151-19 80 16-60 10zM-460 200l172-13 149-17 56-25-23 32 58-21 48-9 40 10 30 23-52 5z"/>
  <path fill="#35c6ad" d="M-219 185l84-16 52-24-37 27zm111 0 38-18L0 147l40 10-6 10z"/>
  <path fill="#143767" d="m400 162-30 20-28 3-38 15h96z"/>
  <path fill="#247c88" d="m400 162-30 20-28 3 43 4z"/>
  <path stroke="#112842" stroke-width="1.6" fill="none" d="m245 40 7 3 6-5m11-10 5 2 5-4m17 18 4 2 4-3"/>
</svg>`

export const coast = `<svg class="lw-coast" aria-hidden="true" viewBox="0 0 1280 360" preserveAspectRatio="none">
  <path fill="#e6edf7" d="M0 120 92 167l35-6 110 63 119 10 96 28 356-2 149-84 64 4 153-90 40 12 66-39v297H0z"/>
  <path fill="#d2e1f5" d="M0 120l92 47 38 59 107-2 77 44L0 245zm962 126 212-156 40 12 66-39v157z"/>
  <path fill="#e5f7f2" d="M0 257l730-29 550 4v128H0z"/>
  <path fill="#cbefe9" d="M0 249l682-11 598 38v84H0z"/>
  <path fill="#a6c7f5" d="M0 156l130 70 135 32-265 33zm1280-17-181 85-75 30 256-9z"/>
  <path fill="#70cbcc" d="M0 156l80 87L0 291zm1280-17-120 84 120 22z"/>
  <path fill="#a7dfe4" d="m0 271 705-1 575-8v98H0z"/>
  <path fill="#85b5f5" d="m0 300 710-22 570 31v51H0z"/>
  <path fill="#5685de" d="m0 263 253 54 162 43H0zm1280 3-213 43-150 51h363z"/>
  <path fill="#3564bd" d="m0 263 90 67 126 30H0zm1280 3-213 43 30 51h183z"/>
  <path fill="#fff" d="m235 283 68-4 25 4zm85 22 104-8 40 4zm710-32 69-6 31 6z"/>
</svg>`
