import { asset, esc } from '../template.js';
import { icon } from '../icons.js';
import { plays, fullTime } from './scenes.js';

const letters = 'ABC';

// Name the next question outside the heading so its controls don't move
// when the previous shot finishes, including on a narrow phone.
export function coachName(name = 'Leo', label) {
  if (!label) return `<strong>${esc(name)}</strong>`;
  return `<strong><span class="coach-role">${esc(name)}</span><span class="match-up-next">${esc(name.split(' · ')[0])} · ${esc(label)}</span></strong>`;
}

function shirt(team) {
  return `<svg class="match-shirt ${team}" viewBox="0 0 32 30" aria-hidden="true">
    <path fill="currentColor" d="M10 2 3 5 0 13l6 3 2-4v16h16V12l2 4 6-3-3-8-7-3Z"/>
    <path fill="#112842" opacity=".25" d="m10 2-2 10 4-4 12 16v4H8V12l-2 4-6-3Zm12 0 2 10 2 4 6-3Z"/>
    <path fill="#fff" d="M11 2q5 6 10 0h-2q-3 2-6 0ZM1 11l6 3-1 2-6-3Zm30 0-6 3 1 2 6-3Z"/>
  </svg>`;
}

export const pitchSizes = '(min-width: 532px) and (max-width: 1050px) and (max-height: 510px) 48vw, (max-width: 860px) 96vw, (max-width: 1304px) 56vw, 780px';

export function still({ shot, alt }) {
  const url = asset('assets/football/' + shot);
  return `<img class="match-still" src="${url}.webp" srcset="${url}-sm.webp 836w, ${url}.webp 1672w"
    sizes="${pitchSizes}"
    width="1672" height="941" alt="${esc(alt)}" fetchpriority="high" draggable="false">`;
}

function scoreboard(play, round, revising) {
  return `<div class="match-ribbon">
    <div class="match-clock"><b>${play.minute}</b><span>${play.phase}</span></div>
    <div class="match-score" role="img" aria-label="模拟比分，蓝队 ${play.score[0]} 比 ${play.score[1]} 橙队">
      ${shirt('blue')}蓝队 <b>${play.score.join(' : ')}</b> 橙队${shirt('orange')}
    </div>
    <div class="match-round">${revising ? '改选' : ''}第 ${round} 题${revising ? '' : `<span>共 ${plays.length} 题</span>`}</div>
  </div>`;
}

export function previewRoutes(moves, selected) {
  return `<svg class="match-routes" viewBox="0 0 1000 563" aria-hidden="true" focusable="false">
    ${moves.map(({ path, x, y, label }, i) => selected != null && selected !== i ? '' : `<g class="match-route route-${i}">
      ${path ? `<path class="route-shadow" d="${path}"/><path class="route-line" d="${path}"/>` : ''}
      <circle cx="${x}" cy="${y}" r="33" class="route-ring"/>
      <circle cx="${x}" cy="${y}" r="25" class="route-letter"/>
      <text x="${x}" y="${y}" dy=".34em" text-anchor="middle">${esc(label || letters[i])}</text>
    </g>`).join('')}
  </svg>`;
}

export function pitchParts(round, revising = false) {
  const complete = round === plays.length + 1;
  const play = complete ? fullTime : plays[round - 1];
  if (!play) return null;
  return {
    round, play,
    scores: complete
      ? `<div class="match-ribbon"><strong>终场</strong><span>${shirt('blue')}蓝队 8 号</span><span>已答 5 / 5 题</span></div>`
      : scoreboard(play, round, revising),
    image: `<div class="match-picture" id="match-picture">
      ${still(play)}
      ${complete ? '' : previewRoutes(play.moves)}
    </div>`,
  };
}

export function replayButton(round, inRow = false) {
  if (!round) return '';
  return `<button type="button" class="match-replay" data-voice-replay="${inRow ? 'row-' : ''}${round}"
    aria-label="回看第 ${round} 题的动作">${icon('play', 13)}${inRow ? '回看' : '回看第 ' + round + ' 题'}</button>`;
}

export function pitch({ play, scores, image }, replay, live = false) {
  const moves = play.moves;
  return `<figure class="match-frame${live ? ' call-visual live-match' : ''}"${live ? ` data-live-play="${play.shot}"` : ''}>
    ${scores}
    ${moves ? '<input type="checkbox" class="sr-only match-toggle" id="match-tactics" aria-controls="match-picture match-choices">' : ''}
    ${image}
    <figcaption class="match-caption">
      ${replay ? replayButton(replay) : `<span class="match-player">${shirt('blue')}你是蓝队 8 号</span>`}
      ${moves ? moves.map(({ hint }, i) => `<span class="match-hint hint-${i}" aria-hidden="true">${esc(hint)}</span>`).join('') +
        '<label for="match-tactics">战术视角<i aria-hidden="true"></i></label>' : '<span>全场结束</span>'}
    </figcaption>
  </figure>`;
}
