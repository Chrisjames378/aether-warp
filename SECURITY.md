# Security policy

## Reporting

Please report suspected vulnerabilities privately to the repository maintainer. Do not publish exploit details or secrets in public issues.

## Security baseline

- Keep all provider keys, database credentials, webhook secrets, and billing credentials on the server.
- Never commit real environment files or credentials.
- Authenticate and authorize state-changing API routes and WebSocket connections.
- Validate request bodies, query parameters, identifiers, and numeric ranges at the server boundary.
- Apply per-IP and per-account rate limits to expensive AI, science-search, and webhook routes.
- Restrict outbound HTTP destinations to approved integrations; validate DNS/IP resolution and block private, loopback, link-local, and metadata-service destinations to mitigate SSRF.
- Use request timeouts, response-size limits, and safe parsing for all external data.
- Avoid logging prompts, tokens, secrets, or sensitive user data.
- Use HTTPS in production and configure secure headers, origin checks, and an explicit CORS allowlist.
- Persist state transactionally with access controls, backups, and tested recovery.
- Review dependency and GitHub Actions security alerts regularly.

This document is a baseline, not a claim that every control is already implemented. Production readiness requires verification against the actual deployed configuration.
