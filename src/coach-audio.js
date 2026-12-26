import { asset } from './template.js';

// One explicit voice for a cold start, the call settings and the recorded
// prompts. Only a deliberate choice in voice settings can change live speech.
export const coachTts = 'eleven_v4_turbo';
export const coachVoice = Object.freeze({
  id: 'XAV9ErNepIMDFPmlJ3pQ', name: 'Anzhao · 普通话男声',
  language: 'zh', accent: 'beijing mandarin', category: 'professional',
  selectable: true, previewUrl: null,
});

// Only these recordings changed. Repeat visitors may still have the
// earlier question in their HTTP cache when they switch back to text.
const revisions = { 'play-3': '690ecb88', 'play-5': 'd7e96387' };

const reports = new Map([
  ['主动进攻型', 'attack'], ['稳健防守型', 'defense'],
  ['团队协作型', 'team'], ['冷静决策型', 'pressure'],
]);

// These are recordings of the five fixed prompts and five short coaching
// tips. No free-form answer, microphone or text-to-speech request is needed.
export function coachTrack(session) {
  if (!session || session.id === 'football.declined') return null;
  if (!session.done) {
    const round = session.answers.length + 1;
    return round <= 5 ? 'play-' + round : null;
  }
  const counts = new Map();
  for (const { label } of session.answers) {
    const lane = reports.get(label);
    if (!lane) return null;
    counts.set(lane, (counts.get(lane) || 0) + 1);
  }
  const top = Math.max(...counts.values());
  const winners = [...counts.keys()].filter(key => counts.get(key) === top);
  return winners.length === 1 ? winners[0] : winners.length ? 'mixed' : null;
}

export function createCoachReader(makeAudio = url => new Audio(url)) {
  let current;

  function stop() {
    if (!current) return;
    const { audio, finish } = current;
    finish();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function bind(button, session) {
    stop();
    if (!button) return;
    const track = coachTrack(session);
    if (!track) { button.hidden = true; return; }
    const label = button.querySelector('span');
    const prompt = session.done ? '听教练点评' : '听教练读题';
    label.textContent = prompt;
    button.addEventListener('click', async () => {
      if (current?.button === button) { stop(); return; }
      stop();
      const version = revisions[track];
      const audio = makeAudio(asset('assets/leo/' + track + '.mp3') + (version ? '?v=' + version : ''));
      const finish = (failed = false) => {
        if (current?.audio !== audio) return;
        current = null;
        label.textContent = failed ? '重试播放' : prompt;
        button.setAttribute('aria-pressed', 'false');
      };
      current = { audio, button, finish };
      button.setAttribute('aria-pressed', 'true');
      label.textContent = '停止播放';
      audio.onended = () => finish();
      audio.onerror = () => finish(true);
      // Losing audio focus (e.g. a phone call) can interrupt play() before
      // its promise settles. Clear the old source to prevent a double voice
      // on resume and let the visitor start the same question again.
      audio.onpause = () => {
        if (current?.audio === audio && audio.paused && !audio.ended) stop();
      };
      try { await audio.play(); } catch (error) {
        if (current?.audio !== audio) return;
        if (error?.name === 'AbortError') stop();
        else { finish(true); audio.pause(); }
      }
    });
  }
  return { bind, stop };
}
