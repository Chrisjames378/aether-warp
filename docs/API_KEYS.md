# AETHER-WARP OpenAI API key configuration

AETHER-WARP is configured to use OpenAI as its only AI provider. All AI requests and model failover use the single server-side `OPENAI_API_KEY` secret. Separate Gemini, Claude, Groq, DeepSeek, Mistral, OpenRouter, or Ollama credentials are not required.

## Create your OpenAI API key

1. Open the [OpenAI API keys page](https://platform.openai.com/api-keys).
2. Sign in to your OpenAI Platform account.
3. Create a new secret key for AETHER-WARP staging.
4. Copy it once and keep it private.

ChatGPT subscriptions and API Platform billing are separate. API usage may incur separate charges. Set an API usage budget/limit in the OpenAI Platform before enabling live requests.

## Configure Fly.io staging

After Fly.io account access is authorised and the staging app is available, run this command in your own terminal. Paste the key only into the terminal or secure secret workflow, never into chat or GitHub:

```sh
fly secrets set OPENAI_API_KEY='your-openai-api-key' --app aether-warp-staging-chrisjames378
```

Inspect configured secret names without revealing values:

```sh
fly secrets list --app aether-warp-staging-chrisjames378
```

To rotate or remove the key:

```sh
fly secrets set OPENAI_API_KEY='new-key' --app aether-warp-staging-chrisjames378
fly secrets unset OPENAI_API_KEY --app aether-warp-staging-chrisjames378
```

## Local development

Copy `.env.example` to `.env`, add `OPENAI_API_KEY`, and keep `.env` untracked. Restart the server after changing environment variables.

## Security requirements

- Keep the key server-side. Never use a `VITE_*` prefix, browser storage, frontend configuration, logs, or source control.
- Use a dedicated staging key, separate from production.
- Apply an OpenAI Platform usage budget and monitor usage.
- Rotate the key immediately if it is exposed.
- A configured key indicates presence only; it does not prove billing, model access, quota, or successful live API connectivity.

## Deployment readiness

This repository change does not create Fly.io resources, set secrets, or deploy the application. Public deployment remains gated on API and WebSocket authentication/authorization, durable storage and backup review, and Fly.io account authorisation.
