import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const port = 8898;
const child = spawn(process.execPath, ['runtime/companion/server.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    COMPANION_PORT: String(port),
    RUNTIME_ENV_FILE: '/dev/null',
    VIDU_API_KEY: '',
    VIDU_AVATAR_ID: '',
    VIDU_MODEL: 'vidu-s2',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });
const stop = () => { if (!child.killed) child.kill('SIGTERM'); };
process.on('exit', stop);

async function waitForServer() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/companion/health`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`companion runtime did not start: ${output}`);
}

try {
  await waitForServer();
  const base = `http://127.0.0.1:${port}`;
  const sandboxResponse = await fetch(`${base}/api/companion/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'live' }),
  });
  const sandbox = await sandboxResponse.json();
  if (sandboxResponse.status !== 201 || sandbox.mode !== 'sandbox' || !sandbox.simulated || !sandbox.fallbackReason) {
    throw new Error('missing-key session did not fall back to Sandbox');
  }

  const events = [];
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/companion/events?sessionId=${sandbox.sessionId}`);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('companion event stream timed out')), 1500);
    socket.once('open', () => { clearTimeout(timer); resolve(); });
    socket.once('error', reject);
  });
  socket.on('message', (raw) => events.push(JSON.parse(raw.toString())));

  const chatResponse = await fetch(`${base}/api/companion/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: sandbox.sessionId, text: '你好' }),
  });
  const chatText = await chatResponse.text();
  if (!chatResponse.ok || !chatText.includes('text_delta') || !chatText.includes('done')) throw new Error('sandbox chat stream failed');

  const actionResponse = await fetch(`${base}/api/companion/action`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: sandbox.sessionId, action: 'heart' }),
  });
  if (actionResponse.status !== 202) throw new Error('sandbox action failed');
  await new Promise((resolve) => setTimeout(resolve, 100));
  socket.close();
  if (!events.some((event) => event.type === 'session_created') || !events.some((event) => event.type === 'action')) {
    throw new Error('companion event stream missing trace events');
  }

  const strictResponse = await fetch(`${base}/api/companion/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'live', strictLive: true }),
  });
  const strict = await strictResponse.json();
  if (strictResponse.status !== 503 || strict.error !== 'VIDU_CREDENTIALS_MISSING') throw new Error('strict LIVE guard failed');
  console.log('companion runtime check passed', JSON.stringify({ events: events.length, strict: strict.error }));
} finally {
  stop();
}
