export type ChallengeSeverity = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface ChallengeFinding {
  findingId: string;
  targetClaim: string;
  severity: ChallengeSeverity;
  objection: string;
  falsificationTest: string;
  disposition: 'open';
}

export interface AgentChallengeResult {
  valid: boolean;
  complete: boolean;
  summary: string;
  findings: readonly ChallengeFinding[];
  blockingFindings: number;
  error?: string;
}

const MAX_RESPONSE_LENGTH = 20_000;
const MAX_FINDINGS = 20;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const SEVERITIES = new Set<ChallengeSeverity>(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']);

function invalid(error: string): AgentChallengeResult {
  return { valid: false, complete: false, summary: '', findings: [], blockingFindings: 0, error };
}

/**
 * Validates a separately generated Red-Team Critic result.
 * Findings remain open; this parser never lets the challenged specialist dismiss them.
 */
export function parseAgentChallenge(response: unknown, expectedClaimId: string): AgentChallengeResult {
  if (typeof response !== 'string' || !response.trim() || response.length > MAX_RESPONSE_LENGTH) {
    return invalid('Challenge response is missing or exceeds the permitted size.');
  }
  if (typeof expectedClaimId !== 'string' || !ID.test(expectedClaimId)) {
    return invalid('Expected claim identifier is invalid.');
  }

  let source = response.trim();
  const fenced = source.match(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i);
  if (fenced) source = fenced[1].trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    return invalid('Challenge response is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return invalid('Challenge response must be a JSON object.');
  }

  const root = parsed as Record<string, unknown>;
  if (Object.keys(root).sort().join(',') !== 'findings,status,summary'
    || root.status !== 'complete'
    || typeof root.summary !== 'string' || !root.summary.trim() || root.summary.length > 2_000
    || !Array.isArray(root.findings) || root.findings.length > MAX_FINDINGS) {
    return invalid('Challenge response is incomplete or contains unsupported fields.');
  }

  const findings: ChallengeFinding[] = [];
  const ids = new Set<string>();
  for (const raw of root.findings) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return invalid('A challenge finding is not an object.');
    }
    const item = raw as Record<string, unknown>;
    if (Object.keys(item).sort().join(',') !== 'disposition,falsificationTest,findingId,objection,severity,targetClaim'
      || typeof item.findingId !== 'string' || !ID.test(item.findingId)
      || ids.has(item.findingId)
      || item.targetClaim !== expectedClaimId
      || typeof item.severity !== 'string' || !SEVERITIES.has(item.severity as ChallengeSeverity)
      || typeof item.objection !== 'string' || !item.objection.trim() || item.objection.length > 2_000
      || typeof item.falsificationTest !== 'string' || !item.falsificationTest.trim() || item.falsificationTest.length > 2_000
      || item.disposition !== 'open') {
      return invalid('A challenge finding is malformed, unlinked, duplicated, or already disposed.');
    }
    ids.add(item.findingId);
    findings.push(Object.freeze({
      findingId: item.findingId,
      targetClaim: item.targetClaim as string,
      severity: item.severity as ChallengeSeverity,
      objection: item.objection.trim(),
      falsificationTest: item.falsificationTest.trim(),
      disposition: 'open',
    }));
  }

  return Object.freeze({
    valid: true,
    complete: true,
    summary: root.summary.trim(),
    findings: Object.freeze(findings),
    blockingFindings: findings.filter((finding) =>
      finding.severity === 'HIGH' || finding.severity === 'CRITICAL').length,
  });
}
