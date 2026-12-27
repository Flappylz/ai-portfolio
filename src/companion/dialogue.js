import { CaptionTrack } from './captions.js';
import { openMicrophone, prepareCompanion, CompanionSession } from './session.js';
import { warmSpeech } from './speech-motion.js';
import { ReplyAudio } from './audio.js';
import { Portrait } from './renderer.js';
import { requestGesture } from './motion.js';
import { starters } from './view.js';
import { effectiveModels } from '../voice-models.js';
import { linkArchitecture } from '../site-frame.js';
import { icon } from '../icons.js';
import { dialogueName } from '../../runtime/agent/voice-profile.mjs';
import { companionLimit } from '../../runtime/agent/companion-profile.mjs';

const errors = {
  RUNTIME_UNAVAILABLE: '语音服务暂时连不上，请稍后再试。',
  LIMIT: '本次体验已达上限，请稍后再试。',
  BUSY: '刚才那句话还没发出去，稍等一下再发。',
  PROFILE_MISMATCH: '没有接通小关，已结束这次连接。请重试。',
  CONNECT_TIMEOUT: '小关这次没接上，请重新连接。',
  NO_ROOM: '通话没接通，消息还没发出。请重新发送。',
  TURN_REJECTED: '小关没有收到这条消息，请重新发送。',
  MODEL_CONFIRMATION_FAILED: '这个模型暂时没接通，请换个模型或重试。',
  CONNECTION_ENDED: '连接中断了。重新发消息或开麦，就能开始新对话。',
  REPLY_UNAVAILABLE: '小关暂时答不上来。请稍后再试，或换个模型。',
  SPEECH_RECOGNITION_UNAVAILABLE: '语音识别暂时不可用，请改用打字。',
  SPEECH_OUTPUT_UNAVAILABLE: '小关的声音没有加载成功，请稍后重试。',
};
const states = { idle: '麦克风已关闭', connecting: '正在接通…', listening: '已接通',
  hearing: '小关在听', thinking: '小关在想…', speaking: '小关在说话', ended: '对话已结束' };

// Clean only unambiguous restarts at clause boundaries in the displayed ASR.
// Keep deliberate repetition, quoted speech, typed input and gesture detection intact.
export function displayTranscript(text = '') {
  return text.trim().replace(/(^|[，,。！？!?；;]\s*)(你|我|您|我们|你们)\2(?=能|可以|想|需要|准备|打算|觉得|希望)/gu, '$1$2');
}

export function bindCompanionEvents(stage) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const $ = key => stage.querySelector('[data-xm-' + key + ']');
  const log = $('log');
  const input = $('input');
  const mic = $('mic');
  const send = $('form').querySelector('button');
  const poseButtons = [...stage.querySelectorAll('button[data-pose]')];
  const pauseIcon = $('motion').innerHTML;
  const base = import.meta.env?.VITE_VOICE_RUNTIME_URL || window.__VOICE_RUNTIME_URL;
  const prepare = () => prepareCompanion(base, signal).catch(() => '');
  let runtime = prepare();
  let call, audio, model, timer, waitingSince, connectedAt, phase, remote, pendingInput;
  let micRequest, hasMic = false, sending = false, stopped = false;

  function notice(message = '') {
    $('notice').textContent = message;
    $('notice').hidden = !message;
  }

  const captions = new CaptionTrack(text => {
    if ($('caption').textContent !== text) $('caption').textContent = text;
    $('caption').hidden = !text;
  });

  void warmSpeech();
  const portrait = new Portrait($('screen'), {
    signal,
    sample: () => {
      const shape = audio?.sample();
      if (audio && !stopped) {
        if (shape && $('screen').dataset.driver !== audio.driver) $('screen').dataset.driver = audio.driver;
        captions.sample(audio.context.currentTime, shape?.energy || 0);
      }
      return shape;
    },
    onRate: fps => { $('rate').textContent = fps + ' 帧/秒'; },
    onError: name => {
      $('video-error').textContent = name ? '这个动作暂时没加载好，请再点一次。' : '画面加载失败，仍可打字或开麦。';
      $('video-error').hidden = false;
      if (!name) {
        $('rate').textContent = '';
        stage.toggleAttribute('data-video-failed', true);
        $('motion').hidden = true;
        $('reload').hidden = false;
        for (const button of poseButtons) button.disabled = true;
      }
    },
    onGesture: name => {
      for (const button of poseButtons) button.classList.toggle('active', name === button.dataset.pose);
    },
  });

  function motion(paused) {
    portrait.pause(paused);
    stage.toggleAttribute('data-paused', paused);
    const label = paused ? '继续播放画面' : '暂停画面';
    $('motion').title = label;
    $('motion').setAttribute('aria-label', label);
    $('motion').innerHTML = paused ? icon('play', 18) : pauseIcon;
    if (paused) $('rate').textContent = '已暂停';
    else $('rate').textContent = '';
  }
  $('reload').onclick = () => {
    stage.toggleAttribute('data-video-failed', false);
    $('reload').hidden = $('video-error').hidden = true;
    $('motion').hidden = false;
    for (const button of poseButtons) button.disabled = false;
    motion(false);
    void portrait.start();
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) motion(true);
  $('motion').onclick = () => motion(!portrait.paused);
  for (const button of poseButtons) button.onclick = () => {
    linkArchitecture(stage, 'companion', 'motion');
    $('video-error').hidden = true;
    if (portrait.paused) motion(false);
    void portrait.gesture(button.dataset.pose);
  };

  function refresh(next = phase) {
    phase = portrait.phase = next;
    stage.dataset.phase = next;
    const openingMic = Boolean(micRequest && !call);
    stage.toggleAttribute('data-opening-mic', openingMic);
    $('status').textContent = openingMic ? '正在打开麦克风…'
      : next === 'listening' && hasMic ? '开麦中' : states[next];
    $('time').hidden = !call;
    $('end').hidden = !call && !micRequest;
    $('end-label').textContent = !connectedAt ? '取消' : '结束通话';
    $('stop').hidden = !call || !['speaking', 'thinking'].includes(next);
    $('model').disabled = Boolean(call || micRequest);
    send.disabled = !input.value.trim() || sending || Boolean(micRequest);
    mic.disabled = Boolean(micRequest || sending);
    mic.setAttribute('aria-pressed', String(hasMic));
    mic.innerHTML = icon(hasMic ? 'mute' : 'mic') + (hasMic ? '关闭我的麦克风' : micRequest ? '正在开麦…' : call ? '打开麦克风' : '开麦聊天');
    mic.title = hasMic ? '只关闭你的麦克风，小关会继续说话' : '打开麦克风和小关说话';
    for (const b of stage.querySelectorAll('[data-starter]')) b.disabled = Boolean(sending || micRequest);
  }

  function line(who, text, partial, label = who === 'user' ? '你' : '小关') {
    if (!text) return;
    const nearEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 64;
    if (!partial) {
      partial = document.createElement('div');
      partial.className = 'companion-message ' + who;
      const name = document.createElement('span');
      name.textContent = label;
      partial.append(name, document.createElement('p'));
      log.append(partial);
      log.hidden = false;
      $('start').hidden = true;
    }
    partial.lastElementChild.textContent = text;
    if (nearEnd || who === 'user') log.scrollTop = log.scrollHeight;
    return partial;
  }

  function markUnfinished(reason) {
    if (!remote) return;
    const nearEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 64;
    const note = document.createElement('small');
    note.textContent = reason;
    remote.append(note);
    remote = null;
    if (nearEnd) log.scrollTop = log.scrollHeight;
  }

  function stopReply() {
    stopped = true;
    audio?.silence(true);
    markUnfinished('这条回复已打断');
    captions.clear();
  }

  function receive(event) {
    const { type, transcript, text } = event;
    if (type === 'agent_joined' || type === 'model_fallback') {
      model = effectiveModels(event, model);
      $('active').textContent = [dialogueName(model.fastModel), model.modelSource].filter(Boolean).join(' · ');
      if (type === 'model_fallback') notice('已切到 DeepSeek V4.1 Flash' + (model.partialReply ? '，请再说一遍。' : '。'));
    }
    if (type === 'speech_started' || type === 'barge_in') {
      if (type === 'barge_in') stopReply();
      else captions.clear();
      refresh('hearing');
    }
    if (type === 'final_transcript' && transcript) {
      line('user', displayTranscript(transcript), null, '你（语音）');
      const action = requestGesture(transcript);
      if (action && !portrait.paused) void portrait.gesture(action);
    }
    if (type === 'speech_stopped' && phase === 'hearing') refresh('listening');
    if (type === 'thinking') {
      stopped = false;
      refresh(type);
    }
    if (type === 'speaking' && !stopped) {
      audio.silence(false);
      refresh(type);
    }
    if (type === 'listening' && phase !== 'connecting') {
      captions.clear();
      refresh(type);
    }
    if (type === 'tts_text_delta' && !stopped) {
      remote = line('assistant', transcript, remote);
    }
    if (type === 'spoken_caption' && !stopped && ['speaking', 'thinking'].includes(phase)) {
      captions.update(text);
    }
    if (type === 'tts_text' && !event.interrupted && !stopped) {
      line('assistant', text, remote);
      remote = null;
      if (phase === 'speaking' && $('caption').hidden) captions.update(text || '');
    }
    if (type === 'interrupted' && phase === 'speaking') {
      stopReply();
      refresh('listening');
    }
    if (type === 'error') end(errors[event.code] || '服务暂时不可用，请稍后重试。');
    if (type === 'ended') end();
  }

  // On compact phones the message list sits below the composer. Reveal the
  // first pending line without scrolling the call controls off the top.
  const phone = matchMedia('(max-width: 567px)');
  function reveal(target) {
    if (!phone.matches) return;
    const bottom = target.getBoundingClientRect().bottom;
    const offset = bottom - innerHeight + 8;
    if (offset > 0 && offset <= $('status').getBoundingClientRect().top) {
      window.scrollBy({ top: offset, behavior: 'instant' });
    }
  }

  // The first turn can spend several seconds waiting for a room. Show it
  // locally at once, but do not mark it as sent until the RPC is accepted.
  function restoreInput() {
    if (!pendingInput) return;
    const { node, text, submitted } = pendingInput;
    pendingInput = null;
    if (!input.value.trim()) input.value = text;
    if (submitted || input.value.trim() !== text) {
      node.firstElementChild.textContent = submitted ? '你 · 送达未确认' : '你 · 未发送';
    } else {
      node.remove();
      if (!log.childElementCount) {
        log.hidden = true;
        $('start').hidden = false;
      }
    }
  }

  function end(message = '') {
    const previous = call;
    const waiting = !connectedAt;
    micRequest?.track?.stop();
    restoreInput();
    call = micRequest = connectedAt = null;
    clearInterval(timer);
    audio?.close();
    audio = null;
    previous?.close();
    markUnfinished('通话结束，这条未播完');
    hasMic = sending = false;
    $('play').hidden = true;
    $('active').textContent = '';
    captions.clear();
    notice(message);
    refresh(waiting ? 'idle' : 'ended');
  }

  function clock() {
    if (!call) return;
    const elapsed = Math.floor((performance.now() - (connectedAt || waitingSince)) / 1000);
    if (!connectedAt) {
      $('time').textContent = elapsed ? '已等 ' + elapsed + ' 秒' : '';
      if (call.inRoom && phase === 'connecting' && $('status').textContent === states.connecting) {
        $('status').textContent = '等小关接听…';
      }
      return;
    }
    if (elapsed >= companionLimit) return end('3 分钟到了。再发一条消息就能开始新对话。');
    $('time').textContent = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  }

  function unlock() {
    if (audio) audio.resume();
    else audio = new ReplyAudio(blocked => { $('play').hidden = !blocked; });
  }

  function open() {
    linkArchitecture(stage, 'companion', 'call');
    if (call) return call;
    log.replaceChildren();
    log.hidden = true;
    $('start').hidden = false;
    model = null;
    stopped = false;
    const session = new CompanionSession({
      runtime, model: $('model').value,
      onAudio: track => { if (call === session) audio.attach(track); },
      onEvent: event => { if (call === session) receive(event); },
      onDisconnect: code => { if (call === session) end(errors[code]); },
    });
    call = session;
    waitingSince = performance.now();
    refresh('connecting');
    clock();
    timer = setInterval(clock, 1000);
    return session;
  }

  async function connect(session) {
    await session.connect();
    if (session !== call) return false;
    if (!connectedAt) {
      connectedAt = performance.now();
      clock();
      refresh('listening');
    }
    return true;
  }

  function failed(error) {
    if (error.message === 'RUNTIME_UNAVAILABLE') runtime = prepare();
    if (error.message === 'BUSY') { refresh('listening'); return notice(errors.BUSY); }
    end(errors[error.message] || '没能完成这次对话。请重新发送，或换个模型再试。');
  }

  async function submit(text) {
    if (!text || sending || micRequest) return;
    notice();
    sending = true;
    let session;
    try {
      unlock();
      session = open();
      const action = requestGesture(text);
      if (action && !portrait.paused) void portrait.gesture(action);
      if (phase === 'speaking' || remote) stopReply();
      captions.clear();
      const node = line('user', text, null, connectedAt ? '你 · 发送中' : '你 · 接通后发送');
      pendingInput = { node, text, submitted: false };
      if (input.value.trim() === text) input.value = '';
      refresh();
      if (!connectedAt) reveal(log);
      if (!await connect(session)) return;
      pendingInput.submitted = true;
      node.firstElementChild.textContent = '你 · 发送中';
      stopped = false;
      refresh('thinking');
      await session.command('text', text);
      if (call !== session) return;
      node.firstElementChild.textContent = '你';
      pendingInput = null;
    } catch (error) {
      if (session && call !== session) return;
      if (pendingInput && ['LIMIT', 'BUSY', 'TURN_REJECTED', 'NO_ROOM'].includes(error.message)) pendingInput.submitted = false;
      restoreInput();
      if (!input.value.trim()) input.value = text;
      failed(error);
      if (document.activeElement === document.body && document.hasFocus()) input.focus({ preventScroll: true });
      if (document.activeElement === input || document.activeElement === document.body) reveal($('form'));
    } finally {
      if (!session || call === session) {
        sending = false;
        refresh();
      }
    }
  }

  mic.onclick = async () => {
    if (micRequest || sending) return;
    if (hasMic) {
      call.stopMic();
      hasMic = false;
      refresh(phase === 'hearing' ? 'listening' : phase);
      return;
    }
    notice();
    const request = micRequest = {};
    refresh();
    let track, session;
    try {
      unlock();
      track = await openMicrophone();
      if (request !== micRequest) return track.stop();
      request.track = track;
      const first = !call;
      session = open();
      if (!await connect(session)) return track.stop();
      await session.publish(track);
      if (session !== call) return track.stop();
      hasMic = true;
      if (first) await session.command('greet');
    } catch (error) {
      track?.stop();
      if (request !== micRequest) return;
      if (session) failed(error);
      else {
        if (!call) {
          audio?.close();
          audio = null;
          $('play').hidden = true;
        }
        notice('没能打开麦克风。可以直接打字，或允许浏览器使用麦克风后再试。');
      }
    } finally {
      if (request === micRequest) {
        micRequest = null;
        refresh();
      }
    }
  };
  $('end').onclick = () => {
    end();
    const target = input.value.trim() ? input : mic;
    target.focus({ preventScroll: true });
  };
  $('play').onclick = () => audio?.resume();
  $('stop').onclick = () => {
    const active = call;
    stopReply();
    refresh('listening');
    void active.command('interrupt').catch(error => { if (active === call) failed(error); });
  };
  $('form').onsubmit = event => {
    event.preventDefault();
    void submit(input.value.trim());
  };
  input.oninput = () => { send.disabled = !input.value.trim() || sending || Boolean(micRequest); };
  for (const button of stage.querySelectorAll('[data-starter]')) {
    button.onclick = () => void submit(starters[Number(button.dataset.starter)][1]);
  }
  refresh('idle');
  return () => {
    lifecycle.abort();
    end();
  };
}
