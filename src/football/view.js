import { asset, esc } from '../template.js';
import { icon } from '../icons.js';
import { plays, fullTime, coachTips } from './scenes.js';
import { registerPitch } from './controls.js';

// main.js moves focus to the one active prompt after every choice and undo.
const current = 'role="status" aria-live="polite" aria-atomic="true" tabindex="-1"';
const letters = 'ABC';

function shirt(team) {
  return `<svg class="match-shirt ${team}" viewBox="0 0 32 30" aria-hidden="true">
    <path fill="currentColor" d="M10 2 3 5 0 13l6 3 2-4v16h16V12l2 4 6-3-3-8-7-3Z"/>
    <path fill="#112842" opacity=".25" d="m10 2-2 10 4-4 12 16v4H8V12l-2 4-6-3Zm12 0 2 10 2 4 6-3Z"/>
    <path fill="#fff" d="M11 2q5 6 10 0h-2q-3 2-6 0ZM1 11l6 3-1 2-6-3Zm30 0-6 3 1 2 6-3Z"/>
  </svg>`;
}

export function conversationHeading(scenario, writing) {
  const route = '#/apps/voice?scenario=' + encodeURIComponent(scenario.id);
  return `<header class="football-header">
    <h1>${esc(scenario.title)}</h1>
    <nav class="tab-links conversation-tabs" aria-label="选择体验方式">
      <a href="${route}&amp;mode=text"${writing ? ' aria-current="page"' : ''}>${icon('chat')}文字体验</a>
      <a href="${route}" data-voice-return${writing ? '' : ' aria-current="page"'}>${icon('call')}语音通话</a>
    </nav>
  </header>`;
}

function still({ shot, alt }) {
  const url = asset('assets/football/' + shot);
  return `<img class="match-still" src="${url}.webp" srcset="${url}-sm.webp 836w, ${url}.webp 1672w"
    sizes="(min-width: 700px) and (max-width: 860px) and (max-height: 510px) 46vw, (max-width: 860px) 91vw, (max-width: 1304px) 54vw, 708px"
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

function previewRoutes(moves) {
  return `<svg class="match-routes" viewBox="0 0 1000 563" aria-hidden="true" focusable="false">
    ${moves.map(({ path, x, y }, i) => `<g class="match-route route-${i}">
      ${path ? `<path class="route-shadow" d="${path}"/><path class="route-line" d="${path}"/>` : ''}
      <circle cx="${x}" cy="${y}" r="33" class="route-ring"/>
      <circle cx="${x}" cy="${y}" r="25" class="route-letter"/>
      <text x="${x}" y="${y}" dy=".34em" text-anchor="middle">${letters[i]}</text>
    </g>`).join('')}
  </svg>`;
}

function pitch(play, round, revising) {
  return `<figure class="match-frame">
    ${scoreboard(play, round, revising)}
    <input type="checkbox" class="sr-only match-toggle" id="match-tactics" aria-controls="match-picture match-choices">
    <div class="match-picture" id="match-picture">
      ${still(play)}
      ${previewRoutes(play.moves)}
    </div>
    <figcaption class="match-caption">
      <span class="match-player">${shirt('blue')}你是蓝队 8 号</span>
      ${play.moves.map(({ hint }, i) => `<span class="match-hint hint-${i}" aria-hidden="true">${esc(hint)}</span>`).join('')}
      <label for="match-tactics">战术视角<i aria-hidden="true"></i></label>
    </figcaption>
  </figure>`;
}

function coach(scenario, done) {
  return `<div class="match-coach">
    <img src="${esc(asset(scenario.avatar?.image || 'assets/avatars/football-leo.webp'))}" alt="" width="38" height="38">
    <strong>${esc(scenario.agentName)}</strong>
    <button type="button" data-voice-read aria-pressed="false">${icon('speaker', 17)}<span>${done ? '听教练点评' : '听教练读题'}</span></button>
  </div>`;
}

function restart() {
  return `<button type="button" data-voice-restart>${icon('refresh', 16)}重新开始</button>`;
}

function controls(session) {
  const count = session.answers.length;
  const undo = count && !session.report ? `<button type="button" data-voice-revise="${count}">
    ${session.revising ? `改选第 ${count} 题` : '改选上一题'}<span class="sr-only">，撤回第 ${count} 题的答案</span>
  </button>` : '';
  return `<div class="demo-tools">
    ${undo}
    ${session.report
      ? '<button type="button" data-voice-cancel-revision>取消改选</button>'
      : '<button type="button" data-voice-exit>退出测试</button>'}
    ${restart()}
  </div>`;
}

function choiceText(answer) {
  return answer.ordinal ? `「${answer.text}」对应${answer.action}` : answer.fragment;
}

function playView(session, scenario) {
  const round = session.answers.length + 1;
  const play = plays[round - 1];
  const label = `${session.revising ? '改选' : ''}第 ${round} 题`;
  const revision = session.former ? `<p class="match-revising">${session.report
    ? `原选${esc(choiceText(session.former))}，其余 4 题已保留。`
    : `已撤回第 ${round} 题的选择（${esc(choiceText(session.former))}），请重新选择。`}</p>` : '';
  const choices = play.moves.map(({ action, hint }, i) =>
    `<button type="button" data-voice-sample="${esc(action)}" data-move="${i}" aria-keyshortcuts="${letters[i]} ${i + 1}"
      aria-label="${esc(action)}" aria-describedby="move-hint-${i}">
      <b aria-hidden="true">${letters[i]}</b>
      <span>${esc(action)}<small class="move-hint" id="move-hint-${i}">${esc(hint)}</small></span>
      ${icon('arrow', 18)}
    </button>`).join('');
  return `<football-play class="match-layout match-play" data-round="${round}" data-shot="${play.shot}">
    ${pitch(play, round, session.revising)}
    <section class="match-panel" aria-label="临场选择">
      ${coach(scenario, false)}
      <div class="match-prompt demo-reply" ${current}>
        <span class="sr-only">${label}，${play.phase}，蓝队 ${play.score.join(' 比 ')} 橙队。</span>
        <h2>${esc(play.question)}</h2>
        <p class="match-cue">${esc(play.cue)}</p>
        ${revision}
        ${session.retry ? `<p class="match-retry" id="match-retry">${esc(session.note)}</p>` : ''}
      </div>
      <div class="demo-choices" id="match-choices" role="group" aria-label="${label}，选择最先做的动作">${choices}</div>
      <form class="demo-input">
        <input id="voice-input" type="text" enterkeyhint="send" autocomplete="off" maxlength="360"
          aria-label="${label}，你的回答" placeholder="也可以自己写"${session.retry ? ' aria-describedby="match-retry"' : ''} required>
        <button type="submit" data-voice-send>发送 ${icon('arrow', 16)}</button>
      </form>
      ${controls(session)}
    </section>
  </football-play>`;
}

function reportView(session, scenario) {
  const rounds = new Map();
  session.answers.forEach(({ label }, i) => {
    if (!rounds.has(label)) rounds.set(label, []);
    rounds.get(label).push(i + 1);
  });
  const most = Math.max(...Array.from(rounds.values(), items => items.length));
  const leaders = [...rounds].filter(([, items]) => items.length === most);
  const mixed = leaders.length > 1;
  return `<div class="match-layout match-report" data-shot="${fullTime.shot}">
    <figure class="match-frame">
      <div class="match-ribbon"><strong>终场</strong><span>${shirt('blue')}蓝队 8 号</span><span>已答 5 / 5 题</span></div>
      ${still(fullTime)}
    </figure>
    <section class="match-panel" aria-label="球风报告">
      <div class="match-verdict demo-reply" ${current}>
        <h2>球风报告${mixed ? ' · 混合风格' : ''}</h2>
        <dl class="football-leaders">${leaders.map(([label, items]) =>
          `<div><dt>${esc(label)}</dt><dd><b>${items.length} 次</b> <span>第 ${items.join('、')} 题</span></dd></div>`
        ).join('')}</dl>
      </div>
      ${coach(scenario, true)}
      <p class="match-tip">${esc(coachTips[mixed ? 'mixed' : leaders[0][0]])}</p>
      <div class="match-finish">${restart()}<span>也可在下方单独改选。</span></div>
    </section>
  </div>`;
}

function exitView(session) {
  return `<div class="match-ended">
    <div class="match-prompt demo-reply" ${current}><h2>测试已结束</h2><p>${esc(session.note)}</p></div>
    ${restart()}
  </div>`;
}

function records(session, complete) {
  if (!session.answers.length || session.report) return '';
  const rows = session.answers.map((answer, i) => {
    const { minute, shot, title } = plays[i];
    return `<li>
      <img src="${asset('assets/football/' + shot + '-thumb.webp')}" width="84" height="47" alt="" loading="lazy">
      <span class="match-situation"><span class="match-minute">${minute}</span>第 ${i + 1} 题 · ${title}</span>
      <span class="match-action">${esc(choiceText(answer))}</span>
      <b>${esc(answer.label)} +1</b>
      ${complete ? `<button type="button" data-voice-revise="${i + 1}" aria-label="改这题，第 ${i + 1} 题，${title}">改这题</button>` : ''}
    </li>`;
  }).join('');
  const last = session.answers.at(-1);
  return `<details class="demo-breakdown" id="match-results" data-detail-key="${complete ? 'report' : 'breakdown'}"${complete ? ' open' : ''}>
    <summary>${complete ? '五次选择与计分明细' : '查看选择记录'}
      ${!session.done ? `<span>第 ${session.answers.length} 题 · ${esc(choiceText(last))} · ${esc(last.label)} +1</span>` : ''}
    </summary>
    <ol class="demo-answers">${rows}</ol>
  </details>`;
}

function transcript(messages, scenario) {
  if (messages.length < 2) return '';
  return `<details class="match-log"><summary>查看对话记录</summary>
    <div class="chat-scroll" tabindex="0" role="region" aria-label="对话记录">
      ${messages.map(message => `<div class="turn${message.role === 'user' ? ' user' : ''}">
        <span>${message.role === 'user' ? '你' : esc(scenario.agentName.split(' · ')[0])}<time>${esc(message.time)}</time></span>
        <p>${esc(message.text)}</p>
      </div>`).join('')}
    </div>
  </details>`;
}

export function textDemoView({ scenario, session, notice, messages = [] }) {
  registerPitch();
  const complete = session.id === 'football.result';
  const fallback = notice && !notice.startsWith('文字体验');
  return `${fallback ? `<p class="demo-alert" role="status" tabindex="-1">${esc(notice)}</p>` : ''}
    <div class="text-demo-grid" data-text-scenario="football">
      ${complete ? reportView(session, scenario) : session.done ? exitView(session) : playView(session, scenario)}
      <p class="demo-scope">${complete ? '<span>每题 1 分，最高分并列为混合球风。</span><span>结果仅供娱乐，不能用来判断你的性格。</span>'
        : session.done ? '' : '比分是预设的，每题只计你最先做的动作。'}</p>
      ${records(session, complete)}
      ${transcript(messages, scenario)}
    </div>`;
}
