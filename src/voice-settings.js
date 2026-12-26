import { coachTts, coachVoice } from './coach-audio.js';
import { astra, dialogueModels, dialogueName, speechModel } from '../runtime/agent/voice-profile.mjs';
import { defaultSystemPrompt } from './voice-defaults.js';
import { settingsDialog } from './settings-dialog.js';
export { newVoiceSettings } from './voice-defaults.js';

const fallbackLanguages = [
  ['en', 'English'], ['zh', '中文'], ['ja', '日本語'], ['de', 'Deutsch'], ['hi', 'हिन्दी'],
  ['fr', 'Français'], ['ko', '한국어'], ['pt', 'Português'], ['it', 'Italiano'], ['es', 'Español'],
  ['ru', 'Русский'], ['id', 'Bahasa Indonesia'], ['nl', 'Nederlands'], ['tr', 'Türkçe'], ['fil', 'Filipino'],
  ['pl', 'Polski'], ['sv', 'Svenska'], ['bg', 'Български'], ['ro', 'Română'], ['ar', 'العربية'],
  ['cs', 'Čeština'], ['el', 'Ελληνικά'], ['fi', 'Suomi'], ['ms', 'Bahasa Melayu'], ['sk', 'Slovenčina'],
  ['da', 'Dansk'], ['uk', 'Українська'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'], ['hu', 'Magyar'],
  ['no', 'Norsk'], ['vi', 'Tiếng Việt']
].map(([code, name]) => ({ code, name }));

const fallbackModels = {
  llmModels: dialogueModels.map(id => ({ id, name: dialogueName(id) })),
  asrModels: [{ id: speechModel, name: 'Deepgram Nova-3', capabilities: { keyterms: true } }],
  ttsModels: [{
    id: coachTts, name: 'Eleven v4 Turbo', live: true, transport: 'dialogue-websocket',
    languages: fallbackLanguages, outputFormats: ['pcm_16000', 'pcm_22050', 'pcm_44100'],
    capabilities: { stability: true, similarity: false, style: false, speed: false, speakerBoost: false,
      chunkSchedule: false, autoMode: false, ssml: false, pronunciationDictionaries: false }
  }, {
    id: 'eleven_flash_v2_5', name: 'Eleven Flash v2.5', live: true, transport: 'websocket',
    languages: fallbackLanguages, outputFormats: ['pcm_16000', 'pcm_22050', 'pcm_44100', 'mp3_22050_32', 'mp3_44100_64', 'mp3_44100_128', 'mp3_44100_192'],
    capabilities: { stability: true, similarity: true, style: false, speed: true, speakerBoost: true, chunkSchedule: true, autoMode: true, ssml: true, pronunciationDictionaries: true }
  }]
};

// These are public ElevenLabs voice IDs. They make the selector immediately
// usable while the live catalog is loading or temporarily unavailable.
const fallbackVoices = [
  coachVoice,
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George · Warm storyteller', language: 'en', accent: 'british', category: 'premade', selectable: true, previewUrl: null },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah · Reassuring support', language: 'en', accent: 'american', category: 'premade', selectable: true, previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/EXAVITQu4vr4xnSDxMaL/01a3e33c-6e99-4ee7-8543-ff2216a32186.mp3' },
  { id: 'CwhRBWXzGAHq8TQ4Fs17', name: 'Roger · Casual and resonant', language: 'en', accent: 'american', category: 'premade', selectable: true, previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/CwhRBWXzGAHq8TQ4Fs17/58ee3ff5-f6f2-4628-93b8-e38eb31806b0.mp3' },
  { id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura · Bright and expressive', language: 'en', accent: 'american', category: 'premade', selectable: true, previewUrl: null },
  { id: 'IKne3meq5aSn9XLyUdCD', name: 'Charlie · Deep and energetic', language: 'en', accent: 'australian', category: 'premade', selectable: true, previewUrl: null },
  { id: 'VtTGNw72DbJA62reEykj', name: 'SCCCFemaleArabic · Arabic support', language: 'ar', accent: 'ar-saudi', category: 'cloned', selectable: true, previewUrl: null }
];

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

const englishModelName = (items, id) => items.find((item) => item.id === id)?.name || id;
const languageName = new Intl.DisplayNames(['zh-CN'], { type: 'language' });
const localeName = (language) => {
  try { return languageName.of(language.code) || language.name; }
  catch { return language.name; }
};

export function createVoiceSettings({ endpoint, read, change, scenario, defaultVoiceId = () => 'default' }) {
  const defaultVoiceName = () => defaultVoiceId() === coachVoice.id ? coachVoice.name : '默认音色';
  let catalog = fallbackModels;
  let loaded = false;
  let catalogStatus = '';
  let dialog;
  let panel;
  let voices = [];
  let nextCursor = null;
  let query = '';
  let scope = 'available';
  let voiceLanguage = '';
  let voiceAccent = '';
  let voiceRequest = 0;
  let voiceTimer;
  let audio;
  let audioUrl;
  let previewRequest = 0;
  let previewAbort;
  let previewKey = '';
  let previewText = '';
  let selectedVoiceName = '';
  let previewStatus = '';
  let voiceStatus = '';
  let voiceListState = 'pending';

  const labelText = (label, disabled) => String(label) + (disabled ? ' <small class="settings-support-note">当前模型不支持这项设置，已保留原值</small>' : '');
  const select = (label, key, value, options, disabled = false) =>
    '<label' + (disabled ? ' class="settings-unsupported"' : '') + '>' + labelText(label, disabled) + '<select data-settings-key="' + key + '"' + (disabled ? ' disabled' : '') + '>' +
    options.map(([id, name, unavailable]) => '<option value="' + escape(id) + '"' + (String(id) === String(value) ? ' selected' : '') + (unavailable ? ' disabled' : '') + '>' + escape(name) + '</option>').join('') +
    '</select></label>';
  const number = (label, key, value, min, max, step = 1, disabled = false) =>
    '<label' + (disabled ? ' class="settings-unsupported"' : '') + '>' + labelText(label, disabled) + '<input type="number" required data-settings-key="' + key + '" value="' + escape(value) + '" min="' + min + '" max="' + max + '" step="' + step + '"' + (disabled ? ' disabled' : '') + '></label>';
  const slider = (label, key, value, min, max, step, disabled = false) =>
    '<label' + (disabled ? ' class="settings-unsupported"' : '') + '><span>' + labelText(label, disabled) + ' <output data-settings-output="' + key + '">' + escape(value) + '</output></span><input type="range" data-settings-key="' + key + '" value="' + escape(value) + '" min="' + min + '" max="' + max + '" step="' + step + '"' + (disabled ? ' disabled' : '') + '></label>';
  const toggle = (label, key, value, disabled = false) =>
    '<label class="toggle-field' + (disabled ? ' settings-unsupported' : '') + '"><span>' + labelText(label, disabled) + '</span><input type="checkbox" data-settings-key="' + key + '"' + (value ? ' checked' : '') + (disabled ? ' disabled' : '') + '></label>';
  const input = (label, key, value, limit, disabled = false, hint = '') =>
    '<label' + (disabled ? ' class="settings-unsupported"' : '') + '>' + labelText(label, disabled) +
      (hint ? '<small class="settings-support-note">' + escape(hint) + '</small>' : '') +
      '<input data-settings-key="' + key + '" value="' + escape(value) + '" maxlength="' + limit + '"' + (disabled ? ' disabled' : '') + '></label>';
  const textarea = (label, key, value, limit, disabled = false) =>
    '<label' + (disabled ? ' class="settings-unsupported"' : '') + '>' + labelText(label, disabled) + '<textarea data-settings-key="' + key + '" rows="6" maxlength="' + limit + '"' + (disabled ? ' disabled' : '') + '>' + escape(value) + '</textarea></label>';
  const group = (id, title, hint, body) =>
    '<details class="settings-disclosure" data-settings-group="' + id + '"><summary><span>' + title + '</span><small>' + hint + '</small><b aria-hidden="true">⌄</b></summary><div class="settings-disclosure-body">' + body + '</div></details>';

  function voiceList() {
    const current = read().voiceId;
    const status = '<p class="voice-catalog-status" role="status">' + escape(voiceStatus) + '</p>';
    if (!voices.length && voiceListState === 'pending') return status;
    const list = voices.length
      ? '<ul class="voice-catalog-list" aria-label="音色列表">' + voices.map((voice) => {
        const subtitle = [voice.language, voice.accent, voice.category].filter(Boolean).join(' · ');
        return '<li><div><strong>' + escape(voice.name) + '</strong><small>' + escape(subtitle) + '</small></div>' +
          (voice.selectable ? '<button type="button" data-pick-voice="' + escape(voice.id) + '" aria-pressed="' + (current === voice.id) + '">' + (current === voice.id ? '已选' : '选择') + '</button>' :
          '<small>此音色尚未加入账号</small>') +
          '<button type="button" data-sample-voice="' + escape(voice.id) + '"' +
            (!voice.selectable && !voice.previewUrl ? ' disabled>暂无样音' : '>试听') + '</button></li>';
      }).join('') + '</ul>'
      : voiceListState === 'failed' ? '' :
        '<div class="voice-catalog-empty"><button type="button" data-clear-voices>清除筛选条件</button></div>';
    if (voiceListState === 'failed') return status + list + '<button type="button" data-voice-retry>重新加载音色</button>';
    return status + list + (nextCursor != null
      ? '<button type="button" data-more-voices' + (voiceListState === 'pending' ? ' aria-disabled="true"' : '') + '>加载更多</button>'
      : '');
  }

  function draw() {
    if (!dialog?.open) return;
    const previous = dialog.querySelector('.voice-settings-content');
    const scroll = previous?.scrollTop;
    const groups = new Set([...dialog.querySelectorAll('[data-settings-group][open]')].map((node) => node.dataset.settingsGroup));
    const focus = rememberFocus(dialog);
    const listTop = dialog.querySelector('.voice-catalog-list')?.scrollTop;
    if (!previous) groups.add('basic');
    const current = read();
    const config = current.voiceConfig;
    const model = catalog.ttsModels.find((item) => item.id === current.ttsModel);
    const optionsForLanguage = (entries) => [...new Map(entries.map((item) => [item.code, localeName(item)]))];
    const languages = optionsForLanguage(model?.languages ?? []);
    const allLanguages = optionsForLanguage(catalog.ttsModels.flatMap((item) => item.languages || []));
    fallbackLanguages.forEach((item) => {
      if (!allLanguages.some(([code]) => code === item.code)) allLanguages.push([item.code, localeName(item)]);
    });
    if (!allLanguages.some(([code]) => code === current.language)) allLanguages.unshift([current.language, current.language]);
    const capabilities = model?.capabilities || {};
    const asr = catalog.asrModels.find((item) => item.id === current.asrModel)?.capabilities || {};
    const llmOptions = catalog.llmModels.map((item) => [item.id, item.name]);
    const lane = (name, key, modelId, includeModel = true) => {
      return group(key, name, dialogueName(modelId),
        (includeModel ? select('核验模型', key + 'Model', modelId, llmOptions) : '') +
        number('最长回复（Token）', 'config.' + key + 'MaxOutputTokens', config[key + 'MaxOutputTokens'], 16, 4096) +
        (key === 'fast' ? toggle('允许同时调用多个工具', 'config.fastParallelToolCalls', config.fastParallelToolCalls) : ''));
    };
    const modelHint = current.fastModel === astra
      ? 'GPT 额度不足或请求受限时，自动切换到 DeepSeek V4.1 Flash。'
      : current.slowModel === astra
        ? 'DeepSeek 负责回答，GPT 负责核验。GPT 受限时，核验也交给 DeepSeek。'
        : '对话和核验都使用 DeepSeek V4.1 Flash。';
    const ttsOptions = catalog.ttsModels.map((item) => [item.id, item.name + (item.live ? '' : ' · 仅试听'), !item.live]);
    const defaultFormats = ['pcm_22050'];
    const supports = (name) => model ? capabilities[name] === true : false;
    const formatOptions = model?.outputFormats?.length ? model.outputFormats : ['pcm_16000', 'pcm_22050', 'pcm_44100', 'mp3_22050_32', 'mp3_44100_64', 'mp3_44100_128', 'mp3_44100_192'];
    const mediaControls = [
      '<div class="settings-selection-summary"><span>合成语言</span><b>与通话语言一致 · ' + escape(allLanguages.find(([code]) => code === current.language)?.[1] || current.language) + '</b><small>可在「基础设置」中更改通话语言。</small></div>',
      select('通话音频格式', 'config.outputFormat', config.outputFormat, formatOptions.map((id) => [id, id]), !model),
      slider('语速', 'config.speed', config.speed, .7, 1.2, .05, !supports('speed')),
      slider('稳定性', 'config.stability', config.stability, 0, 1, .05, !model),
      slider('音色相似度', 'config.similarity', config.similarity, 0, 1, .05, !supports('similarity')),
      slider('风格强度', 'config.style', config.style, 0, 1, .05, !supports('style')),
      toggle('音色增强', 'config.useSpeakerBoost', config.useSpeakerBoost, !supports('speakerBoost')),
      toggle('自动分段', 'config.autoMode', config.autoMode, !supports('autoMode')),
      input('分段长度', 'config.chunkSchedule', config.chunkSchedule, 64, !supports('chunkSchedule') || config.autoMode,
        '每段 50 到 500 个字符。填写多个长度时，用逗号分隔。'),
      toggle('解析 SSML', 'config.enableSsmlParsing', config.enableSsmlParsing, !supports('ssml')),
      input('发音词典', 'config.pronunciationDictionaries',
        (config.pronunciationDictionaries || []).map((item) => item.pronunciation_dictionary_id + '/' + item.version_id).join(', '), 800, !supports('pronunciationDictionaries'),
        '按「词典 ID/版本 ID」填写。最多三组，用逗号分隔。'),
      select('文本规范化', 'config.applyTextNormalization', config.applyTextNormalization, [['auto', '自动'], ['on', '开启'], ['off', '关闭']], !model),
      toggle('按语种调整数字等文本的读法', 'config.applyLanguageTextNormalization', config.applyLanguageTextNormalization, !supports('ssml')),
      select('字幕来源', 'config.preferredAlignment', config.preferredAlignment, [['original', '回复原文'], ['normalized', '合成时实际朗读的文本']], !model),
      number('语音合成连接空闲上限（秒）', 'config.ttsInactivityTimeoutSec', config.ttsInactivityTimeoutSec, 5, 180),
      select('说话语气（提示词）', 'config.tone', config.tone, [['neutral', '自然'], ['warm', '温暖'], ['professional', '专业'], ['energetic', '活跃']]),
      select('表达方式（提示词）', 'config.emotion', config.emotion, [['neutral', '默认'], ['calm', '平静'], ['happy', '积极'], ['empathetic', '共情']])
    ].join('');
    const modelLanguageOptions = languages.length ? languages : allLanguages;
    const voiceLanguageFilter = '<label>筛选语种<select data-voice-language><option value="">当前模型支持的所有语言</option>' +
      modelLanguageOptions.map(([id, name]) => '<option value="' + escape(id) + '"' + (id === voiceLanguage ? ' selected' : '') + '>' + escape(name) + '</option>').join('') +
      '</select></label>';
    const voiceModelPanel = '<div class="model-voice-panel"><div class="model-voice-panel-head"><div><span class="field-kicker">当前合成模型</span><strong>' + escape(model?.name || current.ttsModel) + '</strong><small>选择语音合成模型后，可以筛选音色并试听。</small></div><span class="model-voice-badge">' + escape(languages.length ? languages.length + ' 种语言' : '模型目录') + '</span></div>' +
      '<div class="voice-catalog-controls"><strong>当前音色 <span data-current-voice>' + escape(current.voiceId === defaultVoiceId() ? defaultVoiceName() : selectedVoiceName || current.voiceId) + '</span></strong>' +
      '<button type="button" data-pick-default>恢复默认音色</button>' +
      '<label>音色库<select data-voice-scope><option value="available"' + (scope === 'available' ? ' selected' : '') + '>可用音色</option><option value="shared"' + (scope === 'shared' ? ' selected' : '') + '>共享音色库</option></select></label>' +
      '<label>搜索音色<input type="search" data-voice-search value="' + escape(query) + '" placeholder="按名称或描述搜索"></label>' + voiceLanguageFilter +
      '<label>筛选口音<input data-voice-accent value="' + escape(voiceAccent) + '" placeholder="例如 american"></label><div data-voice-list>' + voiceList() + '</div></div>' +
      '<div class="voice-preview-block"><label>试听内容<textarea data-preview-text rows="2" maxlength="280" placeholder="留空时按通话语言播放示例">' + escape(previewText) + '</textarea></label>' +
      '<button type="button" class="voice-preview-button" data-play-preview>试听所选音色</button><p data-preview-status role="status">' + escape(previewStatus) + '</p></div></div>';
    dialog.innerHTML = '<header class="voice-settings-toolbar"><div><h2 id="voice-settings-title">语音设置</h2><p>音量调整后立即生效。其他设置从下次通话开始生效。</p></div>' +
      '<div class="voice-settings-toolbar-actions"><button type="button" data-stop-preview hidden>停止试听</button><button type="button" data-expand-all-settings>展开全部</button><button type="button" data-collapse-all-settings>收起全部</button><button type="button" data-close-settings aria-label="关闭语音设置">关闭</button></div></header>' +
      '<div class="voice-settings-content settings-stack">' +
      (catalogStatus ? '<p class="voice-catalog-status" role="status">' + escape(catalogStatus) + '</p>' : '') +
      group('basic', '基础设置', '语言与提示词',
        select('通话语言', 'language', current.language, allLanguages) +
        select('对话模型', 'fastModel', current.fastModel, llmOptions) +
        '<p class="voice-model-hint" role="status">' + escape(modelHint) + '</p>' +
        textarea('对话模型的系统提示词', 'config.systemPrompt', config.systemPrompt || defaultSystemPrompt, 8000) +
        slider('播放音量', 'config.volume', config.volume, 0, 1, .05) +
        '<div class="settings-selection-summary"><span>语音合成</span><b>' + escape(model?.name || current.ttsModel) + ' → <span data-selected-voice>' + escape(current.voiceId === defaultVoiceId() ? defaultVoiceName() : selectedVoiceName || current.voiceId) + '</span></b><small>打开「声音合成」可以更换音色并试听。</small></div>') +
      group('llm', '对话与核验', '核验模型与回复长度',
        lane('对话模型', 'fast', current.fastModel, false) + lane('核验模型', 'slow', current.slowModel) +
        number('核验超时（毫秒）', 'config.deepTimeoutMs', config.deepTimeoutMs, 500, 12000, 100)) +
      group('asr', '语音识别', '识别语言与热词',
        select('语音识别模型', 'asrModel', current.asrModel, catalog.asrModels.map((item) => [item.id, item.name])) +
        select('识别语言', 'config.asrLanguage', config.asrLanguage, [['auto', '跟随通话语言'], ...allLanguages]) +
        input('热词（逗号分隔）', 'config.asrKeyterms', config.asrKeyterms, 320, !asr.keyterms)) +
      group('tts', '声音合成', '先选模型 · 再选音色 · 试听',
        select('ElevenLabs TTS 模型', 'ttsModel', current.ttsModel, ttsOptions) + voiceModelPanel + mediaControls) +
      group('call', '通话控制', '降噪、插话和静音提醒',
        select('对话方式', 'config.interactionType', config.interactionType || 'voice_call',
          [['voice_call', '语音通话'], ['voice_assistant', '语音助手']]) +
        select('语音活动检测（VAD）', 'config.vad', config.vad || 'silero_vad',
          [['silero_vad', 'Silero VAD'], ['server_vad', 'Server VAD'], ['semantic_vad', 'Semantic VAD']]) +
        select('插话检测方式', 'config.bargeIn', config.bargeIn || 'server_vad',
          [['server_vad', 'Server VAD'], ['semantic_vad', 'Semantic VAD'], ['off', '关闭']]) +
        number('判断说完一句话的停顿时长（毫秒）', 'config.vadMinSilenceMs', config.vadMinSilenceMs, 100, 3000) +
        number('最短语音时长（毫秒）', 'config.vadMinSpeechMs', config.vadMinSpeechMs, 20, 1500) +
        slider('Silero VAD 检测阈值', 'config.vadThreshold', config.vadThreshold, .1, .9, .05) +
        number('语音前置缓冲（毫秒）', 'config.vadPrefixPaddingMs', config.vadPrefixPaddingMs, 0, 1500) +
        number('说完后最短等待时间（毫秒）', 'config.endpointMinMs', config.endpointMinMs, 100, 3000) +
        number('说完后最长等待时间（毫秒）', 'config.endpointMaxMs', config.endpointMaxMs, config.endpointMinMs, 10000) +
        toggle('浏览器降噪', 'config.noiseReduction', config.noiseReduction) +
        toggle('允许用户打断播报', 'config.allowInterruption', config.allowInterruption) +
        number('打断回复所需的最短发言时间（毫秒）', 'config.interruptionMinMs', config.interruptionMinMs, 50, 3000) +
        number('打断回复所需的最少词数', 'config.interruptionMinWords', config.interruptionMinWords, 0, 10) +
        toggle('长时间没说话时询问是否还在', 'config.silenceStrategy', config.silenceStrategy) +
        number('静音多久后提醒（秒）', 'config.userAwayTimeoutSec', config.userAwayTimeoutSec, 5, 120) +
        toggle('持续静音后挂断', 'config.hangupStrategy', config.hangupStrategy) +
        number('通话时长上限（秒）', 'config.maxCallTime', config.maxCallTime, 30, 7200) +
        toggle('有明确规则时直接回答', 'config.groundedFastPath', config.groundedFastPath) +
        toggle('根据实时字幕提前核验', 'config.speculativeLookup', config.speculativeLookup)) + '</div>';
    dialog.querySelectorAll('[data-settings-group]').forEach((element) => { element.open = groups.has(element.dataset.settingsGroup); });
    updatePreviewControls();
    if (scroll) dialog.querySelector('.voice-settings-content').scrollTop = scroll;
    const list = dialog.querySelector('.voice-catalog-list');
    if (list && listTop) list.scrollTop = listTop;
    focus('[data-close-settings]');
  }

  // Remote model data can arrive after someone has already started typing.
  function rememberFocus(root) {
    const element = root.contains(document.activeElement) ? document.activeElement : null;
    const attr = element && [...element.attributes].find(item => item.name.startsWith('data-'));
    const selector = attr ? '[' + attr.name + '="' + CSS.escape(attr.value) + '"]' : null;
    const { selectionStart, selectionEnd, value } = element || {};
    return fallback => {
      const found = selector && root.querySelector(selector);
      const field = found?.offsetWidth && !found.disabled ? found : root.querySelector(fallback);
      field?.focus({ preventScroll: true });
      if (field === found && field && typeof selectionStart === 'number') {
        field.value = value;
        field.setSelectionRange(selectionStart, selectionEnd);
      }
    };
  }

  function replaceVoiceList() {
    const list = dialog?.querySelector('[data-voice-list]');
    if (list) {
      const focus = list.contains(document.activeElement) ? rememberFocus(list) : null;
      const top = list.querySelector('ul')?.scrollTop;
      list.innerHTML = voiceList();
      const updated = list.querySelector('ul');
      if (top && updated) updated.scrollTop = top;
      focus?.('[data-voice-retry], [data-pick-voice], [data-sample-voice]:enabled, [data-clear-voices]');
    }
    updatePreviewControls();
    const summary = dialog?.querySelector('[data-selected-voice]');
    if (summary) summary.textContent = read().voiceId === defaultVoiceId() ? defaultVoiceName() : selectedVoiceName || read().voiceId;
    const status = dialog?.querySelector('[data-current-voice]');
    if (status) status.textContent = read().voiceId === defaultVoiceId() ? defaultVoiceName() : selectedVoiceName || read().voiceId;
  }

  async function loadVoices(append = false) {
    if (!panel?.signal || !dialog.open) return;
    if (append && (voiceListState === 'pending' || nextCursor == null)) return;
    clearTimeout(voiceTimer);
    const ticket = ++voiceRequest;
    const cursor = nextCursor;
    voiceListState = 'pending';
    if (!append) { voices = []; nextCursor = null; }
    voiceStatus = '正在载入 ElevenLabs 音色…';
    replaceVoiceList();
    try {
      const params = new URLSearchParams({ scope, search: query, language: voiceLanguage, accent: voiceAccent, modelId: read().ttsModel });
      if (append && cursor != null) params.set('cursor', cursor);
      const response = await fetch(endpoint('/api/voice/catalog/voices?' + params), { signal: AbortSignal.any([panel.signal, AbortSignal.timeout(12000)]) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const result = await response.json();
      if (ticket !== voiceRequest) return;
      if (!Array.isArray(result.voices)) throw new Error('音色列表不可用');
      voices = [...voices, ...result.voices];
      voiceListState = 'ready';
      nextCursor = result.nextCursor;
      voiceStatus = voices.length ? '已从 ElevenLabs 加载 ' + voices.length + ' 个音色' : '没有符合条件的音色';
    } catch (error) {
      if (ticket !== voiceRequest) return;
      voiceListState = 'failed';
      if (append) {
        voiceStatus = '下一页加载失败，已保留当前结果。';
        replaceVoiceList();
        return;
      }
      const fallback = fallbackVoices.filter((voice) => {
        const languageMatch = !voiceLanguage || voice.language === voiceLanguage;
        const accentMatch = !voiceAccent || voice.accent.toLowerCase().includes(voiceAccent.toLowerCase());
        const queryMatch = !query || (voice.name + ' ' + voice.language + ' ' + voice.accent).toLowerCase().includes(query.toLowerCase());
        return languageMatch && accentMatch && queryMatch;
      });
      voices = fallback;
      nextCursor = null;
      voiceStatus = fallback.length
        ? '暂时无法读取完整列表，先显示 ' + fallback.length + ' 个内置音色'
        : '音色暂时无法加载，请稍后重试。';
    }
    replaceVoiceList();
  }

  function setPreviewStatus(message) {
    previewStatus = message;
    const feedback = dialog?.querySelector('[data-preview-status]');
    if (feedback) feedback.textContent = message;
  }

  function updatePreviewControls() {
    const stop = dialog?.querySelector('[data-stop-preview]');
    if (!stop) return;
    stop.hidden = !previewKey;
    const primary = dialog.querySelector('[data-play-preview]');
    primary.textContent = previewKey === 'current' ? '停止试听' : '试听所选音色';
    dialog.querySelectorAll('[data-sample-voice]:enabled').forEach(button => {
      const active = previewKey === 'sample:' + button.dataset.sampleVoice;
      button.textContent = active ? '停止' : '试听';
      button.setAttribute('aria-label', button.textContent + ' ' + button.closest('li').querySelector('strong').textContent);
    });
  }

  function stopPreview(message = '') {
    previewRequest += 1;
    previewAbort?.abort();
    previewAbort = null;
    previewKey = '';
    if (dialog?.open && document.activeElement?.matches('[data-stop-preview]')) {
      dialog.querySelector('[data-close-settings]')?.focus({ preventScroll: true });
    }
    updatePreviewControls();
    setPreviewStatus(message);
    audio?.pause();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = null;
    audio = null;
  }

  async function preview(voice) {
    const key = voice ? 'sample:' + voice.id : 'current';
    if (key === previewKey) return stopPreview('已停止试听');
    stopPreview();
    previewKey = key;
    updatePreviewControls();
    const ticket = previewRequest;
    setPreviewStatus('正在准备试听…');
    try {
      if (voice?.previewUrl) audio = new Audio(voice.previewUrl);
      else {
        previewAbort = new AbortController();
        const response = await fetch(endpoint('/api/voice/preview'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...read(), voiceId: voice?.id || read().voiceId, scenario: scenario(), text: previewText.trim() }),
          signal: AbortSignal.any([previewAbort.signal, AbortSignal.timeout(15000)])
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error || 'HTTP ' + response.status);
        }
        const clip = await response.blob();
        if (ticket !== previewRequest) return;
        audioUrl = URL.createObjectURL(clip);
        audio = new Audio(audioUrl);
      }
      audio.volume = Number(read().voiceConfig.volume);
      audio.addEventListener('ended', () => { if (ticket === previewRequest) stopPreview('试听结束'); });
      audio.addEventListener('error', () => { if (ticket === previewRequest) stopPreview('试听音频加载失败，请重试。'); });
      await audio.play();
      if (ticket === previewRequest) setPreviewStatus('正在试听…');
    } catch (error) {
      if (ticket === previewRequest) stopPreview('试听暂时不可用，请重试或换一个音色。');
    }
  }

  function open(button) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'voice-settings-dialog';
      dialog.setAttribute('aria-labelledby', 'voice-settings-title');
      panel = settingsDialog(dialog, () => {
        clearTimeout(voiceTimer);
        voiceRequest += 1;
        stopPreview();
      });
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
          const box = dialog.getBoundingClientRect();
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) panel.close();
          return;
        }
        const target = event.target.closest('button');
        if (!target) return;
        if (target.hasAttribute('data-expand-all-settings')) { dialog.querySelectorAll('[data-settings-group]').forEach((group) => { group.open = true; }); return; }
        if (target.hasAttribute('data-collapse-all-settings')) { dialog.querySelectorAll('[data-settings-group]').forEach((group) => { group.open = false; }); return; }
        if (target.hasAttribute('data-close-settings')) return panel.close();
        if (target.hasAttribute('data-play-preview')) void preview();
        if (target.hasAttribute('data-stop-preview')) stopPreview('已停止试听');
        if (target.hasAttribute('data-more-voices')) return void loadVoices(true);
        if (target.hasAttribute('data-voice-retry')) {
          const append = nextCursor != null;
          if (!append) dialog.querySelector('[data-voice-search]')?.focus();
          return void loadVoices(append);
        }
        if (target.hasAttribute('data-clear-voices')) {
          query = voiceLanguage = voiceAccent = '';
          for (const control of dialog.querySelectorAll('[data-voice-search], [data-voice-language], [data-voice-accent]')) control.value = '';
          dialog.querySelector('[data-voice-search]').focus();
          return void loadVoices();
        }
        if (previewKey && (target.hasAttribute('data-pick-default') || target.dataset.pickVoice)) stopPreview('音色已切换');
        if (target.hasAttribute('data-pick-default')) { change('voiceId', defaultVoiceId()); replaceVoiceList(); }
        if (target.dataset.pickVoice) {
          const voice = voices.find((item) => item.id === target.dataset.pickVoice && item.selectable);
          if (voice) { selectedVoiceName = voice.name; change('voiceId', voice.id); replaceVoiceList(); }
        }
        if (target.dataset.sampleVoice) {
          const voice = voices.find((item) => item.id === target.dataset.sampleVoice);
          if (voice && (voice.previewUrl || voice.selectable)) void preview(voice);
        }
      });
      dialog.addEventListener('input', (event) => {
        const target = event.target;
        if (target.matches('[data-preview-text]')) previewText = target.value;
        if (target.matches('[data-voice-search]')) {
          query = target.value.trim();
          clearTimeout(voiceTimer);
          voiceRequest += 1;
          voiceTimer = setTimeout(() => loadVoices(), 250);
        }
        if (target.type === 'range') {
          change(target.dataset.settingsKey, Number(target.value));
          dialog.querySelector('[data-settings-output="' + target.dataset.settingsKey + '"]').textContent = target.value;
          if (audio && target.dataset.settingsKey === 'config.volume') audio.volume = Number(target.value);
        }
      });
      dialog.addEventListener('change', (event) => {
        const target = event.target;
        if (target.matches('[data-voice-scope]')) { scope = target.value; void loadVoices(); return; }
        if (target.matches('[data-voice-language]')) { voiceLanguage = target.value; void loadVoices(); return; }
        if (target.matches('[data-voice-accent]')) { voiceAccent = target.value.trim(); void loadVoices(); return; }
        const key = target.dataset.settingsKey;
        if (!key || target.type === 'range') return;
        if (target.type === 'number' && (!target.value || !target.checkValidity())) {
          target.reportValidity();
          target.value = read().voiceConfig[key.split('.').at(-1)];
          return;
        }
        let value = target.type === 'checkbox' ? target.checked : target.type === 'number' ? Number(target.value) : target.value;
        if (key === 'config.asrSampleRate') value = Number(value);
        if (key === 'config.pronunciationDictionaries') {
          const ids = value.split(/[,，]/).map((pair) => pair.trim()).filter(Boolean);
          if (ids.length > 3 || ids.some((pair) => !/^[a-zA-Z0-9_-]{1,128}\/[a-zA-Z0-9_-]{1,128}$/.test(pair))) {
            target.setCustomValidity('请按「词典 ID/版本 ID」填写。最多三组，用逗号分隔。');
            target.reportValidity();
            target.setCustomValidity('');
            return;
          }
          value = ids.map((pair) => {
            const [pronunciation_dictionary_id, version_id] = pair.split('/');
            return { pronunciation_dictionary_id, version_id };
          });
        }
        // Keep verification in sync unless the user explicitly chose a different model.
        if (key === 'fastModel' && read().slowModel === read().fastModel) change('slowModel', value);
        change(key, value);
        if (key === 'ttsModel') {
          if (previewKey) stopPreview('模型已切换');
          const chosen = catalog.ttsModels.find((item) => item.id === value);
          if (!chosen?.languages?.some((item) => item.code === read().voiceConfig.ttsLanguage)) change('config.ttsLanguage', 'auto');
          if (chosen?.outputFormats?.length && !chosen.outputFormats.includes(read().voiceConfig.outputFormat)) change('config.outputFormat', chosen.outputFormats[0]);
          change('voiceId', defaultVoiceId());
          selectedVoiceName = '';
          voiceLanguage = '';
          void loadVoices();
        }
        if (key === 'config.endpointMinMs' && value > read().voiceConfig.endpointMaxMs) change('config.endpointMaxMs', value);
        if (['ttsModel', 'fastModel', 'slowModel', 'asrModel', 'config.autoMode', 'config.allowInterruption', 'config.silenceStrategy', 'config.hangupStrategy', 'config.endpointMinMs'].includes(key)) draw();
      });
      document.body.append(dialog);
    }
    const signal = panel.open(button);
    voiceListState = 'pending';
    voiceStatus = '正在载入 ElevenLabs 音色…';
    voices = [];
    nextCursor = null;
    catalogStatus = loaded ? '' : '正在加载模型列表…';
    draw();
    if (!loaded) {
      fetch(endpoint('/api/voice/catalog'), { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) }).then(async (response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const next = await response.json();
        if (signal.aborted) return;
        if (!Array.isArray(next?.ttsModels) || !next.ttsModels.length) {
          throw new Error('使用内置配置');
        }
        // The token issuer lists direct API models. The deployed agent uses
        // LiveKit Inference for recognition and dialogue, ElevenLabs for audio.
        catalog = { ...fallbackModels, ttsModels: next.ttsModels };
        loaded = true;
        catalogStatus = '';
        draw();
      }).catch(error => {
        if (signal.aborted) return;
        catalogStatus = '暂时无法加载完整的模型列表，先显示内置选项。';
        draw();
      });
    }
    void loadVoices();
  }

  return {
    open,
    // Route changes give focus to the new page instead of the old dialog trigger.
    close: () => panel?.close(false),
    modelName: (id) => englishModelName(catalog.llmModels, id),
    voiceName: (id) => id === defaultVoiceId() ? defaultVoiceName() : voices.find((item) => item.id === id)?.name || (id === read().voiceId ? selectedVoiceName : '') || id
  };
}
