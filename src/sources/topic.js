import { icon } from '../icons.js';
import { escape as e, transport } from './transport.js';
import { captions } from './view.js';
import { cleanTopic, requestPodcast, topicProblem, voices, PodcastError } from './topic-api.js';

const suggestions = ['AI 会让人变懒吗？', '为什么音乐能唤起回忆？'];
const previewLabel = `${icon('play', 15)}试听`;

const progressText = {
  network_busy: '同一网络还有一期在制作，结束后自动提交。',
  capacity_busy: '制作名额暂满，有空位后自动提交。',
  writing: '正在写对话…',
  rewriting: '正在准备另一版对话…',
  reviewing: '正在校对内容…',
  voicing: '正在合成双人声音…',
  voice_wait: '配音服务限流，稍后自动重试…',
};

function editor() {
  return `<form data-topic-form novalidate autocomplete="off">
    <section class="current-track topic-intro">
      <h2 class="track-title">今天想聊什么？</h2>
      <p>输入一个问题，听两位 AI 主播聊一分钟。</p>
    </section>
    <div class="listening-layout">
      <div>
        <div class="topic-heading">
          <label for="podcast-topic">播客主题</label>
          <button type="button" class="text-link" data-topic-back hidden>${icon('back', 16)}回到上一期</button>
        </div>
        <div class="topic-field">
          <textarea id="podcast-topic" data-topic-input rows="3" aria-describedby="topic-count topic-problem topic-privacy" placeholder="比如，为什么一紧张就会忘词？"></textarea>
          <span id="topic-count"></span>
        </div>
        <p id="topic-problem" class="topic-error" role="alert"></p>
        <div class="topic-suggestions">
          <span>试试</span>
          ${suggestions.map(text => `<button type="button" data-suggestion>${text}</button>`).join('')}
        </div>
      </div>
      <div>
        <fieldset class="topic-voices">
          <legend>主播声线</legend>
          ${Object.entries(voices).map(([key, name]) => `<div class="topic-voice">
            <label><input type="radio" name="voice" value="${key}"${key === 'casual' ? ' checked' : ''}>${name}</label>
            <button class="text-link" type="button" data-preview="${key}" aria-label="试听${name}">${previewLabel}</button>
          </div>`).join('')}
        </fieldset>
        <p class="topic-error" data-preview-error role="status"></p>
        <button type="submit" class="button primary" data-topic-submit>${icon('wave', 20)}<span>生成播客</span></button>
        <div class="topic-progress" hidden>
          <span role="status" data-topic-status></span>
          <button type="button" class="text-link" data-topic-cancel>取消</button>
        </div>
        <p class="topic-error" role="alert" data-topic-error></p>
        <p id="topic-privacy">每个网络每天可提交 5 次。等待不计次，自动重试不重复计次。请勿输入敏感信息，生成的节目不会加入公开节目库。</p>
      </div>
    </div>
  </form>
  <div data-topic-result hidden></div>`;
}

function episodeView({ title, voice, duration, lines }, url) {
  const file = title.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '').trim() || '主题播客';
  return `<section class="current-track" aria-label="当前节目">
      <h2 class="track-title">${e(title)}</h2>
      ${transport(url, title, duration)}
    </section>
    <div class="listening-layout">
      <section class="topic-actions">
        <h2>${voices[voice]}</h2>
        <p>AI 生成的对话可能有误，重要信息请核实。想保留这期节目，请在离开前下载。</p>
        <div>
          <a class="button primary" data-topic-download href="${e(url)}" download="${e(file)}.mp3">${icon('download')}下载 MP3</a>
          <button type="button" class="button" data-topic-edit>${icon('refresh')}换个主题</button>
        </div>
      </section>
      ${captions(lines, true, false, '', true)}
    </div>`;
}

export function mountTopic(container, origin, studio, bindPlayer) {
  container.innerHTML = editor();
  const query = selector => container.querySelector(selector);
  const form = query('[data-topic-form]');
  const input = query('[data-topic-input]');
  const problem = query('#topic-problem');
  const error = query('[data-topic-error]');
  const previewError = query('[data-preview-error]');
  const back = query('[data-topic-back]');
  const submit = query('[data-topic-submit]');
  const progress = query('.topic-progress');
  const stage = query('[data-topic-status]');
  const cancel = query('[data-topic-cancel]');
  const result = query('[data-topic-result]');
  const controls = form.querySelectorAll('textarea, input, button:not([data-topic-cancel])');
  let preview, request, track;

  function updateDraft() {
    studio.topic = input.value;
    const count = Array.from(cleanTopic(input.value)).length;
    query('#topic-count').textContent = count + ' / 120';
    problem.textContent = count > 120 ? topicProblem(input.value) : '';
    input.setAttribute('aria-invalid', String(!!problem.textContent));
    error.textContent = '';
    query('[data-topic-submit] span').textContent = '生成播客';
  }
  input.value = studio.topic || '';
  input.oninput = updateDraft;
  updateDraft();
  form.querySelectorAll('[data-suggestion]').forEach(button => button.onclick = () => {
    input.value = button.textContent;
    updateDraft();
    input.focus();
  });

  function stopPreview() {
    if (!preview) return;
    const { audio, button, voice } = preview;
    preview = null;
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    button.innerHTML = previewLabel;
    button.setAttribute('aria-label', '试听' + voices[voice]);
  }
  function selectVoice(voice) {
    stopPreview();
    previewError.textContent = '';
    studio.voice = voice;
    query(`input[value="${voice}"]`).checked = true;
  }
  selectVoice(studio.voice || 'casual');
  form.querySelectorAll('input[name="voice"]').forEach(radio => {
    radio.onchange = () => selectVoice(radio.value);
  });
  form.querySelectorAll('[data-preview]').forEach(button => button.onclick = async () => {
    if (preview?.button === button) return stopPreview();
    const voice = button.dataset.preview;
    selectVoice(voice);
    const audio = new Audio(origin + '/assets/podcast/' + voice + '.mp3');
    preview = { audio, button, voice };
    button.textContent = '停止';
    button.setAttribute('aria-label', '停止试听' + voices[voice]);
    audio.onended = stopPreview;
    function failed() {
      if (preview?.audio !== audio) return;
      stopPreview();
      previewError.textContent = '试听暂时不可用，可重新试听或直接生成。';
    }
    audio.onerror = failed;
    try { await audio.play(); } catch { failed(); }
  });

  function clearTrack() {
    if (!track) return;
    track.controller.abort();
    track.player.destroy();
    URL.revokeObjectURL(track.url);
    track = null;
  }
  function showEpisode(focus) {
    stopPreview();
    form.hidden = true;
    result.hidden = false;
    if (!track) {
      const url = URL.createObjectURL(studio.episode.audio);
      const controller = new AbortController();
      result.innerHTML = episodeView(studio.episode, url);
      const player = bindPlayer(result, studio.episode, null, controller.signal);
      track = { player, url, controller };
      if (studio.position > 0 && studio.position < studio.episode.duration) player.seek(studio.position);
      query('[data-topic-edit]').onclick = () => {
        player.pause();
        result.hidden = true;
        form.hidden = false;
        back.hidden = false;
        input.focus();
        input.select();
      };
    }
    if (focus) query('[data-episode-toggle]').focus();
  }
  back.onclick = () => showEpisode(true);
  if (studio.episode) showEpisode(false);

  function busy(active) {
    controls.forEach(control => { control.disabled = active; });
    submit.hidden = active;
    progress.hidden = !active;
    if (active) cancel.focus({ preventScroll: true });
  }
  cancel.onclick = () => {
    request?.abort();
    request = null;
    busy(false);
    submit.focus({ preventScroll: true });
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (request || form.hidden) return;
    const topic = input.value.trim();
    const reason = topicProblem(topic);
    if (reason) {
      input.setAttribute('aria-invalid', 'true');
      problem.textContent = reason;
      input.focus();
      return;
    }
    stopPreview();
    updateDraft();
    previewError.textContent = '';
    const voice = studio.voice;
    request = new AbortController();
    const { signal } = request;
    cancel.textContent = '取消';
    stage.textContent = '正在准备…';
    busy(true);
    try {
      const episode = await requestPodcast(origin, topic, voice, signal, value => {
        if (signal.aborted) return;
        const label = progressText[value];
        if (label && label !== stage.textContent) stage.textContent = label;
        cancel.textContent = value === 'network_busy' || value === 'capacity_busy' ? '取消等待' : '取消';
      });
      if (signal.aborted) return;
      clearTrack();
      studio.position = 0;
      studio.episode = { ...episode, voice };
      showEpisode(true);
    } catch (reason) {
      if (signal.aborted) return;
      error.textContent = reason instanceof PodcastError ? reason.message : '生成失败，请重试。';
      query('[data-topic-submit] span').textContent = '重新生成';
    } finally {
      if (!signal.aborted) {
        request = null;
        busy(false);
        if (!form.hidden) submit.focus({ preventScroll: true });
      }
    }
  };
  return { destroy() {
    request?.abort();
    stopPreview();
    if (track) studio.position = Number(query('[data-seek]').value);
    clearTrack();
  } };
}
