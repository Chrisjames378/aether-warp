# AETHER-WARP API key configuration

AETHER-WARP already supports server-side credentials for multiple AI providers. The hybrid router reads these environment variables at runtime and determines provider availability without returning credential values to the browser.

## Supported AI providers

| Provider | Environment variable | Used for |
|---|---|---|
| OpenAI | `OPENAI_API_KEY` | OpenAI model routes |
| OpenRouter | `OPENROUTER_API_KEY` | OpenRouter gateway |
| Groq | `GROQ_API_KEY` | Groq fast and reasoning routes |
| Anthropic | `ANTHROPIC_API_KEY` | Claude routes |
| DeepSeek | `DEEPSEEK_API_KEY` | DeepSeek chat and reasoning |
| Mistral | `MISTRAL_API_KEY` | Mistral Large |
| Google Gemini | `GEMINI_API_KEY` | Gemini routes |
| Ollama | `OLLAMA_URL` | Local/self-hosted Ollama endpoint (no API key required by this integration) |

Configure only the providers you want to use. The application can fall back between configured providers; having a key does not guarantee provider billing, quota, model access, or live availability.

## Fly.io staging secrets

From the repository root, after signing in to the intended Fly organization and selecting the staging app:

```sh
fly secrets set OPENAI_API_KEY='your-key'
```

For additional providers, set their secrets explicitly:

```sh
fly secrets set GEMINI_API_KEY='your-key' GROQ_API_KEY='your-key'
fly secrets set ANTHROPIC_API_KEY='your-key' OPENROUTER_API_KEY='your-key'
fly secrets set DEEPSEEK_API_KEY='your-key' MISTRAL_API_KEY='your-key'
```

These commands update Fly's encrypted runtime secret store and restart Machines as needed. Use the actual secret values in your local terminal only; do not paste them into chat, source files, GitHub issues, pull requests, or browser-visible frontend settings. Do not use a `VITE_*` prefix for provider secrets.

To inspect configured secret names without displaying their values:

```sh
fly secrets list
```

To remove a provider credential:

```sh
fly secrets unset OPENAI_API_KEY
```

## Local development

Copy `.env.example` to `.env`, add keys locally, and keep `.env` untracked. Never commit a populated `.env` file. Restart the server after changing environment variables.

## Security notes

- Credentials are server-only environment variables. Do not add endpoints that return key values, prefixes, or hashes to the client.
- Do not store provider keys in mission JSON state, browser local storage, frontend build variables, or logs.
- Use separate provider credentials for staging and production, with minimum required provider permissions and spend limits.
- Rotate a key immediately if it is accidentally exposed.
- An unset key means that provider is unavailable; the router should continue to use eligible configured fallbacks.
- A configured key is not a live integration test. Verify provider access with a deliberate low-cost request and review provider usage/billing independently.
- Fly secrets are not included in the image or repository. This change does not create Fly resources or deploy the app.

## Current readiness

The AI router already recognises the provider variables above. The Fly staging deployment remains gated on API and WebSocket authentication/authorization, persistence and backup review, and the separate Fly account authorization step. Do not use live customer or billing credentials in staging.
