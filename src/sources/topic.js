import { icon } from '../icons.js';
import { escape as e, transport } from './transport.js';
import { captions, studioCover } from './view.js';
import { cleanTopic, requestPodcast, topicProblem, voices, PodcastError } from './topic-api.js';
import { watchQuota } from './quota.js';

const suggestions = ['AI 会让人变懒吗？', '为什么音乐能唤起回忆？'];
const limitErrors = new Set(['daily_limit', 'rate_limit']);
const previewLabel = `${icon('play', 15)}试听`;

const progressText = {
  network_busy: '同一网络还有一期播客在制作。完成后会自动提交你的主题。',
  capacity_busy: '现在有 3 期播客在制作。有空位后会自动提交你的主题。',
  writing: '正在写播客稿…',
  rewriting: '正在准备第二份稿子…',
  reviewing: '正在校对讲稿…',
  voicing: '正在为两位主播配音…',
  voice_wait: '配音服务正忙，稍后会自动重试…',
};

function editor(prefix) {
  return `<form data-topic-form novalidate autocomplete="off">
    <section class="current-track topic-intro">
      ${studioCover}
      <div class="track-copy">
        <h2 class="track-title">今天想聊什么？</h2>
        <div class="topic-availability">
          <p id="topic-usage" role="status">正在查询今日余量…</p>
          <button type="button" data-refresh-quota hidden aria-label="刷新今日余量" title="刷新今日余量">${icon('refresh', 16)}刷新</button>
        </div>
      </div>
    </section>
    <div class="listening-layout">
      <div>
        <div class="topic-heading">
          <label for="podcast-topic">播客主题</label>
          <button type="button" class="text-link" data-topic-back hidden>${icon('back', 16)}回到上一期</button>
        </div>
        <div class="topic-field">
          <textarea id="podcast-topic" data-topic-input rows="3" aria-describedby="topic-usage topic-count topic-problem topic-privacy" placeholder="比如，为什么一紧张就忘词？"></textarea>
          <div class="topic-footnote">
            <span id="topic-privacy">请勿输入个人信息</span>
            <span id="topic-count"></span>
          </div>
        </div>
        <p id="topic-problem" class="topic-error" role="alert"></p>
        <div class="topic-suggestions">
          <span>试试</span>
          ${suggestions.map(text => `<button type="button" data-suggestion>${text}</button>`).join('')}
        </div>
      </div>
      <div>
        <fieldset class="topic-voices">
          <legend>选择主播声音 <span>试听不占次数</span></legend>
          ${Object.entries(voices).map(([key, name]) => `<div class="topic-voice">
            <label><input type="radio" name="voice" value="${key}"${key === 'casual' ? ' checked' : ''}>${name}</label>
            <button class="text-link" type="button" data-preview="${key}" aria-pressed="false" aria-label="试听${name}">${previewLabel}</button>
          </div>`).join('')}
        </fieldset>
        <p class="topic-error" data-preview-error role="status"></p>
        <details class="topic-quota">
          <summary><span id="topic-rule">制作中取消或失败也计 1 次</span>次数说明</summary>
          <p>同一网络每天最多提交 5 次，全站共 20 次，北京时间 0 点重置。试听和排队不占次数。开始制作后，即使取消或失败也算 1 次，自动重试不另计。节目不会公开发布。</p>
        </details>
        <div class="topic-operation">
          <p class="topic-error" role="alert" data-topic-error></p>
          <p class="topic-notice" role="status" data-topic-notice></p>
          <button type="submit" class="button primary" data-topic-submit aria-describedby="topic-usage topic-rule">${icon('wave', 20)}<span>生成播客</span></button>
          <p data-topic-alternatives hidden>可以试听主播声音，或<a class="text-link" href="${e(prefix)}daily">收听每日晨报</a></p>
          <div class="topic-progress" hidden>
            <div>
              <span role="status" data-topic-status></span>
              <button type="button" class="text-link" data-topic-cancel>取消</button>
            </div>
            <p data-topic-stay>请留在本页，切换到晨报会中断本次生成。</p>
            <a class="text-link" href="${e(prefix)}daily" data-wait-daily hidden>取消等待，先听晨报</a>
          </div>
        </div>
      </div>
    </div>
  </form>
  <div data-topic-result hidden></div>`;
}

function episodeView({ title, voice, duration, lines }, url) {
  const file = title.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '').trim() || '主题播客';
  return `<section class="current-track" aria-label="当前节目">
      ${studioCover}
      <div class="track-copy">
        <p class="track-meta">主题播客 · ${voices[voice]}</p>
        <h2 class="track-title">${e(title)}</h2>
      </div>
      ${transport(url, title, duration)}
    </section>
    <div class="listening-layout">
      <section class="topic-actions">
        <h2>保存这期播客</h2>
        <p>AI 生成的内容可能有误，请核实重要信息。刷新页面或退出应用后，这期节目不会保留。想留着以后听，请先下载。</p>
        <div>
          <a class="button primary" data-topic-download href="${e(url)}" download="${e(file)}.mp3">${icon('download')}下载 MP3</a>
          <button type="button" class="button" data-topic-edit>${icon('refresh')}换个主题</button>
        </div>
      </section>
      ${captions(lines, true, { showSpeaker: true })}
    </div>`;
}

export function mountTopic(container, origin, studio, bindPlayer, prefix = '#') {
  container.innerHTML = editor(prefix);
  const query = selector => container.querySelector(selector);
  const form = query('[data-topic-form]');
  const input = query('[data-topic-input]');
  const problem = query('#topic-problem');
  const error = query('[data-topic-error]');
  const notice = query('[data-topic-notice]');
  const operation = query('.topic-operation');
  const previewError = query('[data-preview-error]');
  const back = query('[data-topic-back]');
  const submit = query('[data-topic-submit]');
  const progress = query('.topic-progress');
  const stage = query('[data-topic-status]');
  const cancel = query('[data-topic-cancel]');
  const result = query('[data-topic-result]');
  const controls = form.querySelectorAll('textarea, input, button:not([data-topic-cancel])');
  const usage = query('#topic-usage');
  const refresh = query('[data-refresh-quota]');
  const alternatives = query('[data-topic-alternatives]');
  let preview, request, track, failure;
  let exhausted = false;

  function updateSubmit() {
    submit.disabled = !!request || exhausted;
    query('[data-topic-submit] span').textContent = exhausted ? '今日次数已用完' : failure ? '重新生成' : '生成播客';
    alternatives.hidden = !!request || !(exhausted || failure);
  }
  const quota = watchQuota(origin, form.ownerDocument, (value, pending) => {
    exhausted = value?.remaining === 0;
    refresh.hidden = !exhausted && value !== null;
    refresh.disabled = pending || !!request;
    refresh.setAttribute('aria-busy', String(pending));
    if (exhausted) {
      const label = value.code === 'daily_limit' ? '全站今天的 20 次' : value.code === 'rate_limit' ? '当前网络今天的 5 次' : '今日次数';
      usage.textContent = label + '已用完，北京时间 0 点重置。';
    } else {
      usage.textContent = value ? '今天还可以生成 ' + value.remaining + ' 次' :
        value === null ? '暂时查不到余量，仍可尝试生成。' : '正在查询今日余量…';
      if (limitErrors.has(failure)) {
        failure = null;
        error.textContent = '';
      }
    }
    updateSubmit();
  });

  refresh.onclick = () => quota.refresh();

  function updateDraft() {
    studio.topic = input.value;
    const count = Array.from(cleanTopic(input.value)).length;
    query('#topic-count').textContent = count + ' / 120';
    problem.textContent = count > 120 ? topicProblem(input.value) : '';
    input.setAttribute('aria-invalid', String(!!problem.textContent));
    error.textContent = '';
    notice.textContent = '';
    failure = null;
    updateSubmit();
  }
  input.value = studio.topic || '';
  input.oninput = updateDraft;
  updateDraft();
  form.querySelectorAll('[data-suggestion]').forEach(button => button.onclick = event => {
    input.value = button.textContent;
    updateDraft();
    // Tapping a suggestion should not open the phone keyboard over the voice samples.
    if (!event?.detail) input.focus();
  });

  function stopPreview() {
    if (!preview) return;
    const { audio, button, voice } = preview;
    preview = null;
    audio.onended = audio.onerror = audio.onplaying = audio.onwaiting = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    button.innerHTML = previewLabel;
    button.removeAttribute('aria-busy');
    button.setAttribute('aria-pressed', 'false');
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
    function buffering(waiting) {
      if (preview?.audio !== audio) return;
      button.textContent = waiting ? '加载中' : '停止';
      button.setAttribute('aria-busy', String(waiting));
      button.setAttribute('aria-label', (waiting ? '取消加载' : '停止试听') + voices[voice]);
    }
    button.setAttribute('aria-pressed', 'true');
    buffering(true);
    audio.onwaiting = () => buffering(true);
    audio.onplaying = () => buffering(false);
    audio.onended = () => { if (preview?.audio === audio) stopPreview(); };
    function failed() {
      if (preview?.audio !== audio) return;
      stopPreview();
      previewError.textContent = '试听片段没能播放，请再试一次或换个声音。';
    }
    audio.onerror = failed;
    try {
      await audio.play();
      buffering(false);
    } catch { failed(); }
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
      const player = bindPlayer(result, studio.episode, controller.signal);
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
    if (focus) {
      query('[data-episode-toggle]').focus({ preventScroll: true });
      query('[data-topic-result] .current-track').scrollIntoView({ block: 'nearest' });
    }
  }
  back.onclick = () => showEpisode(true);
  if (studio.episode) showEpisode(false);

  function showOperation(control) {
    const target = control === submit && exhausted ? query('[data-topic-alternatives] a') : control;
    target.focus({ preventScroll: true });
    operation.scrollIntoView({ block: 'nearest' });
  }
  function queueState(waiting) {
    cancel.textContent = waiting ? '取消等待' : '取消';
    query('[data-topic-stay]').hidden = waiting;
    query('[data-wait-daily]').hidden = !waiting;
  }
  function busy(active) {
    controls.forEach(control => { control.disabled = active; });
    submit.hidden = active;
    updateSubmit();
    progress.hidden = !active;
    if (active) showOperation(cancel);
  }
  cancel.onclick = () => {
    request?.abort();
    request = null;
    busy(false);
    notice.textContent = '已停止等待，主题和声音已保留。';
    void quota.refresh();
    showOperation(submit);
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (request || form.hidden || exhausted) return;
    const topic = input.value.trim();
    const reason = topicProblem(topic);
    if (reason) {
      input.setAttribute('aria-invalid', 'true');
      problem.textContent = reason;
      input.focus();
      problem.scrollIntoView({ block: 'nearest' });
      return;
    }
    stopPreview();
    updateDraft();
    previewError.textContent = '';
    const voice = studio.voice;
    request = new AbortController();
    const { signal } = request;
    queueState(false);
    stage.textContent = '正在准备…';
    busy(true);
    let started = false;
    try {
      const episode = await requestPodcast(origin, topic, voice, signal, value => {
        if (signal.aborted) return;
        const label = progressText[value];
        if (label && label !== stage.textContent) stage.textContent = label;
        const waiting = value === 'network_busy' || value === 'capacity_busy';
        queueState(waiting);
        if (!waiting && !started) {
          started = true;
          void quota.refresh();
        }
      });
      if (signal.aborted) return;
      clearTrack();
      studio.position = 0;
      studio.episode = { ...episode, voice };
      showEpisode(true);
    } catch (reason) {
      if (signal.aborted) return;
      error.textContent = reason instanceof PodcastError ? reason.message : '这次没能生成播客，请重试。';
      failure = reason instanceof PodcastError ? reason.code : 'unavailable';
    } finally {
      if (!signal.aborted) {
        request = null;
        const refocus = cancel === form.ownerDocument.activeElement;
        busy(false);
        void quota.refresh(limitErrors.has(failure) ? failure : null);
        if (!form.hidden && refocus) showOperation(submit);
      }
    }
  };
  return { destroy() {
    quota.destroy();
    request?.abort();
    stopPreview();
    if (track) studio.position = Number(query('[data-seek]').value);
    clearTrack();
  } };
}
