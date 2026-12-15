// Steps follow each scenario's workflow in data/projects.js. ASR can produce
// multiple final segments per turn, so never count transcripts as quiz answers.
export function nextVoiceStep(scenario, current, event) {
  if (event.type === 'agent_joined') return Math.max(current, 1);
  const text = event.text || event.transcript;
  const hasText = typeof text === 'string' && text.trim().length > 0;
  const replied = event.type === 'tts_text' && hasText && !event.interrupted &&
    (!event.role || event.role === 'assistant');

  if (scenario === 'football') {
    // The agent emits these codes for committed choices, separately from speech.
    if (event.type === 'knowledge_hit') {
      if (event.code === 'football.consent') return Math.max(current, 2);
      if (/^football\.round_[1-4]$/.test(event.code)) return Math.max(current, 3);
      if (event.code === 'football.result') return Math.max(current, 4);
    }
    if (current === 4 && replied) return 5;
  }

  if (scenario === 'carrier') {
    if (event.type === 'handoff' || (event.type === 'ended' && current > 0)) return 5;
    if (current === 5) return current;
    // A follow-up reopens intent detection. The greeting alone isn't an answer.
    if (event.type === 'final_transcript' && hasText && (!event.role || event.role === 'user')) return 2;
    if (event.type === 'knowledge_hit') return Math.max(current, 3);
    if (current >= 2 && replied) return 4;
  }

  return current;
}
