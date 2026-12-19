// Shared, non-secret public contract. Older token services can send obsolete model IDs.
export const speechModel = 'deepgram/nova-3';
export const astra = 'openai/gpt-6.3-astra';
export const flash = 'deepseek-ai/deepseek-v4.1-flash';
// DeepSeek's API uses a different alias than the fully qualified LiveKit ID.
export const directFlash = 'deepseek-flash';
export const dialogueModels = [astra, flash];
export const modelMethod = 'portfolio.voice.models.v1';

export function dialogueModel(requested) {
  return dialogueModels.includes(requested) ? requested : astra;
}

export function dialogueName(id) {
  return id === astra ? 'GPT-6.3 Astra' : id === flash ? 'DeepSeek V4.1 Flash' : id;
}

export function inferenceOptions(model, options) {
  if (model === flash) {
    return { max_tokens: options.maxOutputTokens, thinking: { type: 'disabled' } };
  }
  return { max_completion_tokens: options.maxOutputTokens, reasoning_effort: options.reasoning?.effort || 'low' };
}

export function agentFailure(failure) {
  // Never forward provider payloads or credentials in room data or public traces.
  const code = {
    stt_error: 'SPEECH_RECOGNITION_UNAVAILABLE',
    llm_error: 'REPLY_UNAVAILABLE',
    tts_error: 'SPEECH_OUTPUT_UNAVAILABLE',
  }[failure?.type] || 'AGENT_UNAVAILABLE';
  return { code, recoverable: failure?.recoverable === true };
}
