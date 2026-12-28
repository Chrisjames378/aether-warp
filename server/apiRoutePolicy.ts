export type ApiRouteAccess =
  | 'public'
  | 'authenticated-read'
  | 'operator'
  | 'admin'
  | 'service-token'
  | 'provider-webhook';

/**
 * Reviewed route inventory. This is a classification baseline, not runtime
 * authorization: server.ts must not treat these labels as proof of identity.
 * The security middleware rollout must enforce this matrix before release.
 */
export const API_ROUTE_POLICY = {
  'GET /health': 'public',
  'POST /api/auth/login': 'public',
  'POST /api/auth/refresh': 'public',
  'POST /api/auth/logout': 'public',
  'GET /api/auth/session': 'public',
  'GET /api/agent-cycles': 'authenticated-read',
  'GET /api/system/readiness': 'authenticated-read',
  'POST /api/system/probe': 'operator',
  'GET /api/agents/tools/audit': 'service-token',
  'GET /api/mission/status': 'authenticated-read',
  'POST /api/mission/config': 'operator',
  'POST /api/mission/cycle-schedule': 'operator',
  'POST /api/mission/optimize': 'operator',
  'POST /api/science/refresh': 'operator',
  'GET /api/science/papers': 'authenticated-read',
  'POST /api/science/pin-paper': 'operator',
  'GET /api/science/exoplanets/search': 'authenticated-read',
  'POST /api/mission/add-star': 'operator',
  'POST /api/mission/add-custom-star': 'operator',
  'POST /api/dossier/update': 'operator',
  'POST /api/dossier/audit': 'operator',
  'POST /api/mission/reset': 'admin',
  'GET /api/mission/export': 'authenticated-read',
  'POST /api/mission/import': 'admin',
  'POST /api/config': 'admin',
  'GET /api/model-evaluations': 'service-token',
  'POST /api/model-evaluations': 'service-token',
  'GET /api/model-call-telemetry': 'service-token',
  'GET /api/hybrid-models': 'authenticated-read',
  'POST /api/hybrid-models/auto-route': 'operator',
  'POST /api/hybrid-models/consensus': 'operator',
  'POST /api/mission/trigger-cycle': 'operator',
  'GET /api/fleet/deploy': 'authenticated-read',
  'GET /api/agents/roster': 'authenticated-read',
  'POST /api/agents/dispatch': 'operator',
  'POST /api/agents/council': 'operator',
  'POST /api/fleet/reset-circuits': 'admin',
  'POST /api/fleet/ensemble': 'operator',
  'POST /api/sync/notion': 'operator',
  'POST /api/webhook/test/:milestone': 'admin',
  'GET /api/integrations/status': 'authenticated-read',
  'POST /api/outreach/dispatch': 'admin',
  'POST /api/hybrid-models/stream': 'operator',
  'GET /api/space-weather': 'authenticated-read',
  'POST /api/space-weather/refresh': 'operator',
  'POST /api/flight/control': 'operator',
  'POST /api/flight/fault': 'operator',
  'POST /api/alerts/ack': 'operator',
  'POST /api/alerts/clear': 'operator',
  'POST /api/webhook/outbound': 'admin',
  'POST /api/mission/route-plan': 'operator',
  'WS /ws/telemetry': 'authenticated-read',
} as const satisfies Record<string, ApiRouteAccess>;

export type ApiRouteKey = keyof typeof API_ROUTE_POLICY;
