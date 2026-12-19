// Public demo profile. The token service can still send legacy direct-API model IDs.
export const speechModel = 'deepgram/nova-3';
export const dialogueModels = ['openai/gpt-4.1-mini', 'openai/gpt-4.1', 'openai/gpt-4o-mini'];

export function dialogueModel(requested) {
  return dialogueModels.includes(requested) ? requested : dialogueModels[0];
}

export function inferenceOptions(options) {
  return {
    max_tokens: options.maxOutputTokens,
    temperature: options.temperature,
    parallel_tool_calls: options.parallelToolCalls,
  };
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
