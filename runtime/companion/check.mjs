import assert from 'node:assert/strict';
import { createCompanionSandbox } from '../../src/companion/sandbox.js';
import { createCompanionClient } from '../../src/companion/client.js';

const sandboxEvents = [];
const sandbox = createCompanionSandbox({
  responseDelayMs: 5, actionDelayMs: 5, onEvent: (event) => sandboxEvents.push(event),
});
await sandbox.startSession();
await sandbox.receiveVoiceTranscript('你好，小满');
sandbox.queueAction('wave');
sandbox.queueAction('heart');
await new Promise((resolve) => setTimeout(resolve, 35));
assert(sandboxEvents.every((event) => event.simulated));
assert.deepEqual(sandboxEvents.filter(({ type }) => type === 'action_completed').map(({ data }) => data.actionId), ['wave', 'heart']);
assert(sandboxEvents.some(({ type }) => type === 'assistant_transcript'));
const canceledReply = sandbox.chat('这条回复应当取消');
sandbox.endSession();
await canceledReply;
assert.equal(sandbox.getState().status, 'ended');
assert.equal(sandbox.getState().messages.length, 2);
sandbox.destroy();

class TestTrack extends EventTarget {
  enabled = true;
  readyState = 'live';

  constructor(kind) {
    super();
    this.kind = kind;
  }

  stop() { this.readyState = 'ended'; }
}

globalThis.MediaStream = class {
  tracks = [];

  addTrack(track) { this.tracks.push(track); }
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter(({ kind }) => kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter(({ kind }) => kind === 'video'); }
};

const micTrack = new TestTrack('audio');
const microphone = new MediaStream();
microphone.addTrack(micTrack);
Object.defineProperty(globalThis, 'navigator', {
  configurable: true, value: { mediaDevices: { getUserMedia: async () => microphone } },
});

let pc;
globalThis.RTCPeerConnection = class extends EventTarget {
  iceGatheringState = 'complete';
  channel = Object.assign(new EventTarget(), { readyState: 'open', close() { this.readyState = 'closed'; } });
  directions = [];

  constructor() {
    super();
    pc = this;
  }

  createDataChannel(label) {
    assert.equal(label, 'chat');
    return this.channel;
  }

  addTrack(track) { this.publishedTrack = track; }
  addTransceiver(kind, { direction }) { this.directions.push([kind, direction]); }
  async createOffer() { return { sdp: 'offer-sdp', type: 'offer' }; }
  async setLocalDescription(offer) { this.localDescription = offer; }
  async setRemoteDescription(answer) {
    assert.deepEqual(answer, { type: 'answer', sdp: 'answer-sdp' });
    for (const kind of ['video', 'audio']) {
      this.dispatchEvent(Object.assign(new Event('track'), { track: new TestTrack(kind) }));
    }
    this.connectionState = 'connected';
  }

  close() { this.connectionState = 'closed'; }
};

const requests = [];
let actionsAvailable = true;
let offerStatus = 200;
globalThis.fetch = async (url, options) => {
  const path = new URL(url).pathname;
  requests.push([path, options.body ? JSON.parse(options.body) : undefined]);
  if (path.endsWith('/config')) {
    return Response.json({ actions: actionsAvailable ? ['wave', 'nod', null] : [] });
  }
  if (path.endsWith('/offer')) {
    return Response.json({ sessionid: '123', sdp: 'answer-sdp', type: 'answer' }, { status: offerStatus });
  }
  if (path === '/action' && JSON.parse(options.body).action === 'unknown') {
    return Response.json({ code: -1, msg: 'unknown action' });
  }
  return Response.json({ code: 0, data: null });
};

const rtcEvents = [];
const streams = [];
const callbacks = {
  onEvent: (event) => rtcEvents.push(event),
  onStream: (stream) => streams.push(stream),
  onError: (error) => { throw error; },
};
const client = createCompanionClient({
  endpoint: 'http://127.0.0.1:18020', channel: 'xiaoman', ...callbacks,
});
const session = await client.connect();
assert.deepEqual(session.actions, ['wave', 'nod']);
assert.equal(session.micAvailable, true);
assert.equal(pc.publishedTrack, micTrack);
assert.deepEqual(pc.directions, [['video', 'recvonly']]);
assert.equal(pc.connectionState, 'connected');
assert.deepEqual(requests[1], ['/channel/offer', { sdp: 'offer-sdp', type: 'offer', slug: 'xiaoman' }]);
pc.channel.dispatchEvent(new MessageEvent('message', { data: '{"status":"user","text":"你好"}' }));
assert.deepEqual(rtcEvents.at(-1).message, { status: 'user', text: '你好' });
assert.equal(client.setMic(false), true);
assert.equal(micTrack.enabled, false);
await client.chat('小满');
await client.action('wave');
await client.interrupt();
assert.deepEqual(requests.slice(-3), [
  ['/human', { sessionid: '123', text: '小满', type: 'chat', interrupt: true }],
  ['/action', { sessionid: '123', action: 'wave' }],
  ['/interrupt_talk', { sessionid: '123' }],
]);
await assert.rejects(client.action('unknown'), /unknown action/);
const received = streams.at(-1);
assert.equal(received.getTracks().length, 2);
client.close();
assert.equal(streams.at(-1), null);
assert.equal(micTrack.readyState, 'ended');
assert(received.getTracks().every(({ readyState }) => readyState === 'ended'));
assert.equal(pc.channel.readyState, 'closed');
assert.equal(pc.connectionState, 'closed');
await assert.rejects(client.chat('已结束'), /尚未连接/);

actionsAvailable = false;
offerStatus = 503;
const failed = createCompanionClient({ endpoint: 'https://mynah.example', ...callbacks });
await assert.rejects(failed.connect({ microphone: false }), /HTTP 503/);
assert.deepEqual(pc.directions, [['video', 'recvonly'], ['audio', 'recvonly']]);
assert.equal(pc.connectionState, 'closed');

// A microphone permission prompt can finish after the user has hung up.
const lateTrack = new TestTrack('audio');
const lateStream = new MediaStream();
lateStream.addTrack(lateTrack);
let grantMic;
navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => { grantMic = resolve; });
const canceled = createCompanionClient({ endpoint: 'https://mynah.example', ...callbacks });
const pending = canceled.connect();
canceled.close();
grantMic(lateStream);
await assert.rejects(pending, { name: 'AbortError' });
assert.equal(lateTrack.readyState, 'ended');

console.log('Companion checks passed (Sandbox simulation and mocked Mynah browser contract).');
