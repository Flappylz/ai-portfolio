import './sources/transport.css';
import './styles.css';
import './cover.css';
import './demo-frame.css';
import './portfolio.css';
import './labs/catalog.css';
import './labs/lab.css';
import { rentals, rentalView } from './labs/projects.js';
import { loadLab } from './labs/loader.js';
import { watchNavigation, restoreCollection } from './navigation.js';
import { icon } from './icons.js';
import { asset, esc, syncImage } from './template.js';
import { appLauncher, portraitSources } from './portfolio.js';
import { shell as pageShell, demoReturn, linkArchitecture, resumeLink } from './site-frame.js';
import { newVoiceSettings } from './voice-defaults.js';
import { companionLabel, eventTitle, voiceHeadline, voiceSessionLabels } from './session-labels.js';
import { voiceDetails } from './voice-details.js';
import { nextVoiceStep } from './voice-progress.js';
import { visibleControl } from './visible-control.js';
import { conversationHeading, reviseFootballAnswer, startTextDemo, submitTextTurn, textDemoView } from './text-demo.js';
import { podcastName } from './data/product-names.js';
import { apps, companionProject, voiceScenarios } from './data/projects.js';
import { bindEpisode, stopAiSourcesAudio } from './ai-sources-case.js';
import { COMPANION_ACTIONS, createCompanionSandbox } from './companion/sandbox.js';
import { companionConfig } from './companion/config.js';
import { callError, callProgress, joinRoom, openCallInputs, prepareVoice, startClock, warmSignaling, watchFirstSound } from './voice-runtime.js';
import { confirmVoiceModels, effectiveModels, modelChoices } from './voice-models.js';
import { speechModel, astra, dialogueName } from '../runtime/agent/voice-profile.mjs';

const app = document.querySelector('#app');
const githubUrl = 'https://github.com/Flappylz';
const email = '760871196@qq.com';

const state = { modeId: 'discovery', status: 'draft', score: 0, input: '', response: '', deliveryChecks: [], deliverySummary: '', voiceScenario: 'carrier', voiceInput: '', voiceStatus: 'sandbox', voiceCallStatus: 'idle', voiceMuted: false, voiceSubtitleVisible: true, voiceStep: 0, voiceMessages: [], voiceConversation: [], voiceLogs: [], voiceLogQuery: '', voiceLogScope: 'all', voiceTraceStatus: 'not loaded', voiceTraceEvents: [], voiceTraceWriteQueue: Promise.resolve(), voiceLanguage: 'zh', voiceVoice: 'default', voiceInteractionType: 'voice_call', voiceModel: 'eleven_flash_v2_5', voiceModelSource: 'LiveKit Inference', voiceAgentModel: astra, voiceFastModel: astra, voiceSlowModel: astra, voiceSlowStatus: 'idle', voiceQualityPath: 'fast voice → slow validation', voiceAsrModel: speechModel, voiceAsrFallback: false, voiceRecognition: null, voiceRecognitionActive: false, voiceVad: 'silero_vad', voiceNoiseReduction: true, voiceAllowInterruption: true, voiceSilenceStrategy: false, voiceHangupStrategy: false, voiceVoiceprintRecognition: false, voiceGenderRecognition: false, voiceAddresseeAwareFiltering: false, voiceStartWithVoiceCall: false, voiceUserMessagePosition: 'right', voiceSessionRelevanceRejection: false, voiceMaxCallTime: 1800, voiceTone: 'neutral', voicePitch: 1, voiceEmotion: 'neutral', voiceStability: 0.5, voiceSimilarity: 0.75, voiceStyle: 0.2, voiceSpeed: 1, voiceVolume: 1, voicePreviewText: '请试听当前的 ElevenLabs 语音配置。', voiceOutputFormat: 'mp3_44100_128', voiceChunkSchedule: '50,120,160,290', voiceBargeIn: 'server_vad', voicePartial: '', voiceTtsText: '', voiceTtsPartial: '', voiceAmplitude: 0, voiceAudioContext: null, voiceAnalyserSources: [], voiceWaveFrame: null, voiceInsights: { emotion: '未启用', age: '未启用', gender: '未启用', confidence: null }, runtimeMode: 'sandbox', voiceApiState: 'sandbox / simulated', voiceLatency: { asr: null, intent: null, kb: null, slow: null, tts: null, e2e: null, interrupt: null }, voiceMetrics: { rtt: null, jitter: null, packetLoss: null, interrupt: null }, voiceSession: null, voiceRoom: null, voiceLocalTrack: null, voiceEventSocket: null, voiceTtsSocket: null, voiceAudio: null, voiceStatsTimer: null, voiceOutboundInit: false, events: [
  { time: '09:41:03', label: 'workspace initialized', tone: 'quiet' },
  { time: '09:41:11', label: 'agent schema loaded', tone: 'cyan' }
] };

const demoPreferences = {
  language: 'zh', voiceId: 'EXAVITQu4vr4xnSDxMaL', fastModel: astra, slowModel: astra,
  asrModel: speechModel, ttsModel: 'eleven_flash_v2_5',
  voiceConfig: {
    ...newVoiceSettings, groundedFastPath: true, volume: 1, speed: 1, stability: .5, similarity: .75, style: 0,
    tone: 'neutral', emotion: 'neutral', noiseReduction: true,
    outputFormat: 'pcm_22050', chunkSchedule: '50,120,160,290'
  }
};
let demoRoute = false;
let textRoute = false;
let textSession;
// Only keep the current scenario's text while switching modes in this tab.
let pausedText;
let micPublished = false;
let micPending = false;
let playbackBlocked = false;
let playbackRecovery = 'idle';
let traceQuery = 0;
let callClock;
let demoCallStartedAt = 0;
let demoCallEndedAt = 0;
let activeModels = null;
let agentConfirmed = false;
let startup;
let recordingAnswer;
const agentWaitSeconds = 20;
let agentJoinTimeout = null;
let callAttempt = 0;
const traceBatches = new Map();
const isDemo = () => demoRoute;

let voiceRouteController;
let selectedRuntime = '';
let probingRuntime = false;
const voiceRuntimeUrl = () => selectedRuntime;

async function prepareVoiceRoute(controller) {
  try {
    const primary = import.meta.env.VITE_VOICE_RUNTIME_URL || window.__VOICE_RUNTIME_URL;
    if (!import.meta.env.VITE_VOICE_RUNTIME_URL) warmSignaling('https://flappy-jjd6t72e.livekit.cloud', controller.signal);
    const runtime = await prepareVoice(primary, controller.signal, () => import('livekit-client'));
    if (controller.signal.aborted) return;
    selectedRuntime = runtime;
    probingRuntime = false;
    if (state.runtimeMode === 'sandbox') return;
    if (!runtime) {
      enterTextSandbox('语音服务暂时连不上。已切换到文字体验，你可以直接打字。');
      return;
    }
    state.voiceApiState = '语音服务就绪';
    render(true);
  } catch {
    if (controller.signal.aborted) return;
    probingRuntime = false;
    selectedRuntime = '';
    if (state.runtimeMode !== 'sandbox') enterTextSandbox('语音功能加载失败。已切换到文字体验，你可以直接打字。');
  }
}
const voiceRuntimeEndpoint = (path) => voiceRuntimeUrl() ? voiceRuntimeUrl().replace(/\/$/, '') + path : path;
const voiceRuntimeSocket = (path) => {
  const base = voiceRuntimeUrl();
  if (!base) return '';
  const url = new URL(base.replace(/^http/, 'ws').replace(/\/$/, '') + path);
  return url.toString();
};
const extLink = (href, label, className) => '<a class="' + (className || '') + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';

let settingsPanel;
const settingsOptions = {
  endpoint: voiceRuntimeEndpoint,
  read: () => demoPreferences,
  scenario: () => activeVoiceScenario().id,
  defaultVoiceId: () => activeVoiceScenario().defaultVoiceId || 'default',
  change(key, value) {
    if (key.startsWith('config.')) demoPreferences.voiceConfig[key.slice(7)] = value;
    else demoPreferences[key] = value;
    if (key === 'config.volume') {
      state.voiceVolume = value;
      document.querySelectorAll('[data-livekit-audio]').forEach((audio) => { audio.volume = value; });
    }
    if (!key.startsWith('config.') && !['connecting', 'connected'].includes(state.voiceCallStatus)) render(true);
  }
};

async function openVoiceSettings(button) {
  const currentRoute = voiceRouteController;
  try {
    const { createVoiceSettings } = await import('./voice-settings.js');
    if (currentRoute.signal.aborted || textSession) return;
    settingsPanel ??= createVoiceSettings(settingsOptions);
    const trigger = visibleControl(app, '[data-open-voice-settings]', button);
    if (trigger) settingsPanel.open(trigger);
  } catch {
    if (currentRoute.signal.aborted || textSession) return;
    const trigger = visibleControl(app, '[data-open-voice-settings]', button);
    if (trigger) trigger.textContent = '重新加载设置';
  }
}

function demoCallDuration() {
  const seconds = demoCallStartedAt ? Math.floor(((demoCallEndedAt || Date.now()) - demoCallStartedAt) / 1000) : 0;
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

function resetDemoCall() {
  textSession = null;
  micPublished = false;
  micPending = false;
  playbackBlocked = false;
  playbackRecovery = 'idle';
  traceQuery++;
  window.clearTimeout(agentJoinTimeout);
  agentJoinTimeout = null;
  state.voiceApiState = 'ready';
  state.voiceQualityPath = '准备回复时同步核验';
  clearInterval(callClock);
  demoCallStartedAt = 0;
  demoCallEndedAt = 0;
  activeModels = null;
  agentConfirmed = false;
  startup = null;
  state.voiceSession = null;
  state.voiceInput = '';
  state.voiceMuted = false;
  state.voiceConversation = [];
  state.voiceMessages = [];
  state.voiceLogs = [];
  state.voiceLogQuery = '';
  state.voiceLogScope = 'all';
  state.voiceTraceEvents = [];
  state.voiceTraceStatus = 'not loaded';
  state.voiceTraceWriteQueue = Promise.resolve();
  state.voiceStep = 0;
  state.voicePartial = '';
  state.voiceTtsPartial = '';
  state.voiceTtsText = '';
  state.voiceLatency = { asr: null, intent: null, kb: null, slow: null, tts: null, e2e: null, interrupt: null };
  state.voiceMetrics = { rtt: null, jitter: null, packetLoss: null, interrupt: null };
}

const brandName = '冯良泽 · AI 产品经理';
let activePage = '';
const companionGreeting = '你好，我是小满。想看我挥挥手，还是比个心？';
const newCompanionState = () => ({
  status: 'idle', connected: false, mic: false, micAvailable: false, subtitles: true, narration: false,
  actionOpen: true, pose: 'idle', queued: 0, sessionId: '', latency: null, rtcMs: null, subtitleUser: '',
  subtitleAssistant: companionGreeting, messages: [], events: [], action: 'idle',
  input: '', mode: 'sandbox', notice: '', actions: [], hasVideo: false, suppressMedia: false,
});
let companionState = newCompanionState();
let companionSpeech;
let companionSandbox;
let companionClient = null;
let companionTurnAt;
let companionMediaTimer;
let companionFrameRequest;
let onCompanionRoute = false;

function playCompanionSpeech(text) {
  if (!companionState.narration || !text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const session = companionState;
  utterance.lang = 'zh-CN';
  utterance.onstart = () => {
    if (companionState !== session || session.status === 'ended') return;
    companionEvent('browser_tts_start');
    companionRender();
  };
  utterance.onerror = ({ error }) => {
    if (companionState === session && session.status !== 'ended' && !['canceled', 'interrupted'].includes(error)) {
      session.narration = false;
      session.notice = '浏览器暂时无法朗读，你仍然可以打字、看字幕。';
      companionEvent('browser_tts_error', '可以继续看字幕', 'orange');
      companionRender();
    }
  };
  window.speechSynthesis.speak(utterance);
}

function startCompanionSandbox(notice = '') {
  companionState = { ...newCompanionState(), notice };
  companionSandbox = createCompanionSandbox({
    responseDelayMs: 220,
    actionDelayMs: 1150,
    onEvent: ({ type, data }) => {
      if (!companionState.narration && (type === 'tts_started' || type === 'speaking')) return;
      // The simulated transcript repeats the text the user just entered.
      // Show it once, and keep the raw events in the sandbox for diagnostics.
      if (!['status_changed', 'partial_transcript', 'speech_stopped', 'speaking'].includes(type)) {
        companionEvent(type, data.label || data.text);
      }
      if (type === 'tts_started' && !data.actionId) playCompanionSpeech(data.text);
      if (type === 'action_started') {
        playCompanionSpeech(COMPANION_ACTIONS.find(({ id }) => id === data.actionId)?.response);
      }
    },
    onState: (next) => {
      companionState.connected = next.connected;
      companionState.status = next.status;
      companionState.sessionId = next.sessionId;
      companionState.latency = next.firstTokenLatencyMs;
      companionState.action = next.currentAction?.id || 'idle';
      companionState.queued = next.actionQueue.length;
      if (next.currentAction) companionState.pose = next.currentAction.id;
      companionState.messages = next.messages;
      const latestUser = next.messages.findLast(({ role }) => role === 'user');
      const latestAssistant = next.messages.findLast(({ role }) => role === 'assistant');
      // The reply queue can be faster than the gestures. Label the visible frame.
      companionState.subtitleUser = next.currentAction?.prompt || latestUser?.text || '';
      companionState.subtitleAssistant = next.currentAction?.response || latestAssistant?.text || companionGreeting;
      companionRender();
    },
  });
  void companionSandbox.startSession();
}

function shell(content) {
  return pageShell(content, activePage);
}

function companionEvent(type, label = '', tone = 'rose') {
  companionState.events.unshift({ time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), type, label, tone });
  companionState.events = companionState.events.slice(0, 16);
}
function companionRenderMessage(role, text) {
  return '<div class="companion-message ' + role + '"><span>' + (role === 'user' ? '你' : '小满') + '</span><p>' + esc(text) + '</p></div>';
}
function companionView() {
  const { mode, connected, status, micAvailable, mic, narration, action, actionOpen, subtitles, hasVideo, suppressMedia } = companionState;
  const live = mode === 'live';
  const pose = !live && status !== 'ended' && COMPANION_ACTIONS.find(a => a.id === companionState.pose);
  const artName = pose?.id || 'companion';
  const connecting = mode === 'connecting';
  const label = live ? 'MYNAH · WEBRTC' : connecting ? 'MYNAH · 连接中' : '文字模拟';
  const actions = live ? companionState.actions.map((id) => ({ id, label: COMPANION_ACTIONS.find((item) => item.id === id)?.label || id })) : COMPANION_ACTIONS;
  const disabled = connected ? '' : ' disabled';
  const actionButtons = actions.map(({ id, label }) => '<button type="button" class="companion-action-chip' + (action === id ? ' active' : '') + '" data-companion-action="' + esc(id) + '"' + (pose?.id === id ? ' aria-current="true"' : '') + disabled + '>' + esc(label) + '</button>').join('');
  const events = companionState.events.map((event) => '<li><time>' + esc(event.time) + '</time><b class="companion-event-dot ' + esc(event.tone) + '"></b><span><strong title="' + esc(event.type) + '">' + esc(eventTitle(event.type, mode)) + '</strong>' + esc(event.label) + '</span></li>').join('');
  const messages = companionState.messages.slice(-8).map((message) => companionRenderMessage(message.role, message.text)).join('');
  const latency = companionState.latency == null ? '还没有回复' : companionState.latency + ' ms';
  const statusLabel = connecting ? '正在连接' : companionLabel(companionState);
  const rtc = live ? '<span>连接用时 <b>' + companionState.rtcMs + ' ms</b></span>' : '';
  const liveButton = companionConfig.endpoint && (!live || status === 'ended') && !connecting ? '<button type="button" class="companion-action-chip" data-companion-live>连接 Mynah</button>' : '';
  const restart = !live && !connecting && status === 'ended';
  const sandboxButton = live || connecting ? '<button type="button" class="companion-action-chip" data-companion-sandbox>重新开始模拟</button>' : '';
  const micDisabled = !connected || (live && !micAvailable) ? ' disabled' : '';
  const stageBadge = pose ? pose.label + (companionState.queued ? ' · 还有 ' + companionState.queued + ' 个动作' : '') : statusLabel;
  const avatarClass = ['companion-avatar-window', status, live ? 'mynah' : '', hasVideo ? 'media-ready' : '', suppressMedia ? 'media-suppressed' : '', live ? '' : 'action-' + action].join(' ');
  const modeStatus = `<div class="companion-topbar-status" data-companion-ui="status">
    <span class="companion-mode-chip">${label}</span>
    <span class="companion-connection"><i></i>${connected ? (live ? 'WebRTC 已连接' : mic ? '麦克风已开启' : '麦克风未开启') : statusLabel}</span>
    ${liveButton}${sandboxButton}</div>`;
  const session = `<details class="companion-inspector"><summary>对话状态与回复用时</summary>
    <div data-companion-ui="session"><p>${esc(companionState.sessionId || '尚未建立')} · ${live ? 'Mynah WebRTC' : connecting ? '正在连接 Mynah' : '本机模拟'}</p>
      <p>${live ? '首句字幕出现前的等待时间' : '模拟回复用时（含预设等待）'}　${latency} ${rtc}</p>
      <ol class="companion-state-list">${[['idle','待机'],['listening',mic ? '聆听' : '等待消息'],['thinking','思考'],['speaking',live || narration ? '播报' : '回复'],['ended','结束']].map(([id, name]) => `<li class="${status === id ? 'active' : ''}">${name}</li>`).join('')}</ol>
    </div></details>`;
  const form = `<div class="companion-input-row">
    <input data-companion-input aria-label="输入给小满的消息" value="${esc(companionState.input)}" placeholder="${restart ? '本次会话已结束' : live ? '给小满发消息' : '给小满发一句话'}" maxlength="500"${disabled}>
    <button type="button" data-companion-send${disabled}>发送 ${icon('arrow',16)}</button></div>`;
  return shell(`<section class="companion-stage section-pad" data-companion-status="${status}" data-companion-mode="${mode}">
    ${demoReturn(companionProject.id, companionProject.productTitle, '', restart ? 'end' : 'actions')}
    <header class="companion-topbar demo-heading">
      <div><h1 class="portfolio-page-title">${companionProject.productTitle}</h1>
        <p>${live ? '和小满实时通话，或点选一个动作。' : '给小满发一句「挥挥手」，看看她怎么回应。'}</p></div>${modeStatus}
    </header>
    <div class="companion-workspace">
      <section class="companion-center" aria-label="数字人互动舞台">
        <div class="${esc(avatarClass)}">
          <img data-companion-art src="${asset('assets/gallery/' + artName + '.webp')}" alt="${pose ? '小满正在' + pose.label : '数字人小满'}" width="623" height="414" fetchpriority="high">
          <video class="companion-video" data-companion-video autoplay playsinline aria-hidden="${!live}" aria-label="小满的实时画面和声音"></video>
          <div class="companion-avatar-badge" data-companion-ui="badge"><b>${stageBadge}</b></div><div class="companion-breath-indicator"><i></i><i></i><i></i></div>
        </div>
        <div class="companion-subtitles" data-companion-ui="subtitles"${subtitles && !restart ? '' : ' hidden'} aria-live="polite">
          <div class="companion-subtitle-row user"><span>你</span><p>${esc(companionState.subtitleUser || (mic ? '请说话，或直接打字。' : '请打字，或点击「开麦」说话。'))}</p></div>
          <div class="companion-subtitle-row assistant"><span>小满</span><p>${esc(companionState.subtitleAssistant || '…')}</p></div></div>
      </section>
      <section class="companion-side companion-side-right" aria-label="和小满聊天"><div class="companion-panel-title"><h2>和小满聊天</h2>
        <span data-companion-ui="stage-status">${statusLabel}</span></div>
        ${form}
        <div class="companion-floating-dock" data-companion-ui="dock" role="group" aria-label="互动设置">
          ${restart ? '<button type="button" class="companion-dock-button" data-companion-sandbox>重新开始模拟</button>' : `
          <button type="button" class="companion-dock-button${mic ? ' active' : ''}" data-companion-mic aria-label="${mic ? '关闭麦克风' : '开启麦克风'}" aria-pressed="${mic}"${micDisabled}>${mic ? "关麦" : "开麦"}</button>
          <button type="button" class="companion-dock-button" data-companion-action-toggle aria-controls="companion-actions" aria-expanded="${actionOpen}" aria-label="动作">动作</button>
          <button type="button" class="companion-dock-button" data-companion-subtitles aria-pressed="${subtitles}" aria-label="字幕">字幕</button>
          ${!live && !connecting && window.speechSynthesis ? `<button type="button" class="companion-dock-button" data-companion-narration aria-label="朗读回复" aria-pressed="${narration}"${disabled}>朗读</button>` : ''}
          ${live ? '<button type="button" class="companion-dock-button" data-companion-interrupt aria-label="打断小满">打断</button>' : ''}
          <button type="button" class="companion-dock-button danger" data-companion-hangup aria-label="结束会话"${connected || connecting ? '' : ' disabled'}>结束</button>`}
        </div>
        <div class="companion-action-panel" id="companion-actions" data-companion-ui="actions"${actionOpen && !restart ? '' : ' hidden'}>
          <div class="companion-panel-label">${live ? '动作指令' : '模拟动作'}</div>
          <div class="companion-actions-grid">${actionButtons || '<small>当前角色没有可用动作。</small>'}</div></div>
        <div class="companion-panel-title"><h2 class="recent-title">最近对话</h2></div>
        <div class="companion-messages" data-companion-ui="messages" role="region" aria-label="最近对话">${messages || '<p class="companion-empty">这里会显示你和小满最近的 8 条消息。</p>'}</div>
        ${session}
        <details class="companion-inspector"><summary>事件记录</summary><div class="companion-events" data-companion-ui="events"><ul>${events}</ul></div></details>
      </section>
    </div>
    <footer class="companion-footer" data-companion-ui="notice"><span>${esc(companionState.notice || (live ? 'Mynah 提供实时音视频和字幕。' : connecting ? '正在申请麦克风权限并连接音视频服务。' : companionConfig.endpoint ? '小满使用预设回复和动作，浏览器可以朗读回复。' : '小满的动作和回复都是预设的，浏览器可以朗读回复。这里暂不支持实时视频通话。'))}</span>
    ${live && !hasVideo ? '<button type="button" class="companion-action-chip" data-companion-play>播放音视频</button>' : ''}</footer></section>`);
}

function companionRender() {
  const stage = app.querySelector('.companion-stage');
  if (!stage || !onCompanionRoute) return;
  const template = document.createElement('template');
  template.innerHTML = companionView();
  const nextStage = template.content.querySelector('.companion-stage');
  if (stage.dataset.companionStatus !== nextStage.dataset.companionStatus) {
    linkArchitecture(stage, companionProject.id, nextStage.dataset.companionStatus === 'ended' ? 'end' : 'actions');
  }
  stage.dataset.companionStatus = nextStage.dataset.companionStatus;
  stage.dataset.companionMode = nextStage.dataset.companionMode;
  for (const slot of stage.querySelectorAll('[data-companion-ui]')) {
    const next = nextStage.querySelector(`[data-companion-ui="${slot.dataset.companionUi}"]`);
    if (slot.isEqualNode(next)) continue;
    if (slot.dataset.companionUi === 'messages') {
      // Keep the latest reply in view without pulling someone away from an older turn.
      const atEnd = slot.scrollHeight - slot.scrollTop - slot.clientHeight < 8;
      slot.replaceChildren(...next.childNodes);
      if (atEnd) slot.scrollTop = slot.scrollHeight;
      continue;
    }
    const focused = slot.contains(document.activeElement) ? document.activeElement : null;
    const buttons = [...slot.querySelectorAll('button')];
    const index = buttons.indexOf(focused);
    slot.replaceWith(next);
    if (index >= 0) next.querySelectorAll('button')[index]?.focus({ preventScroll: true });
  }
  const avatar = stage.querySelector('.companion-avatar-window');
  const art = avatar.querySelector('[data-companion-art]');
  const nextArt = nextStage.querySelector('[data-companion-art]');
  syncImage(art, nextArt);
  const avatarClass = nextStage.querySelector('.companion-avatar-window').className;
  if (avatar.className !== avatarClass) avatar.className = avatarClass;
  const input = stage.querySelector('[data-companion-input]');
  const nextInput = nextStage.querySelector('[data-companion-input]');
  if (input.value !== companionState.input) input.value = companionState.input;
  input.placeholder = nextInput.placeholder;
  input.disabled = nextInput.disabled;
  stage.querySelector('[data-companion-video]').setAttribute('aria-hidden', String(companionState.mode !== 'live'));
  stage.querySelector('[data-companion-send]').disabled = nextInput.disabled;
}

function stopCompanion() {
  const recognition = companionSpeech;
  companionSpeech = null;
  recognition?.abort();
  window.speechSynthesis?.cancel();
  const client = companionClient;
  companionClient = null;
  client?.close();
  companionSandbox?.destroy();
  companionSandbox = null;
  companionTurnAt = undefined;
  clearTimeout(companionMediaTimer);
  const video = app.querySelector('[data-companion-video]');
  if (video) {
    if (companionFrameRequest !== undefined) video.cancelVideoFrameCallback?.(companionFrameRequest);
    companionFrameRequest = undefined;
    video.pause();
    video.srcObject = null;
    video.muted = false;
  }
}

function endCompanion() {
  stopCompanion();
  Object.assign(companionState, {
    status: 'ended', connected: false, mic: false, narration: false, hasVideo: false, suppressMedia: false, action: 'idle',
  });
  companionEvent('ended');
  companionRender();
}

function suppressCompanionMedia() {
  const video = app.querySelector('[data-companion-video]');
  if (!video) return;
  video.muted = true;
  companionState.suppressMedia = true;
  clearTimeout(companionMediaTimer);
  if (companionFrameRequest !== undefined) video.cancelVideoFrameCallback?.(companionFrameRequest);
  companionFrameRequest = undefined;
  companionMediaTimer = setTimeout(() => {
    // Wait for a newly presented frame so a stalled track cannot reveal its old mouth pose.
    companionFrameRequest = video.requestVideoFrameCallback?.(() => {
      companionFrameRequest = undefined;
      companionState.suppressMedia = false;
      companionRender();
    });
  }, 300);
}

function companionLiveMessage(role, text, append = false) {
  const messages = companionState.messages;
  if (append && messages.at(-1)?.role === role) messages.at(-1).text += text;
  else messages.push({ role, text });
  companionState.messages = messages.slice(-32);
  const subtitle = role === 'user' ? 'subtitleUser' : 'subtitleAssistant';
  companionState[subtitle] = append ? companionState[subtitle] + text : text;
}

function handleMynahEvent({ type, kind, state, message }) {
  if (type === 'mynah_event') {
    if (message.type === 'event') {
      const wasSpeaking = companionState.status === 'speaking';
      if (['idle', 'listening', 'thinking', 'speaking'].includes(message.state)) companionState.status = message.state;
      if (message.event === 'user_speech_end') {
        companionTurnAt = performance.now();
        companionState.latency = null;
      }
      if (message.event === 'interrupted' && (wasSpeaking || companionState.suppressMedia)) suppressCompanionMedia();
      if (message.event === 'agent_speech_start') {
        const video = app.querySelector('[data-companion-video]');
        if (video) {
          video.muted = false;
          if (!video.requestVideoFrameCallback) companionState.suppressMedia = false;
        }
      }
      companionEvent(message.event || 'mynah', message.text || companionLabel(companionState), 'cyan');
    } else if (message.status === 'start') {
      companionState.subtitleAssistant = '';
      if (companionState.messages.at(-1)?.role === 'assistant') {
        // A reply that starts without a new user message gets its own transcript row.
        companionState.messages.push({ role: 'assistant', text: '' });
      }
    } else if (message.status === 'ing' && typeof message.text === 'string') {
      if (!companionState.subtitleAssistant && companionTurnAt !== undefined) {
        companionState.latency = Math.round(performance.now() - companionTurnAt);
        companionTurnAt = undefined;
      }
      companionLiveMessage('assistant', message.text, true);
      companionEvent('assistant_subtitle', message.text, 'cyan');
    } else if (message.status === 'user' && typeof message.text === 'string') {
      companionLiveMessage('user', message.text);
      companionEvent('user_transcript', message.text, 'cyan');
    }
  } else if (type === 'mic_unavailable') {
    companionState.micAvailable = false;
    companionState.mic = false;
    companionState.notice = '麦克风未开启，你可以继续打字。如需语音输入，请允许浏览器使用麦克风后重新连接。';
    companionEvent(type, companionState.notice, 'orange');
  } else {
    companionEvent(type, kind || state, 'cyan');
  }
  companionRender();
}

async function connectCompanionLive() {
  if (!companionConfig.endpoint || companionState.mode === 'connecting') return;
  stopCompanion();
  companionState = { ...newCompanionState(), mode: 'connecting', subtitleAssistant: '' };
  companionRender();
  const pendingSession = companionState;
  let client = null;
  function fallback(error) {
    if (!onCompanionRoute || companionState !== pendingSession || companionClient !== client) return;
    stopCompanion();
    startCompanionSandbox('暂时无法接通小满。已切换到文字模拟，可以继续打字。');
    companionEvent('live_unavailable', error.message, 'orange');
    companionRender();
  }
  try {
    const { createCompanionClient } = await import('./companion/client.js');
    if (!onCompanionRoute || companionState !== pendingSession || pendingSession.mode !== 'connecting' || pendingSession.status === 'ended') return;
    client = createCompanionClient({
      ...companionConfig,
      onEvent: handleMynahEvent,
      onStream(stream) {
        const video = app.querySelector('[data-companion-video]');
        if (!video) return;
        if (video.srcObject !== stream) video.srcObject = stream;
        if (stream) video.play().catch(() => {});
      },
      onError: fallback,
    });
    companionClient = client;
    const result = await client.connect();
    if (companionClient !== client) return;
    Object.assign(companionState, {
      mode: 'live', connected: true, sessionId: result.sessionId, actions: result.actions,
      rtcMs: result.rtcMs, micAvailable: result.micAvailable, mic: result.micAvailable,
    });
    companionEvent('rtc_connected', '音视频和字幕已连接', 'cyan');
    companionRender();
  } catch (error) {
    fallback(error);
  }
}

async function companionCommand(run) {
  const client = companionClient;
  try {
    await run(client);
    return companionClient === client;
  } catch (error) {
    if (companionClient === client) {
      companionEvent('control_error', error.message, 'orange');
      companionRender();
    }
    return false;
  }
}

function companionReply(text) {
  const value = String(text || '').trim();
  if (!companionState.connected) return;
  const input = app.querySelector('[data-companion-input]');
  if (!value) {
    input?.setCustomValidity('请先输入一句话，或选择动作。');
    input?.reportValidity();
    return;
  }
  input?.setCustomValidity('');
  companionState.input = '';
  if (input) input.value = '';
  if (companionState.action === 'idle') companionState.pose = 'idle';
  if (companionState.mode === 'live') {
    companionLiveMessage('user', value);
    companionState.latency = null;
    companionTurnAt = performance.now();
    if (companionState.status === 'speaking') suppressCompanionMedia();
    companionRender();
    void companionCommand((client) => client.chat(value));
  } else {
    window.speechSynthesis?.cancel();
    void companionSandbox.chat(value);
  }
}

async function companionAction(id) {
  if (companionState.mode === 'live') {
    if (!companionState.actions.includes(id)) return;
    if (await companionCommand((client) => client.action(id))) {
      companionState.action = id;
      companionEvent('action_accepted', COMPANION_ACTIONS.find(item => item.id === id)?.label || id, 'cyan');
      companionRender();
    }
  } else {
    const command = COMPANION_ACTIONS.find(a => a.id === id);
    if (command && companionState.connected) {
      window.speechSynthesis?.cancel();
      // A gesture selected from the toolbar should appear in the same transcript as a typed request.
      void companionSandbox?.chat(command.label);
    }
  }
}

function companionStartMic() {
  if (companionState.mode === 'live') {
    if (companionClient.setMic(!companionState.mic)) {
      companionState.mic = !companionState.mic;
      companionEvent('mic', companionState.mic ? '麦克风已开启' : '麦克风已静音', 'cyan');
      companionRender();
    }
    return;
  }
  if (!companionSandbox) return;
  if (companionSpeech) {
    companionSpeech.stop();
    return;
  }
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    companionState.notice = '这个浏览器不支持语音输入，你可以继续打字。';
    companionRender();
    return;
  }
  const recognition = new Recognition();
  companionSpeech = recognition;
  recognition.lang = 'zh-CN';
  recognition.interimResults = true;
  recognition.onstart = () => {
    if (companionSpeech !== recognition) return;
    companionState.mic = true;
    companionState.notice = '';
    window.speechSynthesis?.cancel();
    void companionSandbox.startListening();
  };
  recognition.onresult = (event) => {
    if (companionSpeech !== recognition) return;
    const result = event.results[event.results.length - 1];
    const transcript = result[0].transcript;
    if (result.isFinal) void companionSandbox.receiveVoiceTranscript(transcript);
    else {
      companionState.subtitleUser = transcript;
      companionRender();
    }
  };
  const finish = (error) => {
    if (companionSpeech !== recognition) return;
    companionSpeech = null;
    companionState.mic = false;
    if (error) companionState.notice = '语音识别暂时不可用，你可以继续打字。';
    companionSandbox.stopListening();
    companionRender();
  };
  recognition.onerror = () => finish(true);
  recognition.onend = () => finish(false);
  try { recognition.start(); } catch { finish(true); }
}

function bindCompanionEvents() {
  const stage = app.querySelector('.companion-stage');
  const input = stage.querySelector('[data-companion-input]');
  const video = stage.querySelector('[data-companion-video]');
  video.addEventListener('playing', () => {
    if (companionState.hasVideo) return;
    companionState.hasVideo = true;
    companionEvent('media_playing', '', 'cyan');
    companionRender();
  });
  input.addEventListener('input', () => { input.setCustomValidity(''); companionState.input = input.value; });
  COMPANION_ACTIONS.forEach(({ id }) => {
    const image = new Image();
    image.src = asset('assets/gallery/' + id + '.webp');
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) companionReply(input.value);
  });
  stage.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { dataset } = button;
    if ('companionLive' in dataset) void connectCompanionLive();
    if ('companionSandbox' in dataset) {
      stopCompanion();
      startCompanionSandbox();
      input.focus({ preventScroll: true });
    }
    if ('companionMic' in dataset) companionStartMic();
    if ('companionActionToggle' in dataset) {
      companionState.actionOpen = !companionState.actionOpen;
      companionRender();
      if (companionState.actionOpen && matchMedia('(max-width: 900px)').matches) {
        stage.querySelector('#companion-actions').scrollIntoView({ block: 'nearest' });
      }
    }
    if ('companionNarration' in dataset) {
      companionState.narration = !companionState.narration;
      if (companionState.narration) playCompanionSpeech(companionState.subtitleAssistant);
      else window.speechSynthesis?.cancel();
      companionRender();
    }
    if ('companionSubtitles' in dataset) {
      companionState.subtitles = !companionState.subtitles;
      companionRender();
    }
    if ('companionHangup' in dataset) {
      endCompanion();
      stage.querySelector('[data-companion-sandbox]')?.focus({ preventScroll: true });
    }
    if ('companionPlay' in dataset) void video.play().catch(() => {});
    if ('companionInterrupt' in dataset) {
      suppressCompanionMedia();
      companionRender();
      void companionCommand((client) => client.interrupt());
    }
    if ('companionAction' in dataset) {
      if (!input.value) input.setCustomValidity('');
      void companionAction(dataset.companionAction);
      if (matchMedia('(max-width: 740px)').matches) stage.querySelector('.companion-avatar-window')?.scrollIntoView({ block: 'nearest' });
    }
    if ('companionSend' in dataset) companionReply(input.value);
    companionRender();
  });
}

function contactView() {
  return shell(`<section class="section-pad portfolio-page contact-page">
    <header class="page-header folio-page-head">
      <h1 class="display-title">联系我</h1>
      <p class="folio-lede">欢迎聊聊 AI 产品岗位，或告诉我你对哪件作品感兴趣。</p>
    </header>
    <div class="contact-layout">
      <section class="contact-panel" aria-labelledby="email-title">
        <h2 id="email-title">电子邮件</h2>
        <a href="mailto:${email}" class="contact-address">${email}</a>
        <div class="page-actions"><a class="button primary" href="mailto:${email}">${icon('mail')} 写邮件</a>
          <button class="button" type="button" data-copy-email>${icon('copy')} 复制邮箱</button>
        </div>
        <div class="copy-feedback" role="status"></div>
      </section>
      <section class="resource-section" aria-labelledby="public-work">
        <h2 id="public-work">作品与资料</h2>
        <div class="contact-resources">
          ${resumeLink()}
          ${extLink(githubUrl, 'GitHub · Flappylz ' + icon('open',16), 'text-link')}
        </div>
        <div class="share-portfolio">
          <button class="text-link" type="button" data-copy-portfolio>${icon('copy',16)} 复制作品集链接</button>
          <p class="copy-feedback" role="status"></p>
        </div>
        <figure class="portfolio-qr">
          <img src="${asset('assets/portfolio-qr.svg')}" width="120" height="120" alt="作品集首页二维码">
          <figcaption>扫码在手机上<br>继续体验作品</figcaption>
        </figure>
      </section>
    </div>
  </section>`);
}

async function copyPortfolio(event) {
  const url = document.querySelector('link[rel=canonical]').href;
  const feedback = event.currentTarget.nextElementSibling;
  try {
    await navigator.clipboard.writeText(url);
    feedback.textContent = '作品集链接已复制';
  } catch {
    if (!feedback.isConnected) return;
    const link = document.createElement('a');
    link.href = link.textContent = url;
    feedback.replaceChildren('请长按或右键复制链接 ', link);
  }
}

async function copyEmail(event) {
  const panel = event.currentTarget.closest('.contact-panel');
  const feedback = panel.querySelector('.copy-feedback');
  try {
    await navigator.clipboard.writeText(email);
    feedback.innerHTML = icon('check', 16) + ' 邮箱地址已复制';
  } catch {
    if (!panel.isConnected) return;
    const range = document.createRange();
    range.selectNodeContents(panel.querySelector('.contact-address'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    feedback.textContent = '已选中邮箱地址，请使用系统的复制功能。';
  }
}

function activeVoiceScenario() { return voiceScenarios.find((item) => item.id === state.voiceScenario) || voiceScenarios[0]; }
let soundProbe;
function stopSoundProbe() {
  soundProbe?.stop?.();
  soundProbe = null;
}

function noteRemoteSound() {
  if (!startup || startup.times.sound != null) return;
  const ms = startup.mark('sound');
  stopSoundProbe();
  const readout = app.querySelector('[data-start-sound]');
  if (readout) readout.textContent = ms + ' ms';
}

function stopVoiceAnalyser() {
  stopSoundProbe();
  if (state.voiceWaveFrame) window.cancelAnimationFrame(state.voiceWaveFrame);
  state.voiceWaveFrame = null;
  state.voiceAnalyserSources.forEach((item) => {
    try { item.source.disconnect(); } catch {}
    try { item.sink?.disconnect(); } catch {}
  });
  state.voiceAnalyserSources = [];
  if (state.voiceAudioContext) state.voiceAudioContext.close().catch(() => {});
  state.voiceAudioContext = null;
  state.voiceAmplitude = 0;
}
function ensureVoiceAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!state.voiceAudioContext) {
    try { state.voiceAudioContext = new AudioContextClass(); }
    catch { return null; } // Keep calling available without the optional waveform.
  }
  if (state.voiceAudioContext.state === 'suspended') state.voiceAudioContext.resume().catch(() => {});
  return state.voiceAudioContext;
}
function updateVoiceWaveform() {
  const wave = document.querySelector('.call-wave');
  if (!wave) return;
  const bars = [...wave.querySelectorAll('i')];
  const samples = state.voiceAnalyserSources;
  let amplitude = 0;
  for (const item of samples) {
    item.analyser.getByteTimeDomainData(item.data);
    let sum = 0;
    for (const value of item.data) {
      const normalized = (value - 128) / 128;
      sum += normalized * normalized;
    }
    const level = Math.sqrt(sum / item.data.length);
    // Only count samples from the assistant. A subscribed track can be silent.
    if (item.element && level > 0.01) noteRemoteSound();
    amplitude = Math.max(amplitude, level);
  }
  const smoothed = state.voiceAmplitude * 0.72 + amplitude * 0.28;
  state.voiceAmplitude = smoothed;
  const active = smoothed > 0.018;
  wave.classList.toggle('sound-active', active);
  const pattern = [0.72, 1, 0.66, 0.9, 1.1, 0.78, 0.98, 0.62, 0.86];
  bars.forEach((bar, index) => {
    const level = active ? Math.min(1, smoothed * 5.6 * pattern[index % pattern.length]) : 0;
    bar.style.height = `${Math.round(6 + level * 30)}px`;
    bar.style.opacity = String(active ? 0.56 + level * 0.44 : 0.24);
  });
  const canvas = document.querySelector('.avatar-pulse-canvas');
  const avatarOrb = document.querySelector('.caller-orb');
  if (avatarOrb) {
    avatarOrb.style.setProperty('--voice-level', String(Math.min(1, smoothed * 5.6)));
    avatarOrb.style.setProperty('--voice-ripple', `${Math.round(1 + smoothed * 24)}px`);
    avatarOrb.style.setProperty('--voice-state-strength', state.voiceStatus === 'thinking' ? '.8' : state.voiceStatus === 'speaking' ? '1' : '.35');
  }
  if (canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const context = canvas.getContext('2d');
    if (context) {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const base = Math.min(rect.width, rect.height) * .28;
      const color = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#8ac9ff';
      const pulse = base * (1 + Math.min(.24, smoothed * 1.7));
      context.strokeStyle = color;
      context.globalAlpha = active ? .42 : .14;
      context.lineWidth = 1;
      context.beginPath();
      context.arc(centerX, centerY, pulse, -Math.PI * .75, Math.PI * .22);
      context.stroke();
      context.globalAlpha = active ? .22 : .08;
      context.beginPath();
      context.arc(centerX, centerY, pulse * 1.18, Math.PI * .18, Math.PI * 1.12);
      context.stroke();
      if (active) {
        context.fillStyle = color;
        for (let index = 0; index < 9; index += 1) {
          const angle = (performance.now() / 2600) + index * .71;
          const radius = pulse * (1.05 + (index % 3) * .08);
          const size = 1 + smoothed * 3 * ((index % 2) + .5);
          context.globalAlpha = .2 + smoothed * .55;
          context.beginPath();
          context.arc(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius, size, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.globalAlpha = 1;
    }
  }
  state.voiceWaveFrame = window.requestAnimationFrame(updateVoiceWaveform);
}
function addVoiceAnalyserForTrack(track, element) {
  if (!track?.mediaStreamTrack) return;
  const context = ensureVoiceAudioContext();
  if (!context) return;
  try {
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.74;
    const source = context.createMediaStreamSource(new MediaStream([track.mediaStreamTrack]));
    const sink = context.createGain();
    sink.gain.value = 0;
    source.connect(analyser);
    analyser.connect(sink);
    sink.connect(context.destination);
    state.voiceAnalyserSources.push({ source, analyser, sink, element, data: new Uint8Array(analyser.fftSize) });
    if (!state.voiceWaveFrame) state.voiceWaveFrame = window.requestAnimationFrame(updateVoiceWaveform);
  } catch { /* Playback must remain independent of waveform support. */ }
}
function removeVoiceAnalyserForElement(element) {
  if (!element) return;
  const matches = state.voiceAnalyserSources.filter((item) => item.element === element);
  matches.forEach((item) => {
    try { item.source.disconnect(); } catch {}
    try { item.sink?.disconnect(); } catch {}
  });
  state.voiceAnalyserSources = state.voiceAnalyserSources.filter((item) => item.element !== element);
}
function resetVoiceState(id) {
  const next = voiceScenarios.find((item) => item.id === id) || voiceScenarios[0];
  if (state.voiceScenario === id && (state.voiceMessages.length || state.voiceLogs.length)) return;
  if (state.voiceRoom) state.voiceRoom.disconnect();
  if (state.voiceRecognition) { try { state.voiceRecognition.abort(); } catch {} }
  stopVoiceAnalyser();
  if (state.voiceEventSocket) state.voiceEventSocket.close();
  if (state.voiceStatsTimer) window.clearInterval(state.voiceStatsTimer);
  if (!demoPreferences.voiceId || id !== state.voiceScenario) demoPreferences.voiceId = next.defaultVoiceId || 'default';
  state.voiceVoice = demoPreferences.voiceId;
  state.voiceScenario = id; state.voiceInput = ''; state.voiceStatus = next.direction === 'outbound' ? 'ringing' : 'idle'; state.voiceCallStatus = next.direction === 'outbound' ? 'ringing' : 'idle'; state.voiceStep = 0; state.voiceMessages = []; state.voiceConversation = []; state.voiceLogs = []; state.voiceLogQuery = ''; state.voiceLogScope = 'all'; state.voiceTraceStatus = 'not loaded'; state.voiceTraceEvents = []; state.voiceTraceWriteQueue = Promise.resolve(); state.voiceVolume = 1; state.voicePreviewText = '请试听当前的 ElevenLabs 语音配置。'; state.runtimeMode = isDemo() ? 'ready' : voiceRuntimeUrl() ? 'live' : 'sandbox'; state.voiceApiState = isDemo() ? '待接通' : voiceRuntimeUrl() ? 'live ready' : 'sandbox / simulated'; state.voicePartial = ''; state.voiceTtsText = ''; state.voiceTtsPartial = ''; state.voiceAsrFallback = false; state.voiceRecognition = null; state.voiceRecognitionActive = false; state.voiceInsights = { emotion: '未启用', age: '未启用', gender: '未启用', confidence: null }; state.voiceLatency = { asr: null, intent: null, kb: null, slow: null, tts: null, e2e: null, interrupt: null }; state.voiceMetrics = { rtt: null, jitter: null, packetLoss: null, interrupt: null }; state.voiceSlowStatus = 'idle'; state.voiceQualityPath = '准备回复时同步核验'; state.voiceSession = null; state.voiceRoom = null; state.voiceEventSocket = null; state.voiceStatsTimer = null; state.voiceOutboundInit = false;
}
function voiceScenarioView(id) {
  const scenario = activeVoiceScenario();
  const fastModel = isDemo() ? activeModels?.fastModel || demoPreferences.fastModel : state.voiceFastModel || state.voiceAgentModel;
  const slowModel = isDemo() ? activeModels?.slowModel || demoPreferences.slowModel : state.voiceSlowModel;
  const asrModel = isDemo() ? activeModels?.asrModel || demoPreferences.asrModel : state.voiceAsrModel;
  const ttsModel = isDemo() ? activeModels?.ttsModel || demoPreferences.ttsModel : state.voiceModel;
  const messages = state.voiceConversation.length ? state.voiceConversation.map((item) => '<div class="voice-message ' + item.role + '"><span>' + (item.role === 'user' ? '你' : '助手') + '<small>' + esc(item.time) + '</small></span><p>' + esc(item.text) + '</p></div>').join('') : '<div class="voice-empty">' + (scenario.direction === 'outbound' ? '接通后，教练会先问你是否方便参加测试。' : '接通后，小岚会先跟你打招呼。') + '</div>';
  if (textSession) {
    const dialogue = textDemoView({
      scenario, session: textSession, notice: state.voiceApiState, messages: state.voiceConversation,
    });
    return shell(`<section class="voice-screen section-pad text-demo">
      ${demoReturn(scenario.id, scenario.title, '', scenario.id === 'football' ? 'score' : 'text')}
      ${conversationHeading(scenario, true)}${dialogue}</section>`);
  }
  const logs = state.voiceLogs.slice(-6).reverse().map((item) => '<li><time>' + item.time + '</time><b class="event-dot ' + item.tone + '"></b><span>' + esc(item.label) + '</span></li>').join('');
  const currentWorkflowIndex = state.voiceStep > 0 ? Math.min(state.voiceStep - 1, scenario.workflow.length - 1) : -1;
  const steps = scenario.workflow.map((step, index) => '<div role="listitem" class="voice-step ' + (state.voiceStep >= index + 1 ? 'active ' : '') + (currentWorkflowIndex === index ? 'current' : '') + '"' + (currentWorkflowIndex === index ? ' aria-current="step"' : '') + '><b>0' + (index + 1) + '</b><span>' + step + '</span></div>').join('');
  const knowledge = scenario.knowledge.map(([title, description]) =>
    '<li><div><b>' + title + '</b><small>' + description + '</small></div></li>').join('');
  const metric = (value, unit) => Number.isFinite(value) ? '<b>' + value + ' <small>' + unit + '</small></b>' : '<b class="metric-null">—</b>';
  const pipelineStages = [
    ['01', '建立连接', 'LiveKit / ICE', '打开麦克风，进入通话房间，等待助手接听'],
    ['02', '采集语音', '麦克风', '检测你是否开始说话'],
    ['03', '实时识别', '语音识别', '把你说的话转成文字'],
    ['04', '理解问题', '对话模型', '判断能否直接回答，还需问清哪些细节'],
    ['05', '核对资料', '知识库和核验模型', '查找相关规则，核对适用条件'],
    ['06', '合成语音', 'ElevenLabs TTS', '合成第一段音频，开始播报'],
    ['07', '通话记录', '会话日志', '通话内容、用时和结束原因']
  ];
  const connecting = startup && (!micPublished || !agentConfirmed) && state.voiceStatus !== 'reconnecting' &&
    ['connecting', 'connected'].includes(state.voiceCallStatus);
  const pipelineIndex = state.voiceCallStatus === 'ended' ? 6
    : ['ringing', 'idle'].includes(state.voiceCallStatus) ? 0
    : connecting || state.voiceCallStatus === 'connecting' || state.voiceStatus === 'reconnecting' ? 0
    : state.voiceStatus === 'listening' ? 2
    : state.voiceStatus === 'thinking' ? (state.voiceStep >= 3 ? 4 : 3)
    : state.voiceStatus === 'speaking' ? 5
    : state.voiceStep >= scenario.workflow.length ? 6
    : state.voiceStatus === 'connected' ? Math.min(Math.max(state.voiceStep, 1), 5)
    : Math.min(1 + Math.max(0, state.voiceStep), 5);
  const pipelineCurrent = pipelineStages[pipelineIndex] || pipelineStages[0];
  const pipelineStrip = '<div class="architecture-live-strip" role="group" aria-label="通话处理进度"><div class="architecture-live-head"><span>当前处理阶段</span><b>0' + (pipelineIndex + 1) + ' / 07</b></div><div class="architecture-live-title"><strong>' + pipelineCurrent[1] + '</strong><span>' + pipelineCurrent[2] + '</span></div><div class="architecture-live-events"><span>这一步做什么</span><b>' + pipelineCurrent[3] + '</b></div><div class="architecture-pipeline" role="list">' + pipelineStages.map((stage, index) => '<div class="architecture-pipeline-node ' + (index < pipelineIndex ? 'done ' : '') + (index === pipelineIndex ? 'current' : '') + '" role="listitem"' + (index === pipelineIndex ? ' aria-current="step"' : '') + '><b>' + stage[0] + '</b><span>' + stage[1] + '</span></div>').join('') + '</div></div>';
  const { mic: micStatus, transport } = voiceSessionLabels(state, scenario.direction);
  const detailPages = voiceDetails({
    scenario, fastModel: dialogueName(fastModel), asrModel, ttsModel, transport, micStatus, session: state.voiceSession,
  });
  const captionRow = (who, text, placeholder, type) =>
    '<div class="live-subtitle ' + type + (text ? ' has-text' : ' placeholder') + '"><span>' + who + '</span><p>' + esc(text || placeholder) + '</p></div>';
  const latestUser = state.voiceConversation.findLast((item) => item.role === 'user')?.text;
  const demoCaptions = '<div class="voice-captions-area" role="group" aria-label="双向实时字幕">' +
    captionRow('你' + (state.voicePartial ? ' · 正在转写' : ''), state.voicePartial || latestUser, '你说的话会显示在这里', 'user') +
    captionRow('语音助手', state.voiceTtsPartial || state.voiceTtsText, '这里会显示助手的回复', 'assistant') + '</div>';
  const liveCaption = state.voiceSubtitleVisible ? demoCaptions : '';
  const avatar = scenario.avatar || { image: '', roleCode: 'VOICE / 00', shortRole: 'Voice Agent', alt: scenario.title, accent: 'cyan', signal: 'Realtime voice' };
  const traceSource = state.voiceTraceEvents.length ? state.voiceTraceEvents : isDemo() && state.voiceSession ? traceBatches.get(state.voiceSession.sessionId)?.display || [] : state.voiceLogs.map((item) => ({ type: 'ui', ts: item.time, label: item.label, tone: item.tone }));
  const traceQuery = state.voiceLogQuery.trim().toLowerCase();
  const filteredTrace = traceSource.filter((event) => {
    const scopeMatch = state.voiceLogScope === 'all' || event.type === state.voiceLogScope;
    const haystack = (event.type + ' ' + traceEventLabel(event)).toLowerCase();
    return scopeMatch && (!traceQuery || haystack.includes(traceQuery));
  });
  const traceRows = filteredTrace.slice().reverse().map((event) => '<li><time>' + esc(traceEventTime(event)) + '</time><b class="event-dot ' + (event.type === 'error' ? 'orange' : event.type === 'ended' ? 'quiet' : 'cyan') + '"></b><span>' + esc(traceEventLabel(event)) + '</span></li>').join('') || '<li class="trace-empty">暂无符合条件的记录</li>';
  const tracePanel = '<details class="observe-detail trace-query-panel" data-detail-key="trace"><summary>' + (isDemo() ? '会话日志' : 'SESSION LOG QUERY') + ' <span>' + filteredTrace.length + ' / ' + traceSource.length + '</span></summary><div class="trace-query-tools"><input type="search" placeholder="搜索事件、文本或错误码" value="' + esc(state.voiceLogQuery) + '" data-voice-log-query aria-label="搜索会话日志"><select data-voice-log-scope aria-label="按事件筛选日志"><option value="all" ' + (state.voiceLogScope === 'all' ? 'selected' : '') + '>全部事件</option><option value="partial_transcript" ' + (state.voiceLogScope === 'partial_transcript' ? 'selected' : '') + '>实时转写（ASR）</option><option value="final_transcript" ' + (state.voiceLogScope === 'final_transcript' ? 'selected' : '') + '>最终转写</option><option value="tts_text" ' + (state.voiceLogScope === 'tts_text' ? 'selected' : '') + '>播报文本（TTS）</option><option value="knowledge_hit" ' + (state.voiceLogScope === 'knowledge_hit' ? 'selected' : '') + '>知识库命中</option><option value="error" ' + (state.voiceLogScope === 'error' ? 'selected' : '') + '>错误</option></select><button type="button" class="trace-refresh" data-voice-trace-load ' + (!state.voiceSession?.sessionId ? 'disabled' : '') + '>刷新日志</button></div><div class="trace-query-status">' + esc(state.voiceTraceStatus === 'not loaded' ? '尚未载入' : state.voiceTraceStatus) + ' · 会话 ' + esc(state.voiceSession?.traceId || '尚未建立') + '</div><ul class="voice-log trace-query-results">' + traceRows + '</ul></details>';
  const conversationArchive = '<details class="observe-detail conversation-archive" data-detail-key="archive"><summary>' + (isDemo() ? '完整对话' : 'FULL CONVERSATION') + ' <span>' + state.voiceConversation.length + ' 条</span></summary><div class="archive-meta">按时间顺序查看你说的话和助手的回复</div><div class="archive-thread">' + messages + '</div></details>';
  const callActive = isDemo() ? ['connecting', 'connected'].includes(state.voiceCallStatus) || Boolean(state.voiceRoom) : ['connecting', 'connected', 'error'].includes(state.voiceCallStatus);
  const muteButton = callActive && state.runtimeMode !== 'sandbox' ? '<button class="call-action mute ' + (state.voiceMuted ? 'active' : '') + '" type="button" data-voice-mute' + (!micPublished || micPending ? ' disabled' : '') + ' aria-pressed="' + state.voiceMuted + '" aria-label="' + (state.voiceMuted ? '取消静音' : '静音') + '">' + (state.voiceMuted ? '取消静音' : '静音') + '</button>' : '';
  const endButton = callActive ? '<button class="call-action end" type="button" data-voice-end aria-label="结束通话">结束</button>' : '';
  const callButton = probingRuntime && state.runtimeMode !== 'sandbox'
    ? '<button class="call-action answer" type="button" disabled>正在连接</button>'
    : !voiceRuntimeUrl() ? '' : scenario.direction === 'outbound'
      ? (state.voiceCallStatus === 'ringing'
        ? '<button class="call-action answer" type="button" data-voice-answer aria-label="接听来电">接听</button><button class="call-action reject" type="button" data-voice-reject aria-label="拒接来电">拒接</button>'
        : '<button class="call-action answer" type="button" data-voice-answer>重新接听</button>')
      : '<button class="call-action answer" type="button" data-voice-call aria-label="开始拨号">拨号</button>';
  const callHeadline = connecting ? callProgress(startup.times, scenario.direction) : voiceHeadline(state, scenario.direction);
  const sessionReadout = `<span class="voice-call-timer" role="timer" aria-label="通话时长">${demoCallDuration()}</span>`;
  const modelLabel = state.runtimeMode === 'sandbox' ? '模拟通话设置'
    : activeModels?.switched ? '本次通话已切换到 DeepSeek V4.1 Flash'
    : agentConfirmed ? '本次通话使用的模型' : '准备使用的模型';
  const fastDisplay = esc(dialogueName(fastModel));
  const slowDisplay = esc(dialogueName(slowModel));
  const switchNote = activeModels?.switched
    ? '<small>GPT 额度不足或请求受限，本次通话已切换到 DeepSeek V4.1 Flash。' +
      (activeModels.partialReply ? '上一句可能没说完，可以请助手再说一遍。' : '下次接通时会再试你选的模型。') + '</small>'
    : '';
  const displayVoice = isDemo()
    ? ((activeModels?.voiceId || demoPreferences.voiceId) === scenario.defaultVoiceId ? scenario.defaultVoiceName : settingsPanel?.voiceName(activeModels?.voiceId || demoPreferences.voiceId) || demoPreferences.voiceId)
    : state.voiceVoice;
  const modelDetail = '<details class="observe-detail" data-detail-key="models"><summary>' + modelLabel +
    '</summary><div class="current-model-card"><div class="model-pair"><div><small>识别模型</small><b>' + esc(asrModel) + '</b></div><div><small>音色</small><b>' + esc(displayVoice) + '</b></div><div><small>' + (isDemo() ? '对话模型' : 'FAST / VOICE') + '</small><b>' + fastDisplay + '</b></div><div><small>' + (isDemo() ? '核验模型' : 'SLOW / VALIDATE') + '</small><b>' + slowDisplay + '</b></div></div>' + switchNote + '<small>回复方式 · ' + esc(state.voiceQualityPath) + '　语音合成 · ' + esc(ttsModel) + '　对话服务 · ' + esc(isDemo() ? activeModels?.modelSource || '待连接' : state.voiceModelSource) + '</small></div></details>';
  const latency = state.voiceLatency;
  const firstSpeech = latency.e2e ?? (isDemo() || [latency.asr, latency.intent, latency.tts].includes(null)
    ? null : latency.asr + latency.intent + latency.tts);
  const connectionTimes = startup ? `<section data-call-timing>
    <h3>接通用了多久</h3>
    <p class="archive-meta">从点击「${scenario.direction === 'outbound' ? '接听' : '拨号'}」开始计时。几项准备工作会同时进行，时间不用相加。</p>
    <dl class="call-timing-list">${[
      ['mic', '麦克风就绪'], ['credential', '拿到通话凭证'],
      ...(scenario.direction === 'outbound' ? [['answer', '确认接听']] : []),
      ['room', '连上通话房间'], ['agent', '助手加入'], ['sound', '检测到助手的声音'],
    ].map(([key, label]) => `<div><dt>${label}</dt><dd${key === 'sound' ? ' data-start-sound' : ''}>${startup.times[key] == null ? '—' : startup.times[key] + ' ms'}</dd></div>`).join('')}</dl>
    <p class="archive-meta">声音由浏览器检测，不含扬声器的播放延迟。横线表示还没测到。</p>
    <h3>对话与网络</h3>
  </section>` : '';
  const metricDetail = `<details class="observe-detail" data-detail-key="metrics"><summary>实时指标</summary>${connectionTimes}
    <div class="metric-grid realtime">
      <div><span>语音识别</span>${metric(latency.asr, 'ms')}</div>
      <div><span>对话模型</span>${metric(latency.intent, 'ms')}</div>
      <div><span>核验模型</span>${metric(latency.slow, 'ms')}</div>
      <div><span>查询知识库</span>${metric(latency.kb, 'ms')}</div>
      <div><span>合成首段语音</span>${metric(latency.tts, 'ms')}</div>
      <div><span>等到助手开口</span>${metric(firstSpeech, 'ms')}</div>
    </div>
    <div class="rtc-status-grid">
      <div><span>网络往返时间</span>${metric(state.voiceMetrics?.rtt, 'ms')}</div>
      <div><span>网络抖动</span>${metric(state.voiceMetrics?.jitter, 'ms')}</div>
      <div><span>丢包率</span>${metric(state.voiceMetrics?.packetLoss, '%')}</div>
      <div><span>打断播报用时</span>${metric(state.voiceMetrics?.interrupt, 'ms')}</div>
    </div>
    <p class="archive-meta">「等到助手开口」从你说完算到服务端开始播报，不含声音传到设备的时间。横线表示暂无数据。</p>
  </details>`;
  const incoming = scenario.direction === 'outbound';
  const hint = incoming ? '教练会先问你是否方便。说「可以」开始答题，说「不方便」结束测试。' :
    '先说「我的宽带一直断线」，等小岚答完，再问「本月账单怎么查」。';
  const observation = `<section class="voice-observe-panel" aria-label="对话进度与详情">
    <div class="call-guide"><h2>${callActive ? '通话中' : state.voiceCallStatus === 'ended' ? '通话回顾' : '可以这样试'}</h2>
      <p>${state.voiceCallStatus === 'ended' ? (state.voiceConversation.length ? '打开「完整对话」核对双方说了什么，也可以在「会话日志」里搜索关键词。' : '这次没有对话记录。你可以再试一次，或切换到文字体验。') : hint}</p>
      <div class="voice-workflow" role="list" aria-label="${incoming ? '五轮测试' : '来电处理流程'}">${steps}</div>
    </div>
    ${conversationArchive}
    ${modelDetail}${metricDetail}
    <details class="observe-detail" data-detail-key="pipeline"><summary>语音处理阶段</summary>${pipelineStrip}</details>
    <details class="observe-detail" data-detail-key="knowledge"><summary>知识库 <span>演示规则</span></summary><ul class="knowledge-list">${knowledge}</ul></details>
    <details class="observe-detail" data-detail-key="events"><summary>最近的通话事件 <span>${Math.min(6, state.voiceLogs.length)} 条</span></summary>
      <ul class="voice-log">${logs || '<li class="trace-empty">通话开始后，这里会显示最近的 6 条记录。</li>'}</ul></details>
    ${tracePanel}
  </section>`;
  return shell(`<section class="voice-screen section-pad" data-direction="${scenario.direction}">
    ${demoReturn(scenario.id, scenario.title, '', 'call')}${conversationHeading(scenario, false)}
    <div class="voice-console">
      <section class="voice-stage" aria-label="通话区">
        <div class="call-visual">
          <div class="call-session-strip">
            <span>${esc(transport)}</span>${sessionReadout}
          </div>
          <div class="caller-orb ${esc(state.voiceCallStatus)} ${esc(state.voiceStatus)} ${esc(avatar.accent)}">
            <canvas class="avatar-pulse-canvas" aria-hidden="true"></canvas><span class="avatar-aura" aria-hidden="true"></span>
            <div class="avatar-figure">
              <img class="avatar-figure-image idle" ${portraitSources(avatar.image, '230px')} alt="${esc(avatar.alt)}">
              <img class="avatar-figure-image speaking" ${portraitSources(avatar.speakingImage || avatar.image, '230px')} alt="" aria-hidden="true">
            </div>
          </div>
          <div class="call-wave ${esc(state.voiceStatus)}" data-audio-state="${esc(state.voiceStatus)}" aria-hidden="true">${'<i></i>'.repeat(9)}</div>
          <div class="call-name"><h2>${esc(scenario.agentName)}</h2>
            <strong class="voice-state" role="status" aria-live="polite"><span class="avatar-state-dot" aria-hidden="true"></span>${esc(probingRuntime ? '正在检查语音服务' : callHeadline)}</strong>
          </div>
        </div>
        <div class="call-actions" role="group" aria-label="通话控制">
          ${callActive ? '' : callButton}
          ${muteButton}${endButton}
          <button class="call-action caption-toggle" type="button" data-voice-captions aria-pressed="${state.voiceSubtitleVisible}" aria-label="${state.voiceSubtitleVisible ? '隐藏字幕' : '显示字幕'}">字幕</button>
          <button type="button" class="call-action voice-settings-trigger" data-open-voice-settings aria-haspopup="dialog"${probingRuntime ? ' disabled' : ''}>${icon('tune')}语音设置</button>
        </div>
        ${playbackBlocked && callActive ? `<div class="audio-rescue" role="status">
          <p>${playbackRecovery === 'retry' ? '请允许浏览器播放声音，然后重试。' : '浏览器暂时没有播放通话声音。你可以手动开启声音，也可以看字幕。'}</p>
          <button class="button" type="button" data-resume-call${playbackRecovery === 'pending' ? ' disabled' : ''}>${icon('speaker',16)}${playbackRecovery === 'retry' ? '重试' : '开启通话声音'}</button>
        </div>` : ''}
        <p class="mic-hint">${esc(micStatus)}</p>
        ${!callActive && state.voiceCallStatus !== 'ended' ? '<p class="call-privacy">LiveKit 传输声音，Nova-3 转写，' + fastDisplay + ' 生成回答，ElevenLabs 朗读。' + (fastModel === astra ? 'GPT 受限时改用 DeepSeek V4.1 Flash。' : slowModel === astra ? 'GPT-6.3 Astra 参与核验。' : '') + '请勿提供真实账号或验证码。</p>' : ''}
        ${liveCaption}
      </section>
      ${observation}
    </div>
    ${detailPages}
  </section>`);
}

function notFoundView() { return shell('<section class="page-intro section-pad portfolio-page"><h1>找不到这个页面</h1><div class="page-actions"><a class="button primary" href="#/projects">查看案例</a><a class="text-link" href="#/">回到首页 →</a></div></section>'); }

function voiceLog(label, tone) {
  state.voiceLogs.push({ time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), label, tone: tone || 'cyan' });
}
function addConversationMessage(role, text, source = 'live', meta = {}) {
  const value = String(text || '').trim();
  if (!value) return;
  const previous = state.voiceConversation.at(-1);
  if (previous && previous.role === role && previous.text === value && previous.source === source) return;
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  const message = { id: `${Date.now()}-${state.voiceConversation.length}`, time, role, text: value, source, ...meta };
  state.voiceConversation.push(message);
  state.voiceMessages.push({ role, text: value });
}
function browserSpeak(text) {
  if (!('speechSynthesis' in window)) { state.voiceStatus = 'connected'; render(true); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const attempt = callAttempt;
  if (!textSession) state.voiceStatus = 'speaking';
  utterance.onend = utterance.onerror = () => {
    if (attempt !== callAttempt || textSession) return;
    state.voiceStatus = 'connected';
    render(true);
  };
  utterance.lang = state.voiceLanguage === 'en' ? 'en-US' : state.voiceLanguage === 'ar' ? 'ar-SA' : 'zh-CN';
  utterance.rate = Number(state.voiceSpeed);
  window.speechSynthesis.speak(utterance);
  return utterance;
}
function recordDemoEvent(event, persist = false) {
  const session = state.voiceSession;
  if (!session || (event.sessionId && event.sessionId !== session.sessionId)) return;
  let batch = traceBatches.get(session.sessionId);
  if (!batch) {
    batch = { session, runtime: voiceRuntimeUrl(), events: [], display: [], queue: Promise.resolve(), timer: null };
    traceBatches.set(session.sessionId, batch);
  }
  const traceEvent = { ...event, eventId: event.eventId || crypto.randomUUID(), ts: event.ts || new Date().toISOString() };
  batch.display.push(traceEvent);
  if (!persist) return;
  batch.events.push(traceEvent);
  batch.timer ??= window.setTimeout(() => flushDemoEvents(batch), 2500);
}

async function flushDemoEvents(batch) {
  if (!batch) return;
  window.clearTimeout(batch.timer);
  batch.timer = null;
  const pending = batch.events.splice(0);
  if (!pending.length) return batch.queue;
  let sent = 0;
  const answer = batch.session === state.voiceSession ? recordingAnswer : null;
  batch.queue = batch.queue.then(async () => {
    await answer?.catch(() => {});
    for (let index = 0; index < pending.length; index += 30) {
      const events = pending.slice(index, index + 30);
      const response = await fetch(batch.runtime + '/api/voice/session/' + encodeURIComponent(batch.session.sessionId) + '/event', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ traceId: batch.session.traceId, events }),
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('TRACE_WRITE_HTTP_' + response.status);
      sent += events.length;
    }
    batch.error = null;
  }).catch((error) => {
    batch.events.unshift(...pending.slice(sent));
    batch.error = error.message;
  });
  return batch.queue;
}

async function finishVoiceCall(reason, update = true) {
  const session = state.voiceSession;
  const runtime = voiceRuntimeUrl();
  const batch = session && traceBatches.get(session.sessionId);
  const answer = recordingAnswer;
  recordingAnswer = null;
  window.clearTimeout(agentJoinTimeout);
  agentJoinTimeout = null;
  callAttempt += 1;
  window.clearInterval(state.voiceStatsTimer);
  state.voiceStatsTimer = null;
  state.voiceCallStatus = 'ended';
  state.voiceStatus = 'ended';
  clearInterval(callClock);
  demoCallEndedAt = Date.now();
  micPublished = micPending = false;
  playbackBlocked = false;
  playbackRecovery = 'idle';
  state.voiceLocalTrack?.stop();
  state.voiceLocalTrack = null;
  const room = state.voiceRoom;
  state.voiceRoom = null;
  document.querySelectorAll('[data-livekit-audio]').forEach((element) => {
    element.pause();
    element.srcObject = null;
    element.remove();
  });
  void room?.disconnect();
  state.voiceEventSocket?.close();
  state.voiceEventSocket = null;
  if (state.runtimeMode === 'sandbox') window.speechSynthesis?.cancel();
  stopVoiceAnalyser();
  if (update) render(true);
  if (session) {
    // Do not let a late /answer write reopen a session after /end.
    await answer?.catch(() => {});
    await flushDemoEvents(batch);
    if (batch?.events.length) await flushDemoEvents(batch);
    try {
      const response = await fetch(runtime + '/api/voice/end', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.sessionId, reason }), signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error('TRACE_END_HTTP_' + response.status);
    } catch (error) {
      if (update && state.voiceSession === session) voiceLog('通话已结束，暂时无法同步结束时间。', 'orange');
    }
  }
  if (update && session && state.voiceSession === session) await loadSessionTrace();
  if (batch?.error && update && state.voiceSession === session) {
    state.voiceTraceStatus += ' · 有事件待同步';
    render(true);
  }
  if (session && !batch?.error) traceBatches.delete(session.sessionId);
}

function postRoomTraceEvent(event) {
  if (!voiceRuntimeUrl() || state.runtimeMode !== 'live' || !state.voiceSession?.sessionId || !event?.type) return Promise.resolve();
  const sessionId = state.voiceSession.sessionId;
  const traceId = state.voiceSession.traceId;
  const request = () => fetch(voiceRuntimeEndpoint('/api/voice/session/' + encodeURIComponent(sessionId) + '/event'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...event, traceId, sessionId })
  }).then((response) => {
    if (!response.ok) throw new Error('TRACE_WRITE_HTTP_' + response.status);
  });
  state.voiceTraceWriteQueue = state.voiceTraceWriteQueue
    .catch(() => {})
    .then(request)
    .catch(() => {});
  return state.voiceTraceWriteQueue;
}
async function loadSessionTrace() {
  if (!voiceRuntimeUrl() || !state.voiceSession?.sessionId) {
    state.voiceTraceStatus = '暂无通话记录';
    render(true);
    return;
  }
  const sessionId = state.voiceSession.sessionId;
  const request = ++traceQuery;
  const current = () => request === traceQuery && sessionId === state.voiceSession?.sessionId;
  state.voiceTraceStatus = '正在读取…';
  render(true);
  try {
    const response = await fetch(voiceRuntimeEndpoint('/api/voice/session/' + encodeURIComponent(sessionId) + '/trace'), { signal: AbortSignal.timeout(10000) });
    if (!current()) return;
    const payload = await response.json();
    if (!current()) return;
    if (!response.ok) throw new Error(payload.error || 'TRACE_HTTP_' + response.status);
    state.voiceTraceEvents = Array.isArray(payload.events) ? payload.events : [];
    state.voiceTraceStatus = isDemo() ? `已读取 ${state.voiceTraceEvents.length} 条 · ${payload.persistence || '服务端'}` : `loaded ${state.voiceTraceEvents.length}`;
  } catch (error) {
    if (!current()) return;
    state.voiceTraceStatus = `服务暂时不可用，已保留 ${state.voiceLogs.length} 条本地事件`;
    voiceLog('暂时无法刷新通话记录。', 'orange');
  }
  render(true);
}
function traceEventLabel(event) {
  const value = event?.code || event?.text || event?.transcript || event?.reason || event?.label || '';
  return event?.type === 'ui' ? String(value || '会话事件').slice(0, 180) : [eventTitle(event?.type), value].filter(Boolean).join(' · ').slice(0, 180);
}
function traceEventTime(event) {
  if (!event?.ts) return '--:--:--';
  const parsed = Date.parse(event.ts);
  return Number.isNaN(parsed) ? String(event.ts).slice(0, 12) : new Date(parsed).toLocaleTimeString('zh-CN', { hour12: false });
}
function applyRuntimeEvent(event, source = 'runtime') {
  if (!event || typeof event !== 'object') return;
  if (isDemo()) {
    if (event.sessionId && event.sessionId !== state.voiceSession?.sessionId) return;
    if (source === 'runtime' && !['session_created', 'token_issued', 'ice_checking', 'call_answered', 'agent_joined'].includes(event.type)) return;
    if (source === 'runtime' && event.type === 'agent_joined' && state.voiceRoom) return;
    // The older trace store accepts only its original event types. Subsequent
    // metrics still persist the serving model; keep the switch in the local log.
    recordDemoEvent(event, source === 'room' && event.type !== 'model_fallback');
    if (state.voiceCallStatus === 'ended') return;
    if (source === 'runtime' && state.voiceRoom && event.type !== 'agent_joined') { render(true); return; }
    if (event.type === 'agent_joined') {
      agentConfirmed = true;
      startup?.mark('agent');
      if (micPublished) window.clearTimeout(agentJoinTimeout);
      activeModels = effectiveModels(event, activeModels);
    }
    if (event.type === 'model_fallback') activeModels = effectiveModels(event, activeModels);
    if (event.type === 'speech_started') {
      state.voiceLatency = { asr: null, intent: null, kb: null, slow: null, tts: null, e2e: null, interrupt: null };
      state.voiceQualityPath = '准备回复时同步核验';
    }
    state.voiceStep = nextVoiceStep(state.voiceScenario, state.voiceStep, event);
    if (event.type === 'knowledge_hit') {
      if (Number.isFinite(event.latencyMs)) state.voiceLatency.kb = event.latencyMs;
      if (event.source === 'grounded_fast_path') state.voiceQualityPath = '按已有规则回答';
    }
    if (event.type === 'error') {
      const message = callError(event.code);
      if (event.recoverable) {
        voiceLog(message + '正在重试。', 'orange');
        return;
      }
      enterTextSandbox(message + '已切换到文字体验。');
      return;
    }
    if (event.type === 'ended') { void finishVoiceCall(event.reason || 'agent'); return; }
  } else if (source === 'room') postRoomTraceEvent(event);
  if (!['tts_first_byte', 'audio', 'tts_text_delta'].includes(event.type)) voiceLog(eventTitle(event.type) + (event.type === 'error' && event.code ? ' · ' + String(event.code).slice(0, 96) : ''), event.type === 'error' ? 'orange' : 'cyan');
  if (event.type === 'error') {
    const code = String(event.code || event.message || 'runtime error');
    state.voiceStatus = 'error';
    state.voiceCallStatus = 'error';
    state.voiceApiState = code;

  }
  if (event.type === 'ringing') { state.voiceStatus = 'ringing'; state.voiceCallStatus = 'ringing'; }
  if (['dialing', 'ice_checking', 'connecting', 'room_joined'].includes(event.type)) { state.voiceStatus = 'connecting'; state.voiceCallStatus = 'connecting'; }
  if (event.type === 'agent_joined') { state.voiceStatus = 'connected'; state.voiceCallStatus = 'connected'; }
  if (['audio_track_ready', 'listening', 'speech_stopped'].includes(event.type)) { state.voiceStatus = 'connected'; state.voiceCallStatus = 'connected'; }
  if (event.type === 'speech_started' || event.type === 'partial_transcript') state.voiceStatus = 'listening';
  if (event.type === 'thinking' || event.type === 'tool_call') state.voiceStatus = 'thinking';
  if (event.type === 'deep_started') state.voiceSlowStatus = 'running';
  if (event.type === 'deep_result') { state.voiceSlowStatus = 'ready'; if (!isDemo()) state.voiceSlowModel = event.model || state.voiceSlowModel; if (state.voiceQualityPath !== '按已有规则回答') state.voiceQualityPath = event.trigger === 'partial' ? '已提前核验信息' : '准备回复时同步核验'; }
  if (event.type === 'deep_result_used') { state.voiceSlowStatus = 'used'; state.voiceQualityPath = '已采用核验结果'; }
  if (event.type === 'deep_error') { state.voiceSlowStatus = 'fallback'; if (state.voiceQualityPath !== '按已有规则回答') state.voiceQualityPath = '暂时无法核验'; }
  if (['speaking', 'tts_started'].includes(event.type)) state.voiceStatus = 'speaking';
  if (['barge_in', 'interrupted'].includes(event.type)) state.voiceStatus = 'interrupted';
  if (event.type === 'reconnecting') { state.voiceStatus = 'reconnecting'; state.voiceCallStatus = 'connecting'; }
  if (event.type === 'ended') { state.voiceStatus = 'ended'; state.voiceCallStatus = 'ended'; }
  if (event.ttfbMs != null) state.voiceLatency.tts = event.ttfbMs;
  const metrics = event.metrics || event.metric || event;
  for (const [key, target] of [['asrMs', 'asr'], ['llmMs', 'intent'], ['slowLlmMs', 'slow'], ['ttsTtfbMs', 'tts'], ['e2eMs', 'e2e']]) {
    if (metrics[key] != null) state.voiceLatency[target] = metrics[key];
  }
  for (const [key, target] of [['rtt', 'rtt'], ['jitter', 'jitter'], ['packetLoss', 'packetLoss'], ['interruptMs', 'interrupt']]) {
    if (metrics[key] != null) state.voiceMetrics[target] = metrics[key];
  }
  if (!isDemo() && event.step != null) state.voiceStep = event.step;
  if (event.partial || event.type === 'partial_transcript') state.voicePartial = event.partial || event.transcript || event.text || '';
  if (event.type === 'final_transcript' && (event.transcript || event.text)) { state.voicePartial = ''; addConversationMessage(event.role || 'user', event.transcript || event.text, 'asr', { model: event.asrModel || state.voiceAsrModel }); }
  if (event.type === 'tts_started') state.voiceTtsPartial = '';
  if (event.type === 'tts_text_delta') { state.voiceTtsPartial = event.transcript || event.text || state.voiceTtsPartial; state.voiceTtsText = state.voiceTtsPartial; }
  if (event.type === 'tts_text' || event.type === 'tts_started') { state.voiceTtsText = event.text || event.transcript || state.voiceTtsText; state.voiceTtsPartial = state.voiceTtsText; }
  if (event.transcript && event.role && !['partial_transcript', 'final_transcript', 'tts_text_delta', 'tts_text'].includes(event.type)) addConversationMessage(event.role, event.transcript, 'runtime');
  if (event.type === 'tts_text' && (event.text || event.transcript)) addConversationMessage(event.role || 'assistant', event.text || event.transcript, 'tts', { model: event.ttsModel || state.voiceModel });
  if (event.insights) state.voiceInsights = { ...state.voiceInsights, ...event.insights };
  if (!isDemo()) {
    if (event.agentModel) state.voiceAgentModel = event.agentModel;
    if (event.fastModel) { state.voiceFastModel = event.fastModel; state.voiceAgentModel = event.fastModel; }
    if (event.slowModel) state.voiceSlowModel = event.slowModel;
    if (event.asrModel) state.voiceAsrModel = event.asrModel;
    if (event.ttsModel) state.voiceModel = event.ttsModel;
    if (event.modelSource) state.voiceModelSource = event.modelSource;
  }
  if (event.emotion) state.voiceInsights = { ...state.voiceInsights, emotion: event.emotion, confidence: event.confidence || state.voiceInsights.confidence };
  if (event.age || event.gender) state.voiceInsights = { ...state.voiceInsights, age: event.age || state.voiceInsights.age, gender: event.gender || state.voiceInsights.gender, confidence: event.confidence || state.voiceInsights.confidence };
  render(true);
}
function subscribeRuntimeEvents(sessionId) {
  if (!voiceRuntimeUrl() || !sessionId) return;
  if (state.voiceEventSocket) state.voiceEventSocket.close();
  const socket = new WebSocket(voiceRuntimeSocket('/api/voice/events?sessionId=' + encodeURIComponent(sessionId)));
  state.voiceEventSocket = socket;
  socket.addEventListener('message', (event) => { if (state.voiceEventSocket !== socket) return; try { applyRuntimeEvent(JSON.parse(event.data), 'runtime'); } catch {} });
  socket.addEventListener('error', () => {
    if (state.voiceEventSocket === socket) voiceLog('通话记录暂时无法更新', 'orange');
  });
}
async function requestMicrophoneTrack() {
  const attempt = callAttempt;
  let pending;
  try {
    const { createLocalAudioTrack } = await import('livekit-client');
    if (attempt !== callAttempt) return null;
    pending = createLocalAudioTrack({ echoCancellation: true, noiseSuppression: state.voiceNoiseReduction, autoGainControl: true });
  } catch (error) {
    if (attempt !== callAttempt) return null;
    state.voiceApiState = 'microphone permission required';
    voiceLog('无法使用麦克风，请检查浏览器权限。', 'orange');
    return null;
  }
  let timeoutId;
  let timedOut = false;
  pending.then((track) => { if (timedOut) track.stop(); }).catch(() => {});
  try {
    const track = await Promise.race([
      pending,
      new Promise((_, reject) => { timeoutId = window.setTimeout(() => { timedOut = true; reject(new Error('MIC_PERMISSION_TIMEOUT')); }, 20000); })
    ]);
    window.clearTimeout(timeoutId);
    if (attempt !== callAttempt) { track.stop(); return null; }
    state.voiceApiState = 'microphone permission granted';
    state.voiceAsrFallback = false;
    voiceLog('已允许使用麦克风', 'lime');
    return track;
  } catch (error) {
    window.clearTimeout(timeoutId);
    if (attempt !== callAttempt) return null;
    state.voiceApiState = 'microphone permission required';
    voiceLog('无法使用麦克风，请检查浏览器权限。', 'orange');
    return null;
  }
}

async function toggleLiveMute() {
  const track = state.voiceLocalTrack;
  const attempt = callAttempt;
  if (!track || !micPublished || micPending) return;
  micPending = true;
  const current = () => attempt === callAttempt && state.voiceLocalTrack === track;
  const button = app.querySelector('[data-voice-mute]');
  if (button) button.disabled = true;
  try {
    const next = !track.isMuted;
    if (next) await track.mute();
    else await track.unmute();
    if (!current()) return;
    state.voiceMuted = track.isMuted;
    state.voiceApiState = state.voiceMuted ? 'live microphone muted' : 'live microphone ready';
    voiceLog(state.voiceMuted ? '麦克风已静音' : '麦克风已开启', 'cyan');
  } catch (error) {
    if (!current()) return;
    state.voiceMuted = track.isMuted;
    voiceLog('切换麦克风状态失败，请重试。', 'orange');
  } finally {
    if (current()) {
      micPending = false;
      render(true);
      app.querySelector('[data-voice-mute]')?.focus({preventScroll: true});
    }
  }
}

async function connectLiveKit(session, preloadedTrack = null, attempt = callAttempt) {
  if (!session?.token || !session.room || !session.serverUrl) throw new Error('LIVEKIT_SESSION_INCOMPLETE');
  const { Room, ConnectionState, RoomEvent, createLocalAudioTrack } = await import('livekit-client');
  if (attempt !== callAttempt) { preloadedTrack?.stop(); return; }
  if (state.voiceRoom) state.voiceRoom.disconnect();
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const selection = confirmVoiceModels(session.sessionId, session.requestedModels || modelChoices(demoPreferences), room.localParticipant);
  room.on(RoomEvent.Disconnected, () => selection.cancel());
  const outbound = activeVoiceScenario().direction === 'outbound';
  let accepted = !outbound;
  const waitingTracks = new Set();
  const current = () => attempt === callAttempt && state.voiceRoom === room;
  state.voiceRoom = room;
  room.on(RoomEvent.ConnectionStateChanged, (connectionState) => {
    if (state.voiceRoom !== room || attempt !== callAttempt) return;
    voiceLog('通话连接状态 · ' + connectionState, connectionState === ConnectionState.Connected ? 'lime' : 'cyan');
    if (connectionState === ConnectionState.Connected) startup?.mark('room');
    if (connectionState === ConnectionState.Connected && (!isDemo() || agentConfirmed)) {
      state.voiceCallStatus = 'connected';
      state.voiceStatus = 'connected';
    }
    if (connectionState === ConnectionState.Reconnecting) { state.voiceCallStatus = 'connecting'; state.voiceStatus = 'reconnecting'; }
    if (connectionState === ConnectionState.Disconnected && state.voiceCallStatus !== 'ended') {
      enterTextSandbox('通话已断开。已切换到文字体验，你可以直接打字。');
      return;
    }
    render(true);
  });
  room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
    if (state.voiceRoom !== room || attempt !== callAttempt) return;
    playbackBlocked = !room.canPlaybackAudio;
    if (!playbackBlocked) playbackRecovery = 'idle';
    render(true);
  });
  function attachRemote(track) {
    if (current() && track.kind === 'audio') {
      if (!accepted) { waitingTracks.add(track); return; }
      const media = track.attach();
      media.setAttribute('data-livekit-audio', 'true');
      media.autoplay = true;
      media.volume = Number(state.voiceVolume);
      document.body.appendChild(media);
      // Keep output on the native element. A suspended AudioContext must not silence calls.
      if (startup && startup.times.sound == null) {
        stopSoundProbe();
        const stop = watchFirstSound(track.mediaStreamTrack, () => {
          if (current() && soundProbe?.track === track) noteRemoteSound();
        });
        soundProbe = { track, stop };
      }
      addVoiceAnalyserForTrack(track, media);
      if (room.canPlaybackAudio === false) { playbackBlocked = true; render(true); }
      voiceLog('已收到助手的语音', 'lime');
    }
  }
  room.on(RoomEvent.TrackSubscribed, attachRemote);
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    waitingTracks.delete(track);
    if (soundProbe?.track === track) stopSoundProbe();
    if (track.kind === 'audio') {
      track.detach().forEach((element) => { removeVoiceAnalyserForElement(element); element.remove(); });
      if (state.voiceRoom === room) voiceLog('助手的语音已断开', 'quiet');
    }
  });
  room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
    if (state.voiceRoom !== room || (isDemo() && (topic !== 'voice-agent.events' || !participant?.isAgent))) return;
    try {
      const event = JSON.parse(new TextDecoder().decode(payload));
      if (event.type === 'agent_joined' && selection.manual) {
        if (!agentConfirmed) startup?.mark('agent');
        void selection.joined(event, participant);
        return;
      }
      applyRuntimeEvent(event, 'room');
    } catch {}
  });
  const confirm = async () => {
    const response = await fetch(voiceRuntimeEndpoint('/api/voice/answer'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: session.sessionId }), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('ANSWER_FAILED');
    if (!current()) return;
    startup?.mark('answer');
    accepted = true;
    for (const track of waitingTracks) attachRemote(track);
    waitingTracks.clear();
  };
  await joinRoom({
    connect: () => room.connect(session.serverUrl, session.token),
    confirm: outbound ? () => (recordingAnswer = confirm()) : null,
  });
  if (attempt !== callAttempt) { preloadedTrack?.stop(); await room.disconnect(); return; }
  if (selection.manual) {
    const joined = await selection.wait();
    if (!current()) { preloadedTrack?.stop(); await room.disconnect(); return; }
    applyRuntimeEvent(joined, 'room');
  }
  if (isDemo()) {
    demoCallStartedAt = Date.now();
    clearInterval(callClock);
    callClock = setInterval(() => {
      const clock = app.querySelector('.voice-call-timer');
      if (clock) clock.textContent = demoCallDuration();
    }, 1000);
  }
  let localTrack = preloadedTrack;
  try {
    if (!localTrack && isDemo()) throw new Error('MIC_PERMISSION_REQUIRED');
    if (!localTrack) localTrack = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: state.voiceNoiseReduction, autoGainControl: true });
    await room.localParticipant.publishTrack(localTrack);
    if (attempt !== callAttempt) { localTrack.stop(); await room.disconnect(); return; }
    state.voiceLocalTrack = localTrack;
    micPublished = true;
    if (agentConfirmed) window.clearTimeout(agentJoinTimeout);
    state.voiceMuted = localTrack.isMuted;
    state.voiceAsrFallback = false;
    state.voiceApiState = 'live microphone ready';
    addVoiceAnalyserForTrack(localTrack);
    voiceLog('开始传输麦克风声音', 'lime');
  } catch (error) {
    if (attempt !== callAttempt || room !== state.voiceRoom) { localTrack?.stop(); return; }
    // A browser can deny microphone permission while the LiveKit room and
    // remote Agent are already connected. Keep the session LIVE so receive
    // audio, ElevenLabs TTS and room telemetry remain usable. The mic button
    // stays available for a user-initiated retry.
    if (localTrack && state.voiceLocalTrack !== localTrack) localTrack.stop();
    if (isDemo()) throw error;
    voiceLog('无法使用麦克风，请检查浏览器权限。', 'orange');
    state.voiceApiState = 'live session / microphone permission required';
  }
  if (!isDemo()) {
    state.voiceCallStatus = 'connected';
    state.voiceStatus = 'connected';
  }
  startLiveKitStats(room);
  render(true);
}

function startLiveKitStats(room) {
  if (state.voiceStatsTimer) window.clearInterval(state.voiceStatsTimer);
  const sample = async () => {
    try {
      const publications = [];
      const collectAudioPublications = (participant) => {
        const source = participant?.audioTrackPublications || participant?.trackPublications;
        if (!source?.values) return;
        for (const publication of source.values()) {
          if (publication?.kind !== 'audio') continue;
          if (typeof publication.getRTCStatsReport === 'function' || typeof publication.track?.getRTCStatsReport === 'function') publications.push(publication);
        }
      };
      collectAudioPublications(room?.localParticipant);
      for (const participant of room?.remoteParticipants?.values?.() || []) collectAudioPublications(participant);
      const reports = await Promise.all(publications.map((publication) => Promise.resolve().then(() => {
        if (typeof publication.getRTCStatsReport === 'function') return publication.getRTCStatsReport();
        return publication.track?.getRTCStatsReport?.();
      }).catch(() => null)));
      if (room !== state.voiceRoom) return;
      const stats = reports.filter(Boolean).flatMap((report) => report?.values ? [...report.values()] : []);
      const pairs = stats.filter((item) => item.type === 'candidate-pair' && (item.selected || item.nominated || item.state === 'succeeded'));
      const pair = pairs[0] || stats.find((item) => item.type === 'candidate-pair');
      const inbound = stats.filter((item) => item.type === 'inbound-rtp' && (item.kind === 'audio' || item.mediaType === 'audio'));
      const packetCount = inbound.reduce((sum, item) => sum + (Number(item.packetsReceived) || 0) + (Number(item.packetsLost) || 0), 0);
      const lost = inbound.reduce((sum, item) => sum + (Number(item.packetsLost) || 0), 0);
      const jitter = inbound.map((item) => Number(item.jitter)).filter(Number.isFinite);
      const rtt = Number.isFinite(Number(pair?.currentRoundTripTime)) ? Math.round(Number(pair.currentRoundTripTime) * 1000) : null;
      const jitterMs = jitter.length ? Math.round(Math.max(...jitter) * 1000) : null;
      const loss = packetCount ? Number((lost / packetCount * 100).toFixed(2)) : null;
      state.voiceMetrics = { ...state.voiceMetrics, rtt, jitter: jitterMs, packetLoss: loss };
      state.voiceApiState = 'live telemetry';
      render(true);
    } catch { /* Stats are optional and remain null until a publication reports them. */ }
  };
  sample();
  state.voiceStatsTimer = window.setInterval(sample, 1500);
}
async function createRuntimeSession(mode, attempt = callAttempt) {
  const scenario = activeVoiceScenario();
  const runtime = voiceRuntimeUrl();
  const requestedModels = modelChoices(demoPreferences);
  const response = await fetch(runtime + '/api/voice/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ ...demoPreferences, scenario: scenario.id, direction: scenario.direction, runtimeMode: mode })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'SESSION_HTTP_' + response.status);
  const session = payload.session || payload;
  if (attempt !== callAttempt) {
    void fetch(runtime + '/api/voice/end', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: session.sessionId, reason: 'cancelled' })
    }).catch(() => {});
    throw new Error('CALL_CANCELLED');
  }
  state.voiceSession = { ...session, requestedModels };
  if (isDemo()) {
    // Wait for the agent to report the models actually in use. The token
    // service may still send IDs for a previous configuration.
    startup?.mark('credential');
    render(true);
  }
  state.runtimeMode = state.voiceSession.runtimeMode || mode;
  state.voiceApiState = state.runtimeMode === 'live' ? 'live session' : 'sandbox / simulated';
  subscribeRuntimeEvents(state.voiceSession.sessionId);
  return state.voiceSession;
}
function processVoiceInput(text) {
  const value = text.trim();
  if (!value || !textSession || textSession.done) return;
  window.speechSynthesis?.cancel();
  const prior = textSession;
  textSession = submitTextTurn(state.voiceScenario, textSession, value);
  addConversationMessage('user', value, 'text');
  const ambiguous = !textSession.done && prior.answers && prior.answers.length === textSession.answers.length;
  addConversationMessage('assistant', ambiguous ? textSession.note : textSession.text, 'text');
  voiceLog(textSession.note, 'cyan');
  render(true);
}
function beginTextDemo(notice) {
  if (pausedText) {
    textSession = pausedText.session;
    state.voiceConversation = pausedText.history;
    state.voiceMessages = pausedText.messages;
    state.voiceInput = pausedText.draft;
    pausedText = null;
  } else {
    textSession = startTextDemo(state.voiceScenario);
    addConversationMessage('assistant', textSession.text, 'text');
  }
  state.runtimeMode = 'sandbox';
  state.voiceApiState = notice;
  state.voiceStatus = 'idle';
  state.voiceCallStatus = 'idle';
  voiceLog(notice, 'quiet');
}

function enterTextSandbox(notice) {
  const fromVoice = !textRoute;
  settingsPanel?.close();
  if (fromVoice) {
    voiceRouteController?.abort();
    textRoute = true;
    probingRuntime = false;
    history.replaceState(history.state, '', '#/apps/voice?scenario=' + state.voiceScenario + '&mode=text');
  } else pausedText = null;
  void finishVoiceCall('sandbox', false);
  resetDemoCall();
  beginTextDemo(notice);
  render(true);
  if (fromVoice) {
    const message = app.querySelector('.demo-alert');
    message?.focus({preventScroll: true});
    message?.scrollIntoView({block: 'nearest', behavior: 'instant'});
  }
}

async function startDemoCall() {
  if (probingRuntime || !voiceRuntimeUrl() || state.voiceCallStatus === 'connecting') return;
  if (state.voiceRoom) void finishVoiceCall('redial', false);
  resetDemoCall();
  const attempt = ++callAttempt;
  startup = startClock();
  state.voiceNoiseReduction = demoPreferences.voiceConfig.noiseReduction;
  state.voiceVolume = demoPreferences.voiceConfig.volume;
  state.voiceCallStatus = 'connecting';
  state.voiceStatus = 'connecting';
  state.runtimeMode = 'ready';
  state.voiceApiState = 'requesting microphone permission';
  const context = ensureVoiceAudioContext();
  if (context?.state === 'suspended') void context.resume().catch(() => {});
  voiceLog('正在申请麦克风权限', 'cyan');
  render(true);
  const current = () => attempt === callAttempt;
  try {
    const session = await openCallInputs({
      current,
      microphone: async () => {
        const track = await requestMicrophoneTrack();
        if (!track || !current()) return track;
        state.voiceLocalTrack = track;
        startup.mark('mic');
        // One budget for the token, room and agent. The separate permission
        // deadline does not consume the network connection budget.
        agentJoinTimeout = window.setTimeout(() => {
          if (!current() || (agentConfirmed && micPublished)) return;
          enterTextSandbox('语音助手没有接听。已切换到文字体验，你可以直接打字。');
        }, agentWaitSeconds * 1000);
        render(true);
        return track;
      },
      issue: () => createRuntimeSession('live', attempt),
    });
    if (!current()) return;
    if (!session) {
      enterTextSandbox('麦克风未开启，可以直接输入文字。');
      return;
    }
    if (session.runtimeMode !== 'live') throw new Error('语音服务暂不可用');
    await connectLiveKit(session, state.voiceLocalTrack, attempt);
  } catch (error) {
    if (!current()) return;
    if (error.message === 'MODEL_CONFIRMATION_FAILED') {
      enterTextSandbox('未能确认你选的模型，已切换到文字体验。你可以再试一次语音通话。');
      return;
    }
    enterTextSandbox(error.message === 'ANSWER_FAILED'
      ? '未能确认接听。已切换到文字体验。'
      : '语音通话未能接通，可以直接输入文字。');
  }
}

function bindTextDemo() {
  const input = app.querySelector('#voice-input');
  const chat = app.querySelector('.chat-scroll');
  if (chat) chat.scrollTop = chat.scrollHeight;
  if (input && state.voiceInput) {
    input.value = state.voiceInput;
    state.voiceInput = '';
  }
  input?.addEventListener('input', () => input.setCustomValidity(''));
  const send = (value, typed) => {
    if (!value?.trim()) {
      input?.setCustomValidity('请先输入内容，或点上方的选项。');
      input?.reportValidity();
      return;
    }
    processVoiceInput(value);
    const reply = app.querySelector('.demo-reply');
    const focus = typed && !textSession.done ? app.querySelector('#voice-input') : reply;
    focus?.focus({ preventScroll: true });
    reply?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  app.querySelectorAll('[data-voice-sample]').forEach(button => {
    button.addEventListener('click', () => send(button.dataset.voiceSample, false));
  });
  app.querySelector('.demo-input')?.addEventListener('submit', event => {
    event.preventDefault();
    send(input.value, true);
  });
  app.querySelector('[data-voice-exit]')?.addEventListener('click', () => send('退出', false));
  app.querySelector('[data-voice-revise]')?.addEventListener('click', () => {
    window.speechSynthesis?.cancel();
    textSession = reviseFootballAnswer(textSession);
    addConversationMessage('user', '改选上一题', 'text');
    addConversationMessage('assistant', textSession.text, 'text');
    render(true);
    app.querySelector('.demo-reply')?.focus();
  });
  app.querySelector('[data-voice-restart]')?.addEventListener('click', () => {
    enterTextSandbox('文字体验按预设规则回复，无需开启麦克风。');
    app.querySelector('.demo-reply')?.focus();
  });
  const read = app.querySelector('[data-voice-read]');
  read?.addEventListener('click', () => {
    if (read.getAttribute('aria-pressed') === 'true') {
      window.speechSynthesis.cancel();
      read.setAttribute('aria-pressed', 'false');
      read.querySelector('span').textContent = '朗读回复';
      return;
    }
    const text = state.voiceConversation.at(-1)?.text || textSession.text;
    read.setAttribute('aria-pressed', 'true');
    read.querySelector('span').textContent = '停止朗读';
    const speech = browserSpeak(text);
    const reset = event => {
      if (!read.isConnected) return;
      read.setAttribute('aria-pressed', 'false');
      read.querySelector('span').textContent = '朗读回复';
      if (event.error && !['interrupted', 'canceled'].includes(event.error)) {
        app.querySelector('.demo-scope').textContent = '当前浏览器无法朗读，仍可继续文字体验。';
      }
    };
    speech?.addEventListener('end', reset);
    speech?.addEventListener('error', reset);
  });
}

function bindVoiceEvents() {
  document.querySelectorAll('[data-open-voice-settings]').forEach((button) => {
    button.addEventListener('click', () => openVoiceSettings(button));
  });
  if (textSession) {
    bindTextDemo();
    return;
  }
  app.querySelector('[data-voice-call]')?.addEventListener('click', startDemoCall);
  app.querySelector('[data-voice-answer]')?.addEventListener('click', startDemoCall);
  app.querySelector('[data-voice-reject]')?.addEventListener('click', () => {
    // A simulated invitation does not start a session or access the microphone.
    state.voiceCallStatus = state.voiceStatus = 'ended';
    voiceLog('已拒接本次来电', 'orange');
    render(true);
    app.querySelector('[data-voice-answer]')?.focus({preventScroll: true});
  });
  app.querySelector('[data-resume-call]')?.addEventListener('click', async event => {
    const room = state.voiceRoom;
    const button = event.currentTarget;
    if (!room || button.disabled || playbackRecovery === 'pending') return;
    playbackRecovery = 'pending';
    button.disabled = true;
    ensureVoiceAudioContext();
    try {
      await room.startAudio();
      if (state.voiceRoom !== room) return;
      playbackBlocked = !room.canPlaybackAudio;
    } catch {
      if (state.voiceRoom !== room) return;
      playbackBlocked = true;
    }
    playbackRecovery = playbackBlocked ? 'retry' : 'idle';
    render(true);
    const retry = app.querySelector('[data-resume-call]');
    (retry || app.querySelector('[data-voice-captions]'))?.focus({preventScroll:true});
  });
  const mute = document.querySelector('[data-voice-mute]');
  if (mute) mute.addEventListener('click', () => toggleLiveMute());
  app.querySelector('[data-voice-end]')?.addEventListener('click', () => {
    void finishVoiceCall('user');
    app.querySelector('[data-voice-call], [data-voice-answer]')?.focus({preventScroll: true});
  });
  const captions = document.querySelector('[data-voice-captions]');
  if (captions) captions.addEventListener('click', () => { state.voiceSubtitleVisible = !state.voiceSubtitleVisible; render(true); });
  const traceLoad = document.querySelector('[data-voice-trace-load]');
  if (traceLoad) traceLoad.addEventListener('click', () => loadSessionTrace());
  const logQuery = document.querySelector('[data-voice-log-query]');
  if (logQuery) {
    logQuery.addEventListener('input', (event) => {
      state.voiceLogQuery = event.target.value;
      if (!event.isComposing) {
        const index = event.target.selectionStart;
        render(true);
        app.querySelector('[data-voice-log-query]')?.setSelectionRange(index,index);
      }
    });
    logQuery.addEventListener('keydown', (event) => { if (event.key === 'Enter') render(true); });
  }
  const logScope = document.querySelector('[data-voice-log-scope]');
  if (logScope) logScope.addEventListener('change', (event) => { state.voiceLogScope = event.target.value; render(true); });
}

// Cases and method notes are a separate route chunk. Do not replace the page
// after a visitor has left it while the module was still loading.
async function openReading(host, page, id, query, focusMethod) {
  try {
    const { projectsView, methodView, bindArchitecture } = await import('./reading.js');
    if (!host.isConnected) return;
    const content = page === 'method' ? methodView(query.get('topic')) : projectsView(id, query.get('group'), query.get('flow'));
    host.innerHTML = content;
    const section = id ? '产品案例' : '';
    document.title = [host.querySelector('h1').textContent.trim(), section, brandName].filter(Boolean).join(' · ');
    bindEpisode(host);
    restoreCollection(host);
    if (id && page === 'projects') bindArchitecture(host, query);
    if (id === 'ai-sources' && query.get('view') === 'sources') {
      const record = host.querySelector('#episode-record');
      if (record) {
        record.open = true;
        record.querySelector('summary').focus({preventScroll: true});
        record.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
    const topic = page === 'method' && document.getElementById('method-' + query.get('topic'));
    if (topic) {
      const tab = host.querySelector('.method-nav [aria-current]');
      (focusMethod ? tab : topic)?.focus({ preventScroll: true });
    }
  } catch {
    if (!host.isConnected) return;
    host.innerHTML = '<section class="portfolio-page section-pad"><p role="alert">内容暂时无法载入，请检查网络后重试。</p><button type="button" class="button">重新载入</button></section>';
    host.querySelector('button').onclick = () => location.reload();
  }
}

let releaseLab;
let sourcesPlayer;
async function openSources(host, route) {
  try {
    const { mountPlayer } = await import('./sources/player.js');
    if (!host.isConnected) return;
    sourcesPlayer = mountPlayer(host);
    sourcesPlayer.select(route);
  } catch {
    if (!host.isConnected) return;
    host.querySelector('[role="status"]').textContent = '播放器加载失败，请检查网络后重试。';
    const retry = document.createElement('button');
    retry.className = 'button';
    retry.textContent = '重试';
    retry.onclick = () => location.reload();
    host.append(retry);
  }
}

function render(preserveScroll = false) {
  const previousScrollY = window.scrollY;
  const rawHash = window.location.hash.replace(/^#\/?/, '');
  const hashParts = rawHash.split('?');
  const hash = hashParts[0];
  const query = new URLSearchParams(hashParts[1] || '');
  const segments = hash.split('/').filter(Boolean);
  if (segments[0] === 'about') {
    history.replaceState(null, '', '#/');
    return render();
  }
  if (segments[0] === 'projects' && segments[1] === 'airline') {
    window.location.hash = '#/projects';
    return;
  }
  if (segments[0] === 'apps' && segments[1] === 'voice' && query.get('scenario') === 'airline') {
    window.location.hash = '#/apps/voice?scenario=carrier';
    return;
  }
  releaseLab?.();
  releaseLab = null;
  activePage = segments[0] || '';
  const group = query.get('group');
  const rental = activePage === 'apps' && segments.length === 2 && rentals.find(item => item.id === segments[1]);
  const nextSources = segments[0] === 'apps' && segments[1] === 'ai-sources';
  if (sourcesPlayer) {
    if (nextSources) {
      sourcesPlayer.select(segments.slice(2).join('/'));
      return;
    }
    sourcesPlayer.destroy();
    sourcesPlayer = null;
  }
  const nextCompanion = segments[0] === 'apps' && segments[1] === 'companion';
  if (onCompanionRoute && nextCompanion) {
    companionRender();
    return;
  }
  if (onCompanionRoute && !nextCompanion) stopCompanion();
  if (nextCompanion && !onCompanionRoute) companionState = newCompanionState();
  const enteringCompanion = nextCompanion && !onCompanionRoute;
  onCompanionRoute = nextCompanion;
  const nextDemo = segments[0] === 'apps' && segments[1] === 'voice';
  const scenario = voiceScenarios.find((item) => item.id === query.get('scenario'))?.id || 'carrier';
  const nextText = nextDemo && query.get('mode') === 'text';
  if (nextDemo !== demoRoute || nextText !== textRoute || (nextDemo && scenario !== state.voiceScenario)) {
    if (!demoRoute || !nextDemo || scenario !== state.voiceScenario) pausedText = null;
    else if (textSession && !nextText) {
      pausedText = {
        session: textSession, history: state.voiceConversation, messages: state.voiceMessages,
        draft: app.querySelector('#voice-input')?.value || '',
      };
    }
    textRoute = nextText;
    settingsPanel?.close();
    voiceRouteController?.abort();
    if (demoRoute && state.voiceCallStatus !== 'ended') void finishVoiceCall('navigation', false);
    selectedRuntime = '';
    probingRuntime = nextDemo && !nextText;
    resetDemoCall();
    demoRoute = nextDemo;
    if (nextDemo) {
      resetVoiceState(scenario);
      voiceRouteController = new AbortController();
      if (nextText) beginTextDemo('文字体验按预设规则回复，无需开启麦克风。');
      else {
        state.voiceApiState = '正在检查语音服务';
        void prepareVoiceRoute(voiceRouteController);
      }
    } else {
      state.runtimeMode = 'sandbox';
      state.voiceApiState = 'sandbox / simulated';
    }
  }
  demoRoute = nextDemo;
  document.body.classList.toggle('companion-route', nextCompanion);
  document.body.classList.toggle('voice-demo-route', demoRoute);
  document.body.classList.toggle('mission-control-route', !demoRoute && !nextCompanion);
  const focused = isDemo() && preserveScroll && app.contains(document.activeElement) ? document.activeElement : null;
  const focusAttr = focused && [...focused.attributes].find(attr => attr.name.startsWith('data-voice-') || attr.name === 'data-open-voice-settings');
  let focusSelector;
  if (focused?.id) focusSelector = '#' + CSS.escape(focused.id);
  else if (focusAttr) focusSelector = '[' + focusAttr.name + '="' + CSS.escape(focusAttr.value) + '"]';
  else if (focused?.matches('a[href]')) focusSelector = 'a[href="' + CSS.escape(focused.getAttribute('href')) + '"]';
  else if (focused?.matches('summary') && focused.parentElement.dataset.detailKey) {
    focusSelector = 'details[data-detail-key="' + CSS.escape(focused.parentElement.dataset.detailKey) + '"] > summary';
  }
  const detailSelector = 'details[data-detail-key]';
  const detailStates = isDemo() && preserveScroll
    ? new Map([...app.querySelectorAll(detailSelector)].map((detail) => [detail.dataset.detailKey, detail.open])) : new Map();
  const panels = ['.archive-thread', '.trace-query-results', '.voice-log:not(.trace-query-results)', '.voice-transcript'];
  const scrolls = isDemo() && preserveScroll ? panels.map((selector) => app.querySelector(selector)?.scrollTop || 0) : [];
  if (!segments.length) app.innerHTML = shell(appLauncher(group));
  else if (rental) {
    app.innerHTML = shell(rentalView(rental, demoReturn(rental.id, rental.productTitle)));
    releaseLab = loadLab(app.querySelector('[data-lab-host]'), rental.id, query);
  }
  else if (nextCompanion) app.innerHTML = companionView();
  else if (segments[0] === 'apps' && segments[1] === 'voice') app.innerHTML = voiceScenarioView(scenario);
  else if (nextSources) {
    app.innerHTML = shell(`<section class="portfolio-page section-pad sources-app" data-sources-app aria-label="${podcastName}"></section>`);
    const host = app.querySelector('[data-sources-app]');
    const route = segments.slice(2).join('/');
    host.innerHTML = `${demoReturn('ai-sources', podcastName)}<h1>${podcastName}</h1><p role="status">正在读取节目…</p>`;
    openSources(host, route);
  }
  else if (segments[0] === 'apps' && segments.length === 1) app.innerHTML = shell(appLauncher(group));
  else if ((activePage === 'projects' && segments.length <= 2 && (!segments[1] || apps.some(item => item.id === segments[1]))) ||
           (activePage === 'method' && segments.length === 1)) {
    const focusMethod = !!document.activeElement?.closest('.method-nav');
    app.innerHTML = shell('<section class="section-pad portfolio-page"><p role="status">正在载入内容…</p></section>');
    openReading(app.querySelector('main'), activePage, segments[1], query, focusMethod);
  }
  else if (segments[0] === 'contact' && segments.length === 1) app.innerHTML = contactView();
  else app.innerHTML = notFoundView();
  bindEpisode(app);
  app.querySelector('[data-copy-email]')?.addEventListener('click', copyEmail);
  app.querySelector('[data-copy-portfolio]')?.addEventListener('click', copyPortfolio);
  const pageTitle = app.querySelector('[data-collection]') ? '' : app.querySelector('main h1')?.textContent.trim();
  document.title = pageTitle ? pageTitle + ' · ' + brandName : brandName;
  if (isDemo() && preserveScroll) {
    app.querySelectorAll(detailSelector).forEach((detail) => {
      const open = detailStates.get(detail.dataset.detailKey);
      if (open !== undefined && !(detail.dataset.detailKey === 'breakdown' && textSession?.done)) detail.open = open;
    });
    panels.forEach((selector, index) => {
      const panel = app.querySelector(selector);
      if (panel && scrolls[index]) panel.scrollTop = scrolls[index];
    });
    if (focusSelector) visibleControl(app, focusSelector)?.focus({ preventScroll: true });
  }
  app.querySelector('.skip-link')?.addEventListener('click', event => {
    event.preventDefault();
    document.querySelector('#main-content')?.focus();
  });
  if (isDemo()) bindVoiceEvents();
  else if (nextCompanion) {
    bindCompanionEvents();
    if (enteringCompanion) startCompanionSandbox();
  }
  window.scrollTo({ top: preserveScroll ? previousScrollY : 0, behavior: 'instant' });
}
watchNavigation(app);
window.addEventListener('hashchange', () => {
  const refocus = document.activeElement?.closest('.lab-nav, .conversation-tabs');
  stopAiSourcesAudio();
  render();
  if (document.activeElement?.matches('.decision-card')) return;
  const target = refocus && app.querySelector('.' + refocus.classList[0] + ' a[aria-current]');
  (target || document.querySelector('#main-content'))?.focus({ preventScroll: true });
  restoreCollection(app);
});
window.addEventListener('pagehide', () => {
  settingsPanel?.close();
  releaseLab?.();
  releaseLab = null;
  sourcesPlayer?.destroy();
  sourcesPlayer = null;
  stopAiSourcesAudio();
  if (onCompanionRoute) endCompanion();
  if (demoRoute) {
    voiceRouteController?.abort();
    if (state.voiceCallStatus !== 'ended') void finishVoiceCall('navigation', false);
    demoRoute = false;
  }
});
window.addEventListener('pageshow', (event) => { if (event.persisted) render(); });
render();
