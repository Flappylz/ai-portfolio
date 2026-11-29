import { readFile, stat } from 'node:fs/promises';

const files = ['index.html', 'src/main.js', 'src/styles.css', 'src/data/projects.js', 'src/voice-settings.js'];
const forbidden = [/API_KEY\s*=/i, /SECRET\s*=/i, /TOKEN\s*=/i, /sk-[A-Za-z0-9]{16,}/, /BEGIN (RSA|OPENSSH|EC|PRIVATE) KEY/];
let failed = false;

for (const file of files) {
  const text = await readFile(file, 'utf8');
  for (const pattern of forbidden) {
    if (pattern.test(text)) {
      console.error(`${file}: forbidden pattern ${pattern}`);
      failed = true;
    }
  }
}

const main = await readFile('src/main.js', 'utf8');
const index = await readFile('index.html', 'utf8');
const voiceSettings = await readFile('src/voice-settings.js', 'utf8');
const projects = await readFile('src/data/projects.js', 'utf8');
const runtimeAgent = await readFile('runtime/agent/agent.mjs', 'utf8');
const runtimeServer = await readFile('runtime/server.mjs', 'utf8');
const runtimeWorker = await readFile('runtime/worker/index.js', 'utf8');
const siteText = main + index + voiceSettings + projects;
for (const required of ['apps', 'appLauncher', 'mission-console', 'aboutView', 'projectsView', 'methodView', 'contactView', 'resume-download', 'assets/portfolio-qr.svg', 'voiceScenarioView', 'voice-details', 'avatar-pulse-canvas', 'avatar-aura', 'avatar-state-dot', 'avatar-figure-image', 'architecture-live-strip', 'architecture-pipeline-node', 'voice-catalog-empty', 'fallbackVoices', 'EXAVITQu4vr4xnSDxMaL', 'XrExE9yKIg1WjnnlVkGX', 'CwhRBWXzGAHq8TQ4Fs17', 'runtimeMode', 'voiceCallStatus', 'LiveKit WebRTC', 'sandbox / simulated', 'hashchange', 'github.com/Flappylz', 'speechSynthesis', 'partial_transcript', 'tts_first_byte', 'data-voice-captions', 'data-voice-model', 'data-voice-agent-model', 'data-voice-asr-model', 'data-voice-tone', 'data-voice-pitch', 'data-voice-volume', 'data-voice-preview', 'data-voice-style', 'data-voice-output-format', 'data-voice-chunk-schedule', 'data-voice-barge-in', 'voiceInsights', 'eleven_turbo_v2_5', 'model-voice-panel', 'config.systemPrompt', 'Basic 设置', '先选模型 · 再选音色 · 试听', 'fengliangze-ai-voice-runtime.wellsfung.chatgpt.site']) {
  if (!siteText.includes(required)) {
    console.error(`Missing required site behavior: ${required}`);
    failed = true;
  }
}
for (const [file, text, required] of [
  ['runtime/agent/agent.mjs', runtimeAgent, 'customSystemPrompt'],
  ['runtime/server.mjs', runtimeServer, 'systemPrompt'],
  ['runtime/worker/index.js', runtimeWorker, 'systemPrompt']
]) {
  if (!text.includes(required)) {
    console.error(`Missing runtime behavior in ${file}: ${required}`);
    failed = true;
  }
}

for (const forbiddenRuntimeSecret of ['data-voice-api-key', 'xi-api-key', 'api.elevenlabs.io/v1/text-to-speech']) {
  if (main.includes(forbiddenRuntimeSecret) || voiceSettings.includes(forbiddenRuntimeSecret)) {
    console.error(`src/main.js: browser-side ElevenLabs secret path found: ${forbiddenRuntimeSecret}`);
    failed = true;
  }
}

for (const file of files) {
  const text = await readFile(file, 'utf8');
  if (text.includes('screenshots/')) {
    console.error(`${file}: legacy screenshot reference found`);
    failed = true;
  }
}

const resume = await readFile('public/resume/fengliangze-ai-product-manager.pdf');
if (resume.subarray(0, 5).toString() !== '%PDF-') {
  console.error('The public resume download is not a PDF.');
  failed = true;
}

for (const avatar of ['carrier-lan.png', 'carrier-lan-speaking.png', 'airline-lina.png', 'airline-lina-speaking.png', 'football-leo.png', 'football-leo-speaking.png']) {
  try {
    const info = await stat(`public/assets/avatars/${avatar}`);
    if (!info.isFile() || info.size < 1000) throw new Error('invalid avatar asset');
  } catch {
    console.error(`Missing or invalid avatar asset: ${avatar}`);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log('Portfolio static checks passed.');
