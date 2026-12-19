import { astra, dialogueModels, modelMethod } from '../runtime/agent/voice-profile.mjs';

export function modelChoices({ fastModel, slowModel }) {
  return { fastModel, slowModel };
}

export function effectiveModels(event, previous = {}) {
  const sources = { livekit_inference: 'LiveKit Inference', openai_responses: 'OpenAI', deepseek_api: 'DeepSeek API' };
  return {
    ...previous,
    fastModel: event.fastModel || event.agentModel || previous?.fastModel,
    slowModel: event.slowModel || previous?.slowModel,
    asrModel: event.asrModel || previous?.asrModel,
    ttsModel: event.ttsModel || previous?.ttsModel,
    voiceId: event.voiceId || previous?.voiceId,
    modelSource: sources[event.modelSource] || previous?.modelSource,
    partialReply: event.partialReply === true,
    switched: event.type === 'model_fallback' || Boolean(previous?.switched),
  };
}

// No extra round trip for the default. When a previous signer has rewritten
// a manual choice, wait for the agent to acknowledge it before sending audio.
export function confirmVoiceModels(sessionId, requested, localParticipant) {
  const manual = requested.fastModel !== astra || requested.slowModel !== astra;
  let resolve;
  let started = false;
  const ready = new Promise(done => { resolve = done; });
  return {
    manual,
    async joined(event, participant) {
      if (!manual || started || event.sessionId !== sessionId || !participant?.isAgent) return;
      started = true;
      const matches = data => data?.fastModel === requested.fastModel && data?.slowModel === requested.slowModel;
      if (matches(event)) return resolve(event);
      try {
        const payload = await localParticipant.performRpc({
          destinationIdentity: participant.identity, method: modelMethod,
          payload: JSON.stringify({ sessionId, ...modelChoices(requested) }), responseTimeout: 4500,
        });
        const answer = JSON.parse(payload);
        resolve(matches(answer) && dialogueModels.includes(answer.fastModel) && dialogueModels.includes(answer.slowModel)
          ? { ...event, ...modelChoices(answer), modelSource: answer.modelSource, slowModelSource: answer.slowModelSource }
          : null);
      } catch { resolve(null); }
    },
    async wait() {
      if (!manual) return;
      const timeout = setTimeout(() => resolve(null), 12000);
      const result = await ready;
      clearTimeout(timeout);
      if (!result) throw new Error('MODEL_CONFIRMATION_FAILED');
      return result;
    },
    cancel() { resolve(null); },
  };
}
