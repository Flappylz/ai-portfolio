const backupRuntime = 'https://fengliangze-ai-voice-runtime-kv.760871196.workers.dev';

// A healthy edge can serve the Sandbox even when its live providers are absent.
export async function findVoiceRuntime(primary, signal) {
  const candidates = new Set([primary, backupRuntime].filter(Boolean).map((url) => url.replace(/\/+$/, '')));
  for (const base of candidates) {
    signal.throwIfAborted();
    try {
      const response = await fetch(base + '/api/health', {
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      });
      if (!response.ok) continue;
      const health = await response.json();
      if (health.ok && health.config?.livekit !== false && health.config?.elevenlabs !== false) return base;
    } catch {
      signal.throwIfAborted();
    }
  }
  return '';
}
