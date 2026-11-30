import { readFile, stat } from 'node:fs/promises';

const files = ['index.html', 'src/main.js', 'src/styles.css', 'src/data/projects.js', 'src/voice-settings.js', 'src/companion/sandbox.js', 'src/companion/client.js'];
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
const companion = await readFile('src/companion/sandbox.js', 'utf8');
const companionClient = await readFile('src/companion/client.js', 'utf8');
const runtimeAgent = await readFile('runtime/agent/agent.mjs', 'utf8');
const runtimeServer = await readFile('runtime/server.mjs', 'utf8');
const runtimeWorker = await readFile('runtime/worker/index.js', 'utf8');
const runtimeCompanion = await readFile('runtime/companion/server.mjs', 'utf8');
const companionEnv = await readFile('runtime/companion/.env.example', 'utf8');
const siteText = main + index + voiceSettings + projects + companion + companionClient;
for (const required of ['apps', 'appLauncher', 'mission-console', 'START HERE', 'readout-entry', '三个可以马上体验的', '体验入口', 'aboutView', 'projectsView', 'methodView', 'contactView', 'resume-download', 'assets/portfolio-qr.svg', 'voiceScenarioView', 'companionView', 'companionCaseView', 'companion-stage', 'companion-dock-button', 'companion-action-chip', 'COMPANION_STATUS', 'createCompanionSandbox', 'voice-details', 'avatar-pulse-canvas', 'avatar-aura', 'avatar-state-dot', 'avatar-figure-image', 'architecture-live-strip', 'architecture-pipeline-node', 'voice-catalog-empty', 'fallbackVoices', 'EXAVITQu4vr4xnSDxMaL', 'CwhRBWXzGAHq8TQ4Fs17', 'runtimeMode', 'voiceCallStatus', 'LiveKit WebRTC', 'SANDBOX / SIMULATED', 'hashchange', "segments[1] === 'airline'", "query.get('scenario') === 'airline'", 'github.com/Flappylz', 'speechSynthesis', 'partial_transcript', 'tts_first_byte', 'data-voice-captions', 'data-voice-model', 'data-voice-agent-model', 'data-voice-asr-model', 'data-voice-tone', 'data-voice-pitch', 'data-voice-volume', 'data-voice-preview', 'data-voice-style', 'data-voice-output-format', 'data-voice-chunk-schedule', 'data-voice-barge-in', 'voiceInsights', 'eleven_turbo_v2_5', 'model-voice-panel', 'config.systemPrompt', 'Basic 设置', '先选模型 · 再选音色 · 试听', 'fengliangze-ai-voice-runtime.wellsfung.chatgpt.site']) {
  if (!siteText.includes(required)) {
    console.error(`Missing required site behavior: ${required}`);
    failed = true;
  }
}
for (const [file, text, required] of [
  ['runtime/agent/agent.mjs', runtimeAgent, 'customSystemPrompt'],
  ['runtime/server.mjs', runtimeServer, 'systemPrompt'],
  ['runtime/worker/index.js', runtimeWorker, 'systemPrompt'],
  ['src/companion/client.js', companionClient, 'createCompanionClient'],
  ['runtime/companion/server.mjs', runtimeCompanion, '/api/companion/session'],
  ['runtime/companion/.env.example', companionEnv, 'VIDU_API_KEY']
]) {
  if (!text.includes(required)) {
    console.error(`Missing runtime behavior in ${file}: ${required}`);
    failed = true;
  }
}

for (const required of ['sandboxProvider', 'viduProvider', '/api/companion/chat', '/api/companion/action', '/api/companion/events']) {
  if (!runtimeCompanion.includes(required)) {
    console.error(`Missing companion runtime behavior: ${required}`);
    failed = true;
  }
}
for (const required of ['VIDU_API_BASE_URL', 'VIDU_AVATAR_ID', 'VIDU_MODEL']) {
  if (!companionEnv.includes(required)) {
    console.error(`Missing companion environment variable example: ${required}`);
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

for (const avatar of ['carrier-lan.png', 'carrier-lan-speaking.png', 'football-leo.png', 'football-leo-speaking.png', 'companion-xiaoman.svg']) {
  try {
    const info = await stat(`public/assets/avatars/${avatar}`);
    if (!info.isFile() || info.size < 1000) throw new Error('invalid avatar asset');
  } catch {
    console.error(`Missing or invalid avatar asset: ${avatar}`);
    failed = true;
  }
}

const { apps, voiceScenarios } = await import('../src/data/projects.js');
const appIds = apps.map((item) => item.id).join(',');
const scenarioIds = voiceScenarios.map((item) => item.id).join(',');
if (appIds !== 'carrier,football,companion' || scenarioIds !== 'carrier,football') {
  console.error(`Unexpected product scope: apps=${appIds} scenarios=${scenarioIds}`);
  failed = true;
}
const airlineFiles = ['src/data/projects.js', 'src/voice-settings.js', 'runtime/agent/agent.mjs', 'runtime/agent/grounded-replies.mjs', 'runtime/agent/grounded-replies.test.mjs', 'runtime/server.mjs', 'runtime/worker/index.js', 'runtime/.env.example', 'runtime/worker/README.md', 'runtime/LIVEKIT_RUNBOOK.md', 'README.md'];
for (const file of airlineFiles) {
  const text = await readFile(file, 'utf8').catch(() => '');
  if (/airline|lina|航空|票面|XrExE9yKIg1WjnnlVkGX/i.test(text)) {
    console.error(`Removed product reference found in ${file}`);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log('Portfolio static checks passed.');
