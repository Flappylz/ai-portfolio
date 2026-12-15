import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { episodePreview, aiSourcesCaseView } from '../src/ai-sources-case.js';

const files = ['index.html', 'src/main.js', 'src/styles.css', 'src/data/projects.js', 'src/voice-settings.js', 'src/companion/sandbox.js', 'src/companion/client.js', 'src/portfolio.js', 'src/portfolio.css', 'src/site-frame.js', 'src/voice-defaults.js', 'src/text-demo.js', 'src/record-page.js', 'src/demo-frame.css', 'src/companion/config.js', 'src/voice-runtime.js', 'src/ai-sources-case.js'];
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
const portfolio = await readFile('src/portfolio.js', 'utf8');
const aiSources = await readFile('src/ai-sources-case.js', 'utf8');
const voiceRuntime = await readFile('src/voice-runtime.js', 'utf8');
const frame = await readFile('src/site-frame.js', 'utf8');
const demo = await readFile('src/text-demo.js', 'utf8');
const siteText = demo + frame + main + index + voiceSettings + projects + companion + companionClient + portfolio + aiSources + voiceRuntime;
for (const required of ['apps', 'appLauncher', 'identity-hero', '查看作品', '联系我', 'featured-case', '更多作品', '#/projects/ai-sources', 'aiSourcesCaseView', 'stopAiSourcesAudio', 'accessLegend', 'accessBadge', '/api/health', 'og:image', 'twitter:card', 'aboutView', 'projectsView', 'methodView', 'contactView', 'resume-download', 'assets/portfolio-qr.svg', 'voiceScenarioView', 'companionView', 'companionCaseView', 'companion-stage', 'companion-dock-button', 'companion-action-chip', 'COMPANION_STATUS', 'createCompanionSandbox', 'voice-details', 'avatar-pulse-canvas', 'avatar-aura', 'avatar-state-dot', 'avatar-figure-image', 'architecture-live-strip', 'architecture-pipeline-node', 'voice-catalog-empty', 'fallbackVoices', 'EXAVITQu4vr4xnSDxMaL', 'CwhRBWXzGAHq8TQ4Fs17', 'runtimeMode', 'voiceCallStatus', 'LiveKit WebRTC', 'SANDBOX / SIMULATED', 'hashchange', "segments[1] === 'airline'", "query.get('scenario') === 'airline'", 'github.com/Flappylz', 'speechSynthesis', 'partial_transcript', 'tts_first_byte', 'data-voice-captions', 'data-voice-model', 'data-voice-agent-model', 'data-voice-asr-model', 'data-voice-tone', 'data-voice-pitch', 'data-voice-volume', 'data-voice-preview', 'data-voice-style', 'data-voice-output-format', 'data-voice-chunk-schedule', 'data-voice-barge-in', 'voiceInsights', 'eleven_turbo_v2_5', 'model-voice-panel', 'config.systemPrompt', 'Basic 设置', '先选模型 · 再选音色 · 试听', 'fengliangze-ai-voice-runtime.wellsfung.chatgpt.site']) {
  if (!siteText.includes(required)) {
    console.error(`Missing required site behavior: ${required}`);
    failed = true;
  }
}
for (const [file, text, required] of [
  ['runtime/agent/agent.mjs', runtimeAgent, 'customSystemPrompt'],
  ['runtime/server.mjs', runtimeServer, 'systemPrompt'],
  ['runtime/worker/index.js', runtimeWorker, 'systemPrompt'],
  ['src/companion/client.js', companionClient, 'createCompanionClient']
]) {
  if (!text.includes(required)) {
    console.error(`Missing runtime behavior in ${file}: ${required}`);
    failed = true;
  }
}

for (const file of [...files, 'runtime/worker/index.js', 'runtime/worker/cloudflare-proxy.js', 'runtime/wrangler.kv.jsonc', '.github/workflows/deploy-pages.yml']) {
  if (/\bvidu\b|VIDU_|AliRTC|VITE_COMPANION_RUNTIME_URL/i.test(await readFile(file, 'utf8'))) {
    console.error(`${file}: retired Companion provider reference`);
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

for (const avatar of ['carrier-lan.png', 'carrier-lan-speaking.png', 'football-leo.png', 'football-leo-speaking.png', 'companion-xiaoman.jpg']) {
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
if (appIds !== 'carrier,football,companion,ai-sources' || scenarioIds !== 'carrier,football') {
  console.error(`Unexpected product scope: apps=${appIds} scenarios=${scenarioIds}`);
  failed = true;
}
const expectedAccess = {
  carrier: 'call', football: 'call', companion: 'sandbox', 'ai-sources': 'public'
};
// Every visible proof and every published attachment must belong to a listed case.
for (const folder of ['public/evidence', 'evidence']) {
  assert.deepEqual((await readdir(folder)).filter(name => !name.startsWith('.')).sort(),
    apps.map(item => item.id).sort());
}
for (const item of apps) {
  for (const field of ['capability', 'context', 'responsibility', 'question']) assert.ok(item[field]?.trim(), item.id + ' needs ' + field);
  const study = item.caseStudy ?? voiceScenarios.find(scenario => scenario.id === item.id)?.caseStudy;
  for (const field of ['problem', 'decision', 'tradeoff', 'result']) assert.ok(study?.[field]?.trim(), item.id + ' needs ' + field);
  assert.equal(item.access, expectedAccess[item.id], `Incorrect access mode for ${item.id}`);
  assert.equal(item.caseRoute, '#/projects/' + item.id, `Missing case route for ${item.id}`);
}
assert.ok(main.includes("asset('evidence/' + item.id + '/')"));
assert.ok(main.includes('免麦克风文字体验') && main.includes('&amp;mode=text'));
assert.doesNotMatch(demo, /confidence:|voiceInsights|voiceMetrics|scenario\.reply/);
for (const { id, caseRoute } of apps) {
  const page = await readFile(`evidence/${id}/index.html`, 'utf8');
  assert.ok(page.includes(`href="../../${caseRoute}"`), id + ' needs a return link');
  assert.match(page, /2026\.\d{2}\.\d{2}/);
  assert.match(page, /<dd>\d/);
  const file = id === 'ai-sources' ? 'snapshot.json' : 'observations.json';
  assert.ok(page.includes(`href="./${file}" download`));
  const raw = await readFile(`public/evidence/${id}/${file}`, 'utf8');
  const data = JSON.parse(raw);
  assert.ok(page.includes((data.date || data.week).replaceAll('-', '.')));
  assert.doesNotMatch(page + raw, /sessionId|accessToken|audio-reviews|127\.0\.0\.1/i);
  for (const run of data.runs || []) {
    assert.equal(run.scenario, id);
    assert.equal(Number((run.t_agent_joined_ms - run.t_rtc_connected_ms).toFixed(1)), run.rtc_to_agent_ms);
  }
}
const baseStyles = await readFile('src/styles.css', 'utf8');
const portfolioStyles = await readFile('src/portfolio.css', 'utf8');
const demoStyles = await readFile('src/demo-frame.css', 'utf8');
const declarations = new Set([...baseStyles.matchAll(/(--portfolio-[\w-]+):/g)].map(match => match[1]));
for (const match of (portfolioStyles + demoStyles).matchAll(/var\((--portfolio-[\w-]+)([^)]*)\)/g)) {
  assert.ok(declarations.has(match[1]), 'Missing design token ' + match[1]);
  assert.equal(match[2], '', 'Use the shared design token without a local fallback');
}
assert.doesNotMatch(baseStyles + portfolioStyles, /fonts\.googleapis\.com/);
for (const topic of ['voice', 'sources']) {
  assert.ok(portfolio.includes('#/method?topic=' + topic));
  assert.ok(main.includes('id="method-' + topic + '"'));
}
for (const stem of ['carrier-lan', 'carrier-lan-speaking', 'football-leo', 'football-leo-speaking', 'companion-xiaoman']) {
  for (const suffix of ['.webp', '@2x.webp']) {
    const image = await readFile('public/assets/avatars/' + stem + suffix);
    if (image.toString('ascii', 8, 12) !== 'WEBP' || image.length > 150_000) {
      console.error('Invalid responsive portrait: ' + stem + suffix);
      failed = true;
    }
  }
}
// The case demonstrates a fixed, cited episode even as the public app publishes new ones.
const product = apps.find(item => item.id === 'ai-sources');
assert.equal(product.route, 'https://ai-big-bang.760871196.workers.dev/');
const preview = episodePreview(product);
assert.match(preview, /data-episode-toggle/);
assert.match(preview, /<audio preload="none"/);
assert.doesNotMatch(preview, /autoplay|<img|audio-reviews/);
assert.ok(portfolio.includes('episodePreview(item)'));
const directory = new URL('digest/2026-12-15/', product.route).href;
const snapshot = JSON.parse(await readFile('public/evidence/ai-sources/snapshot.json', 'utf8'));
assert.equal(snapshot.week, '2026-12-15');
assert.deepEqual(snapshot.window, { from: '2026-12-13', to: '2026-12-15', timezone: 'Asia/Riyadh' });
assert.deepEqual(snapshot.evidence, { manifest: directory + 'manifest.json', overview: directory + 'overview.json' });
assert.equal(snapshot.registry_source_count, 23);
assert.equal(snapshot.active_source_count, 15);
assert.deepEqual(snapshot.source_status_counts, { ok: 12, watchlist_only: 3, deferred: 8 });
assert.deepEqual(snapshot.ok_platform_counts, { youtube: 9, bilibili: 3 });
assert.equal(snapshot.included_item_count, 12);
assert.equal(new Set(snapshot.sources.map(source => source.url)).size, snapshot.included_item_count);
assert.equal(snapshot.audio_duration, 408.74);
assert.equal(snapshot.editorial.model, 'gpt-6.2-sol');
assert.equal(snapshot.audio.model, 'eleven_v4');
assert.deepEqual(snapshot.audio.voices, ['Shirley Wong · 北京普通话', 'Anzhao · 北京普通话']);
assert.equal(snapshot.audio.turns, 29);
assert.equal(snapshot.chapters.length, 6);
assert.ok(preview.includes(directory + 'podcast.mp3'));
assert.ok(preview.includes('06:49'));
assert.ok(portfolio.includes('2026.12.15') && portfolio.includes('12 条更新'));
assert.match(main, /'\#daily\/' \+ episodeDate/);
const detail = aiSourcesCaseView(product, '', path => '/ai-portfolio/' + path);
assert.ok(detail.includes(`href="${product.route}"`), 'The case must open the public player.');
assert.ok(detail.includes('href="/ai-portfolio/evidence/ai-sources/snapshot.json"'), 'Missing snapshot link.');
assert.deepEqual([...detail.matchAll(/data-episode-offset="([\d.]+)"/g)].map(match => Number(match[1])),
  snapshot.chapters.slice(1).map(chapter => chapter.start_seconds));
assert.doesNotMatch(detail + preview, /audio-reviews|127\.0\.0\.1|localhost|2026-12-12/);
const audioTag = detail.match(/<audio\b[^>]*>/)?.[0] || '';
assert.match(audioTag, /\bcontrols\b/);
assert.match(audioTag, /\bpreload="none"/);
assert.ok(!audioTag.includes('autoplay'));
for (const file of ['podcast.mp3', 'deck.pdf', 'deck.pptx', 'script.md', 'sources.csv']) {
  const url = directory + file;
  assert.ok(snapshot.artifacts.includes(file), `Missing episode artifact: ${file}`);
  assert.equal(snapshot.artifact_urls[file], url);
  const rendered = file === 'podcast.mp3' ? audioTag : detail;
  const attribute = file === 'podcast.mp3' ? 'src' : 'href';
  assert.ok(rendered.includes(`${attribute}="${url}"`), `The case must expose the actual ${file} URL.`);
}
for (const platform of ['youtube', 'bilibili']) {
  const linked = snapshot.sources.some(source => source.platform === platform && detail.includes(`href="${source.url}"`));
  assert.ok(linked, `The case needs an original ${platform} source from the episode.`);
}
for (const [tag] of detail.matchAll(/<a\s[^>]*href="https:[^>]*>/g)) {
  assert.match(tag, /target="_blank"/);
  assert.match(tag, /rel="[^"]*\bnoopener\b[^"]*"/);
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
