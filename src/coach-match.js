import { plays, fullTime } from './football/scenes.js';
import { asset, esc } from './template.js';
import { captureCoachInput } from './session-labels.js';
import { voiceAction } from './football/actions.js';
import { registerPitch } from './football/controls.js';
import { coachName, pitch, pitchParts, pitchSizes, replayButton } from './football/pitch.js';

// Match the committed *question*, not phrases detected on the user's mic.
// Recognition can split a choice into several messages, or the coach can
// ask a clarifying question. Neither should advance the play.
export function nextCoachRound(current = 0, event) {
  if (event.interrupted || (event.scenario && event.scenario !== 'football') ||
      (event.role && event.role !== 'assistant')) return current;
  let candidate = 0;
  if (event.type === 'knowledge_hit') {
    if (event.source && event.source !== 'grounded_fast_path') return current;
    if (event.code === 'football.consent') candidate = 1;
    const match = /^football\.round_([1-4])$/.exec(event.code || '');
    if (match) candidate = 1 + Number(match[1]);
    if (event.code === 'football.result') candidate = 6;
  } else if (event.type === 'tts_text') {
    // If the event socket reconnects mid-call, a complete coach utterance
    // can restore the play. Never infer it from the number of transcripts.
    const said = event.text || event.transcript || '';
    const match = /(?:^|[。？！?!，,：:])\s*第\s*([一二三四五1-5])\s*题(?:[，,：:。！!、\s]|$)/.exec(said);
    if (match) candidate = Number(match[1]) || '一二三四五'.indexOf(match[1]) + 1;
    if (/五道题里[，,].*球风/.test(said)) candidate = 6;
  }
  return Math.max(current, candidate);
}

// Only a committed response advances the game. A single response can arrive
// as a knowledge hit, several incremental captions and a final TTS message.
export function advanceCoach(state, event) {
  if ((event.scenario && event.scenario !== 'football') || state.voiceCallStatus === 'ended' || event.interrupted) return;
  if (event.type === 'final_transcript') {
    if (event.isFinal !== false) captureCoachInput(state, event);
    return;
  }
  if ((event.role && event.role !== 'assistant') ||
      (event.type === 'knowledge_hit' && event.source && event.source !== 'grounded_fast_path')) return;
  const current = state.coachRound || 0;
  const next = nextCoachRound(current, event);
  const text = event.text || event.transcript || '';
  const retry = event.type === 'knowledge_hit' && event.code === 'football.retry_' + current;
  if (event.type === 'knowledge_hit' && (next > current || retry)) {
    // Keep the archive intact, but don't pair the new pitch with the
    // previous question while waiting for the first new TTS fragment.
    const caption = state.voiceTtsPartial || state.voiceTtsText;
    if (caption && !text.startsWith(caption)) state.voiceTtsPartial = state.voiceTtsText = '';
  }
  if (next === current) {
    // A late echo of the previous recap (or one of its TTS chunks) must
    // not split a new utterance in two. A clarification does close it.
    if (retry) state.coachRetry = true;
    if (retry || (event.type === 'knowledge_hit' && ['football.invite', 'football.declined'].includes(event.code))) {
      captureCoachInput(state, event);
    }
    return;
  }
  const input = state.coachInput?.closed ? null : state.coachInput;
  captureCoachInput(state, event);
  state.coachRound = next;
  state.coachRetry = false;
  if (next === 1) return;
  if (next > plays.length && /^五道题里[，,]/.test(text)) state.coachReport = text;
  const action = voiceAction(next - 1, event, input);
  if (!action) return;
  state.coachMoves ??= [];
  state.coachMoves[next - 2] = action;
  return action;
}

export function coachMatch(round) {
  const parts = pitchParts(round);
  if (!parts) return null;
  return {
    ...parts,
    title: parts.play.question || '终场 · 球风报告',
    cue: parts.play.cue || '五个回合都踢完了，听听 Leo 怎么说。',
  };
}

function callReview(actions, complete) {
  if (!actions.length) return '';
  return `<details data-detail-key="${complete ? 'coach-report' : 'coach-plays'}" class="observe-detail coach-plays"${complete ? ' open' : ''}>
    <summary>回看场上选择<span>${actions.length} 个回合</span></summary>
    <ol class="demo-answers">${actions.map(({ round, play, title }) => `<li>
      <img src="${asset('assets/football/' + play.shot + '-thumb.webp')}" width="84" height="47" loading="lazy" alt="">
      <span class="match-situation"><span class="match-minute">${play.minute}</span>第 ${round} 题 · ${play.title}</span>
      <span class="match-action">${esc(title)}</span>
      <span class="match-row-tools">${replayButton(round, true)}</span>
    </li>`).join('')}</ol>
  </details>`;
}

export function coachField(state, name) {
  registerPitch();
  // Preview the opening play without treating the invitation as consent.
  const match = coachMatch(state.coachRound || 1);
  const { round, play, title, cue } = match;
  const ended = state.voiceCallStatus === 'ended';
  const actions = (state.coachMoves || []).filter(Boolean);
  const complete = !play.moves;
  const caption = state.voiceSubtitleVisible && (state.voiceTtsPartial || state.voiceTtsText);
  const prompt = complete ? (state.coachReport && state.coachReport === caption ? '' : state.coachReport || cue)
    : ended ? '这次通话已结束。再次接听会从第一题开始。'
    : state.coachRetry ? '这球还没计分。告诉 Leo 你最先会做的动作。' : cue;
  const hint = ended || state.voiceCallStatus === 'ringing' ? '接听后说「可以」开始，点选项预览路线。'
    : !state.coachRound ? '告诉 Leo「可以」就能开始。'
    : '点选项预览，直接说动作或第几个选项。';
  return {
    field: pitch(match, actions.at(-1)?.round, true),
    shot: play.shot,
    name: coachName(name, complete ? '' : `第 ${round} 题`),
    guide: `<div class="call-guide match-prompt">
      <h2 tabindex="-1">${esc(title)}</h2>
      ${prompt ? `<p class="match-cue">${esc(prompt)}</p>` : ''}
    </div>${complete ? '' : `<div class="coach-options" id="match-choices" role="group" aria-label="预览战术路线，开口告诉 Leo 你的选择">
      ${play.moves.map(({ action, hint }, i) => `<button type="button" id="preview-${play.shot}-${i}" data-move="${i}" aria-label="预览${esc(action)}，${esc(hint)}">
        <b aria-hidden="true">${'ABC'[i]}</b>${esc(action)}</button>`).join('')}
    </div><p class="coach-instruction">${hint}</p>`}`,
    review: callReview(actions, complete),
  };
}

// Replacing a live <video> (even by detaching and reattaching it) can pause
// playback. Leave the pitch connected while subtitles and telemetry change.
export function updateCoachPanel(root, html) {
  const current = root.querySelector('.voice-console[data-shot]');
  if (!current) return false;
  const page = document.createElement('template');
  page.innerHTML = html;
  const next = page.content.querySelector('.voice-console[data-shot]');
  if (!next || current.dataset.shot !== next.dataset.shot) return false;
  // A pointer can be down on mute, hang-up or a route when the next
  // caption arrives. Don't detach those targets for a telemetry tick.
  const panel = current.querySelector('.voice-observe-panel');
  const incoming = next.querySelector('.voice-observe-panel');
  for (const selector of ['.call-session-strip', '.call-guide', '.coach-instruction', '.call-actions', '.mic-hint']) {
    const before = panel.querySelector(selector);
    const after = incoming.querySelector(selector);
    if (before && !before.isEqualNode(after)) before.replaceWith(after);
  }
  const rescue = incoming.querySelector('.audio-rescue');
  panel.querySelector('.audio-rescue')?.remove();
  if (rescue) panel.querySelector('.mic-hint').before(rescue);
  const captions = incoming.querySelector('.voice-captions-area');
  panel.querySelector('.voice-captions-area')?.remove();
  if (captions) panel.append(captions);
  root.querySelector('.coach-notes').replaceWith(page.content.querySelector('.coach-notes'));
  return true;
}

// Make room for the first live subtitle after an explicit answer. Never
// move the visitor's scroll position in response to speech or telemetry.
export function focusCallPitch(root) {
  const match = root.querySelector('.voice-console');
  if (!match || root.dataset.fieldView) return;
  const { top, bottom } = match.getBoundingClientRect();
  const height = window.visualViewport?.height ?? window.innerHeight;
  const panel = match.querySelector('.voice-observe-panel').getBoundingClientRect();
  if (top < 0 || bottom > height || panel.bottom + 112 > height) {
    window.scrollBy({ top: top - 8, behavior: 'instant' });
  }
}

// A single next frame at low priority. Its sizes match the real image, so
// small screens needn't fetch the desktop file too.
let pending;
export function warmNextPlay(round, image) {
  const next = round === plays.length ? fullTime : plays[round];
  if (!next || (!image && round !== 0) || navigator.connection?.saveData) return;
  const base = asset('assets/football/' + next.shot);
  if (pending?.dataset.shot === next.shot) return;
  const load = () => {
    if ((image && !image.isConnected) || pending?.dataset.shot === next.shot) return;
    const preview = new Image();
    pending = preview;
    preview.dataset.shot = next.shot;
    preview.fetchPriority = 'low';
    preview.sizes = image?.sizes || pitchSizes;
    preview.onerror = () => { if (pending === preview) pending = null; };
    preview.srcset = base + '-sm.webp 836w, ' + base + '.webp 1672w';
    preview.src = base + '.webp';
    preview.decode?.().catch(() => {});
  };
  if (!image || image.complete) load();
  else image.addEventListener('load', load, { once: true });
}

export function focusMatch(root, retry) {
  const prompt = root.querySelector('.match-report[data-finale] [data-action-skip]') || root.querySelector('.demo-reply');
  const input = root.querySelector('#voice-input');
  const target = retry && input ? input : prompt;
  target?.focus({ preventScroll: true });
  const play = root.querySelector('.match-layout');
  if (!play || retry) {
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    return;
  }
  // When the answer was below the fold or came from the final report,
  // bring the new match clock and the entire play back into view.
  const top = play.getBoundingClientRect().top;
  const bottom = (play.querySelector('.demo-choices') || prompt).getBoundingClientRect().bottom;
  if (top < 0 || bottom > (window.visualViewport?.height ?? window.innerHeight)) {
    window.scrollBy({ top: top - 10, behavior: 'instant' });
  }
}
