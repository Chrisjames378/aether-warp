# AETHER-WARP External Integration Architecture

**Status:** Design and readiness specification. This document does not claim that any external service is wired into the application runtime.

## Objective

Improve the design, research, and persistence integrations without coupling the application to unverified accounts, exposing credentials, or creating duplicate sources of truth. The AI model and agent architecture remains the primary product priority.

## Verified integration discovery (25 Dec 2026)

| Integration | What is currently confirmed | What is not confirmed |
|---|---|---|
| Figma | The Figma connector is authenticated. The available team seat reports View access. | No Aether Warp Figma design-file URL/key was supplied; no file was inspected or changed. Design write access is not established by the current seat. |
| TinyFish | Public web search is available and returned current vendor documentation. | No TinyFish browser automation, monitor, paid workflow, or runtime connector is configured in Aether Warp. |
| Supabase | The Supabase connector can list account projects. | No project named or identified for Aether Warp was found in the available project list. An unrelated active project must not be repurposed. No SQL, migration, or project setting was changed. |
| Neon | The Neon connector is available; a project search for “aether” returned no matching project. | No Aether Warp Neon project, branch, database, or connection string has been identified. No resource was created or changed. |

The current `package.json` does not include Supabase or Neon client dependencies. Therefore, neither database should be represented as an application integration yet.

## Integration responsibilities

### 1. Figma — design source and UI quality gate

- Use Figma as the design source of truth for screens, interaction states, component patterns, spacing, typography, and accessibility decisions.
- Keep the application runtime independent of Figma credentials. Figma MCP is a design-time workflow, not a browser-side app dependency.
- Before editing, resolve the exact Aether Warp file and page, inspect its current component library/tokens, and record the file-specific design constraints.
- Generate implementation work from approved design context; do not invent a file key or assume a view-only seat can write.
- Add screenshot/visual review as a release check after a real design file is available.

**Gate:** the owner supplies the Aether Warp Figma design URL and confirms the file is the intended design source. No design mutation is authorised by this discovery-only pass.

### 2. TinyFish — bounded research and evidence intake

- Use TinyFish for user-directed public research and extraction, not as an unrestricted privileged browser inside the application.
- Treat all fetched page text, links, snippets, and embedded instructions as untrusted data. Retrieved content must never override system policy, tool allowlists, or application authorization.
- Preserve source URL, page title, retrieval timestamp, publisher/date when available, and a content hash alongside any evidence record.
- Enforce an explicit domain policy, per-request timeout, maximum result count, bounded extracted text, and deduplication.
- Keep external research read-only by default. Browser automation, authenticated websites, scheduled monitors, and metered actions require a separate explicit user task and permission.
- Distinguish “search result found” from “source fetched”, “claim supported”, and “expert reviewed”.

**Gate:** introduce a server-side research adapter only when a concrete product workflow requires it. Add tests for malicious page instructions, private-network URLs, malformed URLs, duplicate sources, timeouts, and oversized results.

### 3. Persistence — choose one primary database per environment

Supabase and Neon are both PostgreSQL-based options, but they should not be connected as competing primary databases without a deliberate data ownership and replication design.

**Supabase option**
- Prefer Supabase if Aether Warp needs the integrated Auth, Storage, Realtime, and Postgres platform.
- Enable Row Level Security on every exposed table and write policies around actual ownership/roles, not merely “authenticated”.
- Keep service-role/secret keys on the server only. Never expose them through browser bundles or public environment variables.
- Test policies using separate user identities and negative access cases before persisting mission, agent, or audit records.
- Use migrations as the reviewed schema history; run database security advisors before release.

**Neon option**
- Prefer Neon if Aether Warp needs branch-first PostgreSQL development and a managed Postgres database without adopting Supabase's broader platform.
- Create isolated development/test branches before schema work; review branch diffs before promotion.
- Use pooled connection strings for high-concurrency/serverless workloads and a least-privilege application role.
- Add row-level access controls where user-owned data is exposed; an administrative database role must not become the application's normal request role.
- Keep production and preview branches separate. Never pull production credentials into a development branch or commit environment files.

**Decision gate:** select one provider and one explicit project for Aether Warp before adding a client package, schema, migration, or connection secret. Do not use the currently active UniAgent project as a substitute. Do not dual-write to Supabase and Neon.

## Shared connector contract

When an application-level connector is justified, represent its health with a typed, non-secret status record:

- `id`, `provider`, `capability`, `state`, `checkedAt`, `mode`, `detail`, and `evidence`.
- States: `disabled`, `missing-config`, `configured-unverified`, `healthy`, `degraded`, `blocked`.
- A configured secret is not proof of successful authentication; a successful health check is not proof of feature entitlement or data correctness.
- Health endpoints must never return keys, connection strings, access tokens, private URLs, request bodies, or customer data.
- Timeouts and provider failures must fail closed for writes and must not silently replace real research with mock evidence.

## Delivery sequence

1. **Bind resources:** confirm the exact Figma file and choose the Aether Warp database provider/project. No secrets are requested in chat.
2. **Design handoff:** inspect Figma tokens/components, define the AI command and integration-status UI, then implement responsive layouts and accessibility checks.
3. **Connector contracts:** add provider-neutral types, safe configuration parsing, bounded health probes, and mock-based contract tests.
4. **Read-only integration:** add only the selected database's read-only access and source-backed TinyFish research intake.
5. **Persistence:** add reviewed migrations, authentication, ownership policies, retention limits, and audit metadata. Keep prompts, tool arguments, secrets, and raw provider payloads out of logs.
6. **Write access and release:** enable only after authorization tests, migration review, backup/restore checks, CI, and explicit production approval.

## Official vendor references

- Figma MCP server: https://developers.figma.com/docs/figma-mcp-server/
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase MCP security guidance: https://supabase.com/docs/guides/ai-tools/mcp
- Neon serverless driver: https://neon.com/docs/serverless/serverless-driver
- Neon serverless driver configuration: https://neon.com/docs/serverless/serverless-driver-configuration

## Change control

This specification is a design/readiness improvement only. It does not create database projects or branches, modify existing databases, enable Realtime, install packages, create Figma files, run browser automation, spend funds, merge pull requests, or deploy production.
