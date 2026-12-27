import { attachExcerpts, excerptShelf } from './excerpts.js';
import { icon } from '../icons.js';
import { clock, escape as e, transport } from './transport.js';
import { captions, studioCover } from './view.js';
import { cleanTopic, requestPodcast, topicProblem, voices, PodcastError } from './topic-api.js';
import { watchQuota } from './quota.js';

const suggestions = ['AI 客服秒回，顾客为什么还要找人工？', '为什么一首老歌能让人想起一条街？'];
const voiceSuggestions = { casual: '适合聊日常见闻', calm: '适合聊选择与取舍' };
const limitErrors = new Set(['daily_limit', 'rate_limit']);
const recentLimit = 3;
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

function editor(prefix, hasRecordings) {
  return `<form data-topic-form class="topic-studio" aria-labelledby="topic-title" novalidate autocomplete="off">
    <div class="topic-masthead">
      <span class="topic-art">${studioCover}</span>
      <h2 id="topic-title" tabindex="-1">主题录音室</h2>
      <p class="topic-format">AI 双人对谈，附逐句字幕，可下载 MP3。</p>
      <div class="topic-availability">
        <p id="topic-usage" role="status">正在查询今日余量…</p>
        <button type="button" data-refresh-quota hidden aria-label="刷新今日余量" title="刷新今日余量">${icon('refresh', 15)}刷新</button>
      </div>
    </div>
    <div class="topic-workspace">
      <div class="topic-draft">
        <label class="topic-heading" for="podcast-topic">想听他们聊什么？</label>
        <button type="button" data-toggle-examples aria-expanded="false" aria-controls="topic-suggestions">主题示例</button>
        <div class="topic-field">
          <textarea id="podcast-topic" data-topic-input rows="3" aria-describedby="topic-usage topic-count topic-problem topic-privacy" placeholder="比如，AI 帮我写了周报，我还需要自己复盘吗？"></textarea>
          <div class="topic-footnote">
            <span id="topic-privacy">至少 2 字，请勿输入个人信息或网址</span>
            <span id="topic-count"></span>
          </div>
        </div>
        <p id="topic-problem" class="topic-error" role="alert"></p>
        <div id="topic-suggestions" class="topic-suggestions" role="group" aria-labelledby="topic-examples">
          <p id="topic-examples">点选示例，填入后可修改</p>
          ${suggestions.map(text => `<button type="button" data-suggestion>${e(text)}${icon('arrow', 16)}</button>`).join('')}
        </div>
      </div>
      <div class="topic-production">
        <fieldset class="topic-voices">
          <legend>主播声音 <span>试听不占次数</span></legend>
          ${Object.entries(voices).map(([key, name]) => `<div class="topic-voice">
            <label>
              <input type="radio" name="voice" value="${key}"${key === 'casual' ? ' checked' : ''}>
              <span>${name}<small>${voiceSuggestions[key]}</small></span>
            </label>
            <button class="text-link" type="button" data-preview="${key}" aria-pressed="false" aria-label="试听${name}" aria-describedby="topic-preview-hint">${previewLabel}</button>
          </div>`).join('')}
          <p id="topic-preview-hint">每段约 10 秒，试听会选中这组声音。</p>
        </fieldset>
        <p class="topic-error" data-preview-error role="status"></p>
        <details class="topic-quota">
          <summary><span id="topic-rule">制作中取消或失败也计 1 次</span>次数说明</summary>
          <p>同一网络每天最多提交 5 次，全站共 20 次，北京时间 0 点重置。试听和排队不占次数。开始制作后，即使取消或失败也算 1 次，自动重试不另计。节目不会公开发布。</p>
        </details>
        <div class="topic-operation">
          <p class="topic-error" role="alert" data-topic-error></p>
          <p class="topic-notice" role="status" data-topic-notice></p>
          <button type="submit" class="button primary" data-topic-submit aria-describedby="topic-usage topic-rule">${icon('wave', 18)}<span>生成播客</span></button>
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
    ${hasRecordings ? '' : excerptShelf()}
  </form>
  <div data-topic-result hidden></div>
  <div data-topic-recent hidden></div>`;
}

function recentRow({ title, voice, duration, position }, index) {
  const name = e(title);
  const action = position > 0 ? '继续听' : '播放';
  const progress = position > 0 ? ` · 已听 ${clock(position)}` : '';
  return `<li>
    <button type="button" data-topic-replay="${index}">
      <span class="topic-recent-play">${icon('play', 14)}${action}</span>
      <span class="topic-recent-copy">
        <span class="topic-recent-title" dir="auto">${name}</span>
        <span class="topic-recent-meta" id="topic-recent-meta-${index}">${voices[voice]} · ${clock(duration)}${progress}</span>
      </span>
    </button>
    <button type="button" data-topic-back="${index}" aria-label="讲稿与下载，${name}"
      aria-describedby="topic-recent-meta-${index}">讲稿与下载 ${icon('arrow', 15)}</button>
  </li>`;
}

function episodeView({ title, voice, duration, lines, audio }, url) {
  const size = audio.size < 1000 ? audio.size + ' B' :
    audio.size < 1_000_000 ? Math.round(audio.size / 1000) + ' KB' : (audio.size / 1_000_000).toFixed(1) + ' MB';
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
        <h2>保存这期播客 <small id="topic-file-size">MP3 · ${size}</small></h2>
        <p id="topic-retention">录音室仅保留本次访问中最近生成的 ${recentLimit} 期。刷新页面或退出应用后，节目不会保留，请先下载。</p>
        <div>
          <a class="button primary" data-topic-download href="${e(url)}" download="${e(file)}.mp3" aria-describedby="topic-file-size">${icon('download', 16)}下载 MP3</a>
          <button type="button" class="button" data-topic-edit aria-describedby="topic-retention">${icon('back', 15)}返回录音室</button>
        </div>
        <p class="topic-disclaimer">AI 生成的内容可能有误，请核实重要信息。</p>
      </section>
      ${captions(lines, true, { showSpeaker: true })}
    </div>`;
}

export function mountTopic(container, origin, studio, bindPlayer, prefix = '#') {
  // The parent owns this in-memory studio across tab changes and drops it on exit.
  const recent = studio.recent ??= [];
  container.innerHTML = editor(prefix, recent.length > 0);
  const query = selector => container.querySelector(selector);
  const form = query('[data-topic-form]');
  const input = query('[data-topic-input]');
  const problem = query('#topic-problem');
  const error = query('[data-topic-error]');
  const notice = query('[data-topic-notice]');
  const operation = query('.topic-operation');
  const previewError = query('[data-preview-error]');
  const shelf = query('[data-topic-recent]');
  const submit = query('[data-topic-submit]');
  const progress = query('.topic-progress');
  const stage = query('[data-topic-status]');
  const cancel = query('[data-topic-cancel]');
  const result = query('[data-topic-result]');
  const usage = query('#topic-usage');
  const refresh = query('[data-refresh-quota]');
  const alternatives = query('[data-topic-alternatives]');
  let preview, request, track, failure, returnTo;
  let destroyed = false;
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

  const examplesToggle = query('[data-toggle-examples]');
  const exampleButtons = form.querySelectorAll('[data-suggestion]');
  const examplesExpanded = () => examplesToggle.getAttribute('aria-expanded') === 'true';
  examplesToggle.onclick = event => {
    const open = !examplesExpanded();
    examplesToggle.setAttribute('aria-expanded', String(open));
    if (open && !event?.detail) exampleButtons[0]?.focus();
  };
  query('#topic-suggestions').onkeydown = event => {
    if (event.key !== 'Escape' || !examplesExpanded()) return;
    event.preventDefault();
    examplesToggle.setAttribute('aria-expanded', 'false');
    examplesToggle.focus();
  };
  exampleButtons.forEach(button => button.onclick = event => {
    input.value = button.textContent;
    updateDraft();
    // Return touch users to the disclosure without opening the phone keyboard.
    const wasOpen = examplesExpanded();
    examplesToggle.setAttribute('aria-expanded', 'false');
    if (!event?.detail) input.focus();
    else if (wasOpen) examplesToggle.focus({ preventScroll: true });
  });

  const stopExcerpt = attachExcerpts(form, origin, stopPreview, title => {
    input.value = title;
    updateDraft();
    examplesToggle.setAttribute('aria-expanded', 'false');
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'center' });
  });
  function stopPreview() {
    stopExcerpt();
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
    if (destroyed || request || form.hidden) return;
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

  function renderRecent() {
    const rows = recent.map((episode, i) => i === studio.current ? '' : recentRow(episode, i)).join('');
    shelf.hidden = !rows;
    shelf.innerHTML = rows ? `<section class="topic-recent" aria-labelledby="topic-recent-title">
      <div class="topic-recent-heading">
        <h2 id="topic-recent-title">${form.hidden ? '其他录音' : '最近生成'}</h2>
        ${form.hidden ? '' : `<p>仅保留最近 ${recentLimit} 期，刷新页面或离开 AI 播客后清空。</p>`}
      </div>
      <p class="topic-error" data-topic-open-error role="alert" tabindex="-1" hidden></p>
      <ol role="list">${rows}</ol>
    </section>` : '';
    for (const button of shelf.querySelectorAll('button')) {
      const play = button.dataset.topicReplay !== undefined;
      const index = Number(button.dataset.topicReplay ?? button.dataset.topicBack);
      button.onclick = () => {
        if (destroyed || request) return;
        returnTo = play ? 'data-topic-replay' : 'data-topic-back';
        showEpisode(index, { focus: true, play });
      };
    }
  }

  // A pending seek may only be reflected in the slider until metadata arrives.
  function rememberPosition() {
    const audio = result.querySelector('[data-ai-sources-audio]');
    const time = audio.readyState && !audio.error && Number.isFinite(audio.currentTime)
      ? audio.currentTime : Number(result.querySelector('[data-seek]').value);
    if (Number.isFinite(audio.duration) && audio.duration > 0) track.episode.duration = audio.duration;
    track.episode.position = !audio.ended && time > 0 && time < track.episode.duration ? time : 0;
  }
  function clearTrack(savePosition = true) {
    if (!track) return;
    const { controller, player, url } = track;
    if (savePosition) rememberPosition();
    track = null;
    controller.abort();
    try { player?.destroy(); }
    finally { URL.revokeObjectURL(url); }
  }
  function showEditor(openFailed = false) {
    if (destroyed) return;
    if (track) {
      track.player.pause();
      rememberPosition();
    }
    const index = studio.current;
    studio.current = null;
    result.hidden = true;
    form.hidden = false;
    renderRecent();
    let target = returnTo ? query(`[${returnTo}="${index}"]`) : query('#topic-title');
    if (openFailed) {
      target = query('[data-topic-open-error]');
      target.hidden = false;
      target.textContent = '播放器暂时打不开。录音还在，点下方的节目重试，无需重新生成。';
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }
  function showEpisode(index, { focus = false, play = false } = {}) {
    stopPreview();
    const episode = recent[index];
    if (track && track.episode !== episode) clearTrack();
    studio.current = index;
    form.hidden = true;
    result.hidden = false;
    if (!track) {
      const controller = new AbortController();
      try {
        track = { episode, controller, url: URL.createObjectURL(episode.audio) };
        result.innerHTML = episodeView(episode, track.url);
        track.player = bindPlayer(result, episode, controller.signal);
        query('[data-topic-edit]').onclick = () => showEditor();
        if (!play && episode.position) track.player.seek(episode.position);
      } catch {
        // The completed recording is valid even if its player cannot mount.
        clearTrack(false);
        result.replaceChildren();
        showEditor(true);
        return;
      }
    }
    if (play) void track.player.play(episode.position);
    renderRecent();
    if (focus) {
      query('[data-episode-toggle]').focus({ preventScroll: true });
      query('[data-topic-result] .current-track').scrollIntoView({ block: 'nearest' });
    }
  }
  if (recent[studio.current]) showEpisode(studio.current);
  else renderRecent();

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
    const controls = form.querySelectorAll('textarea, input, button:not([data-topic-cancel])');
    for (const control of [...controls, ...shelf.querySelectorAll('button')]) control.disabled = active;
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
    if (destroyed || request || form.hidden || exhausted) return;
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
      if (!recent.length) query('.opening-shelf')?.remove();
      recent.unshift({ ...episode, voice, position: 0 });
      if (recent.length > recentLimit) recent.pop();
      returnTo = null;
      showEpisode(0, { focus: true });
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
    if (destroyed) return;
    destroyed = true;
    quota.destroy();
    request?.abort();
    stopPreview();
    clearTrack();
    container.replaceChildren();
  } };
}
