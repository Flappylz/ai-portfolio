# Worker API adapter

This is an API-only Cloudflare Worker candidate for Codex Sites or a separate Workers deployment. It does not replace the static GitHub Pages/Codex Sites frontend and it does not run the long-lived LiveKit Agent worker.

## Environment bindings

Configure secrets with the provider secret store, never in source:

```text
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
LIVEKIT_AGENT_ID
ELEVENLABS_API_KEY
ELEVENLABS_VOICE_ID_CARRIER
ELEVENLABS_VOICE_ID_FOOTBALL
```

## Local validation

```bash
npx wrangler dev runtime/worker/index.js --local
curl http://127.0.0.1:8787/api/health
```

## Deployment shape

Use a separate Worker project with `runtime/worker/index.js` as `main`. Set secrets with `wrangler secret put ...`; do not commit a `.dev.vars` file. The Worker can issue short-lived LiveKit JWTs, stream the ElevenLabs `stream-input` WebSocket, and expose an ephemeral event/trace stream for the public demo. Requests are not session-affined, so an isolate recycle or a different isolate can lose an in-memory session; durable production tracing and cross-request session state belong in a Durable Object or external store. The LiveKit Agent process remains a separate managed worker/container.

`LIVEKIT_AGENT_ID` is the registered Agent Name used in the token's room configuration. Without it, live sessions are rejected instead of connecting to a room with no agent.

## Companion / Vidu S2 Live

The KV Worker also exposes `/api/companion/session`, `/api/companion/chat`,
`/api/companion/action`, `/api/companion/end`, and the WebSocket
`/api/companion/events?sessionId=...`. It reuses the `TRACE_KV` binding for
cross-isolate Companion snapshots when available. Configure these Worker
variables/secrets (never in the frontend):

```text
VIDU_API_BASE_URL=https://api.vidu.com
VIDU_LIVE_PATH=/live/s_avatar/realtime
VIDU_MODEL=vidu-s2
VIDU_API_KEY=<secret>
VIDU_AVATAR_ID=<provider-avatar-id>
VIDU_AVATAR_PERSONA=<server-side-persona>
```

Without both Vidu secrets, a `live` request falls back to an explicitly marked
Sandbox response. Set `strictLive:true` to return an error instead. A live
response is emitted only after the configured Vidu real-time endpoint returns a
live ID and AliRTC credentials. The Worker proxies the Vidu App WebSocket at
`/api/companion/control` so the browser never receives the Vidu API key. The
browser still needs the AliRTC Web SDK loaded as `window.AliRtcEngine` to join
the returned channel, publish the microphone and subscribe to the avatar media.
Sandbox chat streams NDJSON and records transcript/TTS events in KV.

The production KV Worker is deployed at `https://fengliangze-ai-voice-runtime-kv.760871196.workers.dev`. The static portfolio points its Companion transport at that endpoint. Vidu remains Sandbox until the Worker Secret Store contains a valid API key and avatar ID.
