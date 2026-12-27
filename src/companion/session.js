import { astra, dialogueModel, speechModel } from '../../runtime/agent/voice-profile.mjs';
import { companionLimit, companionMethod, companionPrompt, companionVoice } from '../../runtime/agent/companion-profile.mjs';
import { newVoiceSettings } from '../voice-defaults.js';
import { confirmVoiceModels } from '../voice-models.js';
import { prepareVoice, warmSignaling } from '../voice-runtime.js';

// The hosted signer exposes a shared inbound channel. Use the explicit,
// server-recognized assistant preset and verify the returned role before
// sending user text or publishing any microphone audio.
export function companionRequest(choice = astra) {
  const model = dialogueModel(choice);
  return {
    scenario: 'carrier', direction: 'inbound', runtimeMode: 'live',
    language: 'zh', voiceId: companionVoice,
    asrModel: speechModel, fastModel: model, slowModel: model,
    ttsModel: 'eleven_flash_v2_5',
    voiceConfig: {
      ...newVoiceSettings, systemPrompt: companionPrompt, groundedFastPath: false,
      speculativeLookup: false, fastMaxOutputTokens: 288,
      asrLanguage: 'zh', asrKeyterms: ['小关'], ttsLanguage: 'zh',
      outputFormat: 'pcm_22050', stability: .48, similarity: .8, style: 0,
      speed: 1, volume: 1, tone: 'warm', emotion: 'neutral',
      chunkSchedule: '50,120,160,290', interruptionMinMs: 285,
      vadMinSilenceMs: 310, maxCallTime: companionLimit,
    },
  };
}

const loadClient = () => import('livekit-client');
const post = (base, path, data, opts) => fetch(base + '/api/voice/' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data), ...opts,
});

export function prepareCompanion(primary, signal) {
  // Only idempotent health checks and the client library, never a billable
  // session or a microphone request, may run before a deliberate interaction.
  if (!import.meta.env?.VITE_VOICE_RUNTIME_URL) warmSignaling('https://flappy-jjd6t72e.livekit.cloud', signal);
  return prepareVoice(primary, signal, loadClient);
}

export class CompanionSession {
  constructor({ runtime, model, onEvent, onAudio, onDisconnect }) {
    this.runtime = runtime;
    this.request = companionRequest(model);
    this.onEvent = onEvent;
    this.onAudio = onAudio;
    this.onDisconnect = onDisconnect;
    this.sequence = 0;
    this.captionEpoch = 0;
    this.closed = false;
  }

  connect() {
    return this.connecting ||= this.open();
  }

  async open() {
    const [base, { Room, RoomEvent }] = await Promise.all([this.runtime, loadClient()]);
    if (this.closed) return;
    if (!base) throw new Error('RUNTIME_UNAVAILABLE');
    this.base = base;
    const response = await post(base, 'session', this.request, { signal: AbortSignal.timeout(10500) });
    if (!response.ok) throw new Error(response.status === 429 ? 'LIMIT' : 'SESSION_FAILED');
    const { session } = await response.json();
    this.session = session;
    if (this.closed) return this.endSession();
    if (!session?.token || !session?.sessionId || !session?.serverUrl?.startsWith('wss://') ||
        session.voiceConfig?.systemPrompt !== companionPrompt) throw new Error('PROFILE_MISMATCH');

    const room = new Room({ adaptiveStream: true, dynacast: true });
    this.room = room;
    room.registerTextStreamHandler('lk.transcription', (reader, participant) =>
      this.captionStream(reader, participant.identity));
    const selection = confirmVoiceModels(session.sessionId, this.request, { performRpc: options => room.localParticipant.performRpc(options) });
    this.selection = selection;
    const joined = new Promise((resolve, reject) => {
      this.rejectJoin = reject;
      this.deadline = setTimeout(() => reject(new Error('CONNECT_TIMEOUT')), 22000);
      room.on(RoomEvent.Disconnected, () => {
        selection.cancel();
        if (this.closed) return;
        reject(new Error('CONNECTION_ENDED'));
        this.onDisconnect('CONNECTION_ENDED');
      });
      room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (!this.closed && track.kind === 'audio' && participant.isAgent) {
          this.audioId = _publication.trackSid;
          this.onAudio(track);
        }
      });
      room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (this.closed || !participant?.isAgent || topic !== 'voice-agent.events') return;
        let event;
        try { event = JSON.parse(new TextDecoder().decode(payload)); } catch { return; }
        if (event.sessionId !== session.sessionId) return;
        if (event.type === 'agent_joined') {
          if (event.scenario !== 'companion' || event.routing !== 'companion') return reject(new Error('PROFILE_MISMATCH'));
          this.agent = participant.identity;
          void selection.joined(event, participant);
          resolve(event);
        } else if (event.scenario === 'companion' && participant.identity === this.agent) {
          if (event.type === 'barge_in') this.captionEpoch++;
          this.onEvent(event);
        }
      });
    });
    try {
      const opening = room.connect(session.serverUrl, session.token).then(() => {
        if (this.closed) void room.disconnect();
        else this.inRoom = true;
      });
      const [, agent] = await Promise.all([opening, joined]);
      clearTimeout(this.deadline);
      const confirmed = await selection.wait();
      if (this.closed) return;
      this.joined = true;
      this.onEvent(confirmed || agent);
    } finally {
      clearTimeout(this.deadline);
    }
  }

  // The model may finish writing seconds before speech reaches the listener.
  // Only mirror the synchronized output stream onto the portrait. Never echo
  // the visitor's transcript, or a delayed chunk from a cancelled turn.
  async captionStream(reader, identity) {
    const track = reader.info?.attributes?.['lk.transcribed_track_id'];
    if (!this.agent || identity !== this.agent || (track && track !== this.audioId)) return;
    const epoch = this.captionEpoch;
    let text = '';
    try {
      for await (const part of reader) {
        if (this.closed || this.captionEpoch !== epoch) return;
        text = (text + part).slice(-200);
        this.onEvent({ type: 'spoken_caption', text });
      }
    } catch { /* The independent message transcript remains readable. */ }
  }

  async command(type, text) {
    if (!this.joined || this.closed) throw new Error('NO_ROOM');
    this.captionEpoch++;
    const payload = JSON.stringify({ type, seq: ++this.sequence, sessionId: this.session.sessionId, text });
    const answer = await this.room.localParticipant.performRpc({
      destinationIdentity: this.agent, method: companionMethod, payload, responseTimeout: 6000,
    });
    if (answer === 'limit' || answer === 'busy') throw new Error(answer.toUpperCase());
    if (!['accepted', 'speaking', 'stopped'].includes(answer)) throw new Error('TURN_REJECTED');
  }

  async publish(track) {
    if (this.closed || !this.joined) { track.stop(); return; }
    this.track = track;
    await this.room.localParticipant.publishTrack(track);
    if (this.closed || this.track !== track) track.stop();
  }

  stopMic() {
    const track = this.track;
    this.track = null;
    if (!track) return;
    track.stop();
    void this.room.localParticipant.unpublishTrack(track).catch(() => {});
  }

  endSession() {
    const id = this.session?.sessionId;
    if (!id || this.endSent) return;
    this.endSent = true;
    void post(this.base, 'end', { sessionId: id, reason: 'user' },
      { keepalive: true, signal: AbortSignal.timeout(5000) }).catch(() => {});
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.joined = false;
    this.stopMic();
    clearTimeout(this.deadline);
    this.rejectJoin?.(new Error('CLOSED'));
    this.selection?.cancel();
    if (this.room) void this.room.disconnect().catch(() => {});
    this.endSession();
  }
}

export async function openMicrophone() {
  const { createLocalAudioTrack } = await loadClient();
  return createLocalAudioTrack({ echoCancellation: true, autoGainControl: true, noiseSuppression: true });
}
