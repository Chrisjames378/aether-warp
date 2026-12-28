export type SafetyRiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';

export interface SafetyVerdict {
  approved: boolean;
  riskLevel: SafetyRiskLevel;
  note: string;
  valid: boolean;
}

/**
 * Parse the Fleet Safety Officer response fail-closed.
 * A missing, malformed, or incomplete verdict is a HOLD, never an approval.
 * This is an automated model gate, not authenticated human safety sign-off.
 */
export function parseSafetyVerdict(response: unknown): SafetyVerdict {
  if (typeof response !== 'string' || response.trim().length === 0 || response.length > 20_000) {
    return {
      approved: false,
      riskLevel: 'UNKNOWN',
      note: 'Safety verdict missing or exceeds the permitted response size; manual review required.',
      valid: false,
    };
  }

  let source = response.trim();
  const fenced = source.match(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i);
  if (fenced) source = fenced[1].trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    return {
      approved: false,
      riskLevel: 'UNKNOWN',
      note: 'Safety verdict was not valid JSON; cycle held for review.',
      valid: false,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      approved: false,
      riskLevel: 'UNKNOWN',
      note: 'Safety verdict must be a JSON object; cycle held for review.',
      valid: false,
    };
  }

  const candidate = parsed as Record<string, unknown>;
  const risk = typeof candidate.risk_level === 'string'
    ? candidate.risk_level.trim().toUpperCase()
    : '';
  const allowedRisk: SafetyRiskLevel[] = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];
  const riskLevel: SafetyRiskLevel = allowedRisk.includes(risk as SafetyRiskLevel)
    ? risk as SafetyRiskLevel
    : 'UNKNOWN';
  const note = typeof candidate.note === 'string' ? candidate.note.trim().slice(0, 1_000) : '';

  if (typeof candidate.approved !== 'boolean' || riskLevel === 'UNKNOWN' || !note) {
    return {
      approved: false,
      riskLevel: 'UNKNOWN',
      note: 'Safety verdict is incomplete (approved, risk_level and note are required); cycle held for review.',
      valid: false,
    };
  }

  return {
    approved: candidate.approved && riskLevel !== 'HIGH' && riskLevel !== 'CRITICAL',
    riskLevel,
    note,
    valid: true,
  };
}
