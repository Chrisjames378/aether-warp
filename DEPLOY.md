# AETHER-WARP Deployment & Verification Guide

## Project contact
- **Developer / project contact:** aether.warp.space.dev@gmail.com
- Configure `AETHER_WARP_CONTACT_EMAIL` as a public, non-secret environment value where the hosting platform needs it. Do not use it as an authentication credential.

## Quickstart
```bash
npm install
npm run lint
npm test
npm run dev
```
Or one-command verify + boot:
```bash
chmod +x deploy.sh
./deploy.sh --serve
```

## Docker
```bash
docker compose up --build -d
```

## Secrets Reference (Settings -> Secrets / .env)
- **Project contact:** `AETHER_WARP_CONTACT_EMAIL` (public value; not a secret)
- **Primary Cloud AI:** `OPENAI_API_KEY`
- **Multi-Provider 24/7 Failover:** `XAI_API_KEY`, `COHERE_API_KEY`, `TOGETHER_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `MISTRAL_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_URL`
- **External Webhooks / Persistence:** `TERMUX_WEBHOOK_URL`, `TERMUX_WEBHOOK_SECRET`, `NOTION_TOKEN`, `NOTION_DATABASE_ID`, `PAYPAL_WEBHOOK_SECRET`

## Endpoints
- `GET /health` — Server liveness + registered model (`26`) and agent (`13`) counts
- `GET /api/fleet/deploy` — Full fleet readiness, 13-agent tool/memory depths, circuit breaker states, and config warnings
- `POST /api/fleet/ensemble` — Dual-model specialist + verifier consensus gate
- `POST /api/mission/cycle-schedule` — Pause/resume individual future scheduled cycles without disabling 24/7 autopilot
- `POST /api/mission/optimize` — Deterministic solver tuning warp velocity & HfC/BNNT shielding for 100% Simulation Integrity
