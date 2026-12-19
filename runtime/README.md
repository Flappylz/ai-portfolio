# Voice runtime

This directory contains the server boundary for the portfolio's live voice demos. The static frontend can run without it in `SANDBOX` mode, but `LIVE` mode requires a LiveKit project, an Agent worker and ElevenLabs server secrets.

See [`LIVEKIT_RUNBOOK.md`](./LIVEKIT_RUNBOOK.md) for the self-hosted and LiveKit Cloud setup sequence, required variables and verification commands.

The production image sets `VOICE_MODEL_SERVICE=livekit`. The hosted agent selects Nova-3 and the conversation models in `agent/voice-profile.mjs`. Its `agent_joined` event reports the models actually running. The session token and model catalog may identify legacy direct API defaults. The portfolio uses that catalog for audio synthesis options only. On local deployments that still need the direct OpenAI route, use `VOICE_MODEL_SERVICE=openai` with the corresponding key and a matching model catalog.

## Start locally

```bash
npm run runtime
```

Copy `.env.example` to a secret-managed environment. Do not commit the copy or paste provider keys into the frontend.

For local development, save the real values in `runtime/.env` or `runtime/.env.local` (both are ignored by Git). `.env.local` takes precedence when both exist, and values already present in the process environment take precedence over both.

Useful checks:

```bash
curl http://127.0.0.1:8787/api/health
npm run runtime:check
npm run runtime:openai-check
```

`runtime:openai-check` performs a real authenticated request to the OpenAI `/v1/models` endpoint without printing the key. To verify a minimal model generation as well, set `OPENAI_MODEL` and run `npm run runtime:openai-check -- --generation`. A missing key or failed upstream request exits with status 1.

The health endpoint exposes only boolean configuration state. Add `?openai=1` to run the same authenticated `/v1/models` probe; no key value is returned.

## Runtime contract

- `POST /api/voice/session` creates an inbound dialing session or an outbound ringing session.
- `POST /api/voice/answer` accepts an outbound call before WebRTC connection.
- `GET /api/voice/session/:sessionId/trace` returns the trace and event history.
- `POST /api/voice/end` closes a session and writes an `ended` event.
- `WS /api/voice/events?sessionId=...` streams session events.
- `WS /api/voice/tts?scenario=carrier&voiceId=...&modelId=eleven_flash_v2_5` proxies ElevenLabs `stream-input` without exposing the API key.
- `POST /api/voice/tts` is a compatibility wrapper over the same upstream WebSocket. It buffers the returned audio before responding for simple browser playback; use the WebSocket route for true chunk-by-chunk playback.

TTS client messages are JSON frames:

```json
{"type":"text","text":"这是一段增量文本","flush":false}
{"type":"flush"}
{"type":"end"}
```

The proxy returns `tts_ready`, `tts_first_byte`, `audio` (base64), `tts_final`, `tts_closed`, and safe error codes. Audio chunks are forwarded without decoding or persisting them. The Agent publishes `tts_text_delta` while aligned TTS text is being synthesized so the browser can render spoken subtitles before the turn is committed.

The server issues a short-lived LiveKit JWT in `LIVE` mode. The Agent worker is intentionally a separate process: this boundary can be deployed beside LiveKit Agents without putting a long-running worker inside the static GitHub Pages site.

## Fast / slow model routing

Both the spoken reply (priority) and background verification (low) default to `openai/gpt-6.3-astra`. Explicit choices can use `deepseek-ai/deepseek-v4.1-flash` for either. The agent only accepts the two public model IDs. A manual selection rewritten by a legacy signer is confirmed by the signed session visitor through LiveKit RPC before publishing microphone audio. Default calls need no additional handshake.

A provider quota response (including 402 or 429) moves both lanes to Flash until hangup. Switch only before the first spoken content or tool call for the affected turn. Never replay a partial response or tool. New sessions start with the selected preferences again. A generic connection failure or invalid request does not trigger a quota switch. The slow lane is bounded by `deepTimeoutMs` (default 5 seconds). Verifications can fail independently without ending a call.

Without `DEEPSEEK_API_KEY`, both models use the same LiveKit Inference project in the production image. Changing models cannot restore exhausted project funds. An optional **server-only** DeepSeek key on the agent enables the direct DeepSeek provider. It does not replace the project's RTC or speech recognition quotas. Never put a provider secret in Vite, dispatch metadata, browser settings, or test fixtures. Run `npm ci && npm run check` inside `runtime/agent` to test streaming errors and routing in addition to the web checks.

When required live credentials are missing, the server returns `LIVE_CREDENTIALS_MISSING` and lists only variable names. It never returns secret values. The frontend should show an explicit `SANDBOX / SIMULATED` fallback instead of fabricating connection metrics.
