import { plays, fullTime } from './football/scenes.js';
import { asset, esc } from './template.js';

// Match the committed *question*, not phrases detected on the user's mic.
// Recognition can split a choice into several messages, or the coach can
// ask a clarifying question. Neither should advance the play.
export function nextCoachRound(current = 0, event) {
  let candidate = 0;
  if (event.type === 'knowledge_hit') {
    if (event.code === 'football.consent') candidate = 1;
    const match = /^football\.round_([1-4])$/.exec(event.code || '');
    if (match) candidate = 1 + Number(match[1]);
    if (event.code === 'football.result') candidate = 6;
  } else if (event.type === 'tts_text' && !event.interrupted && (!event.role || event.role === 'assistant')) {
    // If the event socket reconnects mid-call, a complete coach utterance
    // can restore the play. Never infer it from the number of transcripts.
    const said = event.text || event.transcript || '';
    const match = /(?:^|[。？！?!，,：:])\s*第\s*([一二三四五1-5])\s*题(?:[，,：:。！!、\s]|$)/.exec(said);
    if (match) candidate = Number(match[1]) || '一二三四五'.indexOf(match[1]) + 1;
    if (/五道题里[，,].*球风/.test(said)) candidate = 6;
  }
  return Math.max(current, candidate);
}

const liveSizes = '(max-width: 790px) 94vw, 48vw';

export function coachMatch(round) {
  const complete = round === plays.length + 1;
  const play = complete ? fullTime : plays[round - 1];
  if (!play) return null;
  const { shot, alt } = play;
  const url = asset('assets/football/' + shot);
  const title = complete ? '终场哨响' : play.title;
  const when = complete ? '全场结束' : play.minute + '　' + title;
  const score = (complete ? plays.at(-1) : play).score.join(' : ');
  const index = complete ? '球风报告' : '第 ' + round + ' / ' + plays.length + ' 题';
  return {
    title: complete ? '听听教练的点评' : play.question,
    cue: complete ? '五个回合都踢完了。你可以问 Leo，哪一次选择最能说明你的球风。' : play.cue,
    image: '<div class="live-match" data-live-play="' + shot + '">' +
      '<div class="live-ribbon"><span>' + esc(when) + '</span><span>' + index + '</span></div>' +
      '<img width="1672" height="941" src="' + url + '.webp" srcset="' + url + '-sm.webp 836w, ' +
      url + '.webp 1672w" sizes="' + liveSizes + '" fetchpriority="high" alt="' + esc(alt) + '"></div>',
    scores: '<span class="live-score" aria-label="模拟比分，蓝队对橙队"><span>蓝队</span><b>' + score + '</b>橙队</span>',
  };
}

// A single next frame at low priority. Its sizes match the real image, so
// small screens needn't fetch the desktop file too.
let pending;
export function warmNextPlay(round, image) {
  const next = round === plays.length ? fullTime : plays[round];
  // During the invitation there's no pitch element yet. Use the same
  // responsive source as the first live play while Leo asks for consent.
  if (!next || (!image && round !== 0) || navigator.connection?.saveData) return;
  const base = asset('assets/football/' + next.shot);
  if (pending?.dataset.shot === next.shot) return;
  const load = () => {
    if ((image && !image.isConnected) || pending?.dataset.shot === next.shot) return;
    const preview = new Image();
    pending = preview;
    preview.dataset.shot = next.shot;
    preview.fetchPriority = 'low';
    preview.sizes = image?.sizes || liveSizes;
    preview.onerror = () => { if (pending === preview) pending = null; };
    preview.srcset = base + '-sm.webp 836w, ' + base + '.webp 1672w';
    preview.src = base + '.webp';
    preview.decode?.().catch(() => {});
  };
  if (!image || image.complete) load();
  else image.addEventListener('load', load, { once: true });
}

export function focusMatch(root, retry) {
  const prompt = root.querySelector('.demo-reply');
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
