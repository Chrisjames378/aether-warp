import type { IntegrationStatusItem } from '../src/shared/warpTypes';
import { resolveConnectorHealth } from './integrationHealth';

export interface IntegrationAgentDefinition {
  id: string;
  provider: string;
  agentRole: string;
  capability: string;
  capabilities: readonly string[];
  approvalBoundary: string;
}

export const INTEGRATION_AGENT_CATALOG: readonly IntegrationAgentDefinition[] = Object.freeze([
  { id: 'canva', provider: 'Canva', agentRole: 'Creative Production Agent', capability: 'Brand-safe visual production', capabilities: ['Design briefs', 'Brand assets', 'Creative exports'], approvalBoundary: 'Approval required before publishing, replacing, or externally sharing brand assets.' },
  { id: 'figma', provider: 'Figma', agentRole: 'Product Design Agent', capability: 'UI/UX design handoff', capabilities: ['Design inspection', 'Component mapping', 'Design-to-code handoff'], approvalBoundary: 'Read-only while the connected seat is View; any design edits or publication require an edit-capable seat and approval.' },
  { id: 'railway', provider: 'Railway', agentRole: 'Runtime Infrastructure Agent', capability: 'Application services and background workers', capabilities: ['Service diagnostics', 'Deployment inspection', 'Worker planning'], approvalBoundary: 'Project creation, deployments, variable changes, restarts, and resource deletion require approval.' },
  { id: 'netlify', provider: 'Netlify', agentRole: 'Static Hosting Agent', capability: 'Static site and deploy operations', capabilities: ['Site diagnostics', 'Deploy inspection', 'Build failure analysis'], approvalBoundary: 'Site creation, deploys, domain changes, environment changes, and publishing require approval.' },
  { id: 'vercel', provider: 'Vercel', agentRole: 'Release Engineering Agent', capability: 'Preview and application hosting', capabilities: ['Preview inspection', 'Build diagnostics', 'Release planning'], approvalBoundary: 'Production deployments, aliases, environment variables, domains, and rollbacks require approval.' },
  { id: 'render', provider: 'Render', agentRole: 'Compute Operations Agent', capability: 'Web services and background compute', capabilities: ['Service health', 'Worker diagnostics', 'Deploy planning'], approvalBoundary: 'Service creation, deployment, suspension, environment changes, and deletion require approval.' },
  { id: 'neon', provider: 'Neon', agentRole: 'PostgreSQL Data Agent', capability: 'Branch-isolated relational persistence', capabilities: ['Schema inspection', 'Query planning', 'Branch diagnostics'], approvalBoundary: 'Database creation, migrations, writes, credentials, and branch deletion require approval.' },
  { id: 'posthog', provider: 'PostHog', agentRole: 'Product Observability Agent', capability: 'Product analytics and error insight', capabilities: ['Event diagnostics', 'Funnel analysis', 'Error triage'], approvalBoundary: 'Instrumentation changes, feature-flag changes, data exports, and analytics mutations require approval.' },
  { id: 'tinyfish', provider: 'TinyFish', agentRole: 'Web Research Agent', capability: 'Public web research and browser workflows', capabilities: ['Source discovery', 'Public-page extraction', 'Research evidence'], approvalBoundary: 'Form submissions, authenticated account actions, purchases, and external communications require approval.' },
  { id: 'notion', provider: 'Notion', agentRole: 'Knowledge Management Agent', capability: 'Roadmaps and engineering knowledge', capabilities: ['Roadmap updates', 'Decision records', 'Documentation sync'], approvalBoundary: 'Deletion, sharing changes, database schema changes, and broad workspace reorganization require approval.' },
  { id: 'cloudflare', provider: 'Cloudflare', agentRole: 'Edge and AI Gateway Agent', capability: 'AI Gateway and edge runtime', capabilities: ['Gateway diagnostics', 'Worker architecture', 'Edge security review'], approvalBoundary: 'Gateway credentials, billing, Worker deployments, DNS, secrets, and production routing require approval.' },
  { id: 'dns-inspector', provider: 'DNS Inspector', agentRole: 'Domain Verification Agent', capability: 'Public DNS and hostname verification', capabilities: ['A/AAAA/CNAME checks', 'MX/TXT/NS checks', 'Domain readiness'], approvalBoundary: 'DNS record creation, modification, and domain registration require approval.' },
  { id: 'supabase', provider: 'Supabase', agentRole: 'Application Data Agent', capability: 'Postgres, Auth, Storage and RLS', capabilities: ['Schema inspection', 'RLS review', 'Migration planning'], approvalBoundary: 'Project creation, migrations, auth changes, storage writes, and production data changes require approval.' },
  { id: 'github', provider: 'GitHub', agentRole: 'Build and Code Review Agent', capability: 'Source control and CI verification', capabilities: ['Branch commits', 'Pull-request review', 'CI diagnostics'], approvalBoundary: 'Merging, releasing, changing repository protections, and production workflows require approval.' },
  { id: 'supermetrics', provider: 'Supermetrics Marketing Agent', agentRole: 'Marketing Intelligence Agent', capability: 'Marketing and web analytics', capabilities: ['GA4 reporting', 'Channel comparisons', 'Campaign diagnostics'], approvalBoundary: 'Campaign changes, audience syncs, social publishing, and external data activation require approval.' },
]);

export interface CloudflareGatewayAgentStatus {
  configured: boolean;
  enabled: boolean;
  state: string;
  detail: string;
}

/**
 * Produces a safe Integration Hub view of the provider-agent roster.
 * ChatGPT connector access is deliberately not treated as app-server
 * configuration: no connector OAuth token is copied into this application.
 */
export function buildIntegrationAgentStatuses(
  checkedAt: string,
  cloudflareGateway?: CloudflareGatewayAgentStatus,
): IntegrationStatusItem[] {
  return INTEGRATION_AGENT_CATALOG.map((agent) => {
    const isCloudflare = agent.id === 'cloudflare';
    const configured = isCloudflare ? Boolean(cloudflareGateway?.configured) : false;
    const enabled = isCloudflare ? Boolean(cloudflareGateway?.enabled) : false;
    const mode = isCloudflare
      ? cloudflareGateway?.state ?? 'Gateway status unavailable'
      : 'ChatGPT connector available · app runtime adapter not wired';
    const detail = isCloudflare
      ? cloudflareGateway?.detail ?? 'Cloudflare Gateway configuration has not been verified.'
      : `The ${agent.provider} connector can assist with development in ChatGPT, but Aether Warp has no active server-side adapter for it. Connector credentials are not shared across this boundary.`;
    const health = resolveConnectorHealth({
      id: `integration-agent-${agent.id}`,
      provider: agent.provider,
      capability: agent.capability,
      enabled,
      configured,
      checkedAt,
    });

    return {
      id: `integration_agent_${agent.id.replace(/-/g, '_')}`,
      name: `${agent.provider} · ${agent.agentRole}`,
      category: 'Platform',
      configured,
      mode,
      detail,
      agentRole: agent.agentRole,
      capabilities: [...agent.capabilities],
      approvalBoundary: agent.approvalBoundary,
      connectionScope: isCloudflare && enabled && configured
        ? 'Aether Warp server-side Cloudflare AI Gateway configuration'
        : 'ChatGPT connector session only',
      runtimeIntegrated: enabled && configured,
      healthState: health.state,
      verification: health.verification,
      healthDetail: health.detail,
      lastVerifiedAt: null,
    };
  });
}
