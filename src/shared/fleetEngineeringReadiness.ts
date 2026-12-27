import { AEGIS_YARD_FLEET } from './aegisYardFleet';
import type { EngineeringVesselRecord } from './engineeringWorkspace';

export type FleetEvidenceDomain =
  | 'identity' | 'geometry' | 'mass' | 'crew'
  | 'propulsion' | 'electrical-power' | 'thermal-control' | 'communications'
  | 'structures-loads' | 'cad-revision' | 'life-support' | 'radiation-protection'
  | 'mission-profile' | 'verification';

export interface FleetDomainAssessment {
  domain: FleetEvidenceDomain;
  status: 'declared-hypothesis' | 'not-provided';
  evidenceClass: EngineeringVesselRecord['evidenceClass'] | null;
  requiredEvidence: string[];
  sourceReference: string | null;
}

export interface FleetVesselReadinessAssessment {
  vesselId: string;
  designation: string;
  name: string;
  sourceModule: EngineeringVesselRecord['sourceModule'];
  overallStatus: 'conceptual-record-only' | 'invalid-record';
  populatedDomains: number;
  missingDomains: number;
  domains: FleetDomainAssessment[];
  warnings: string[];
}

const REQUIRED_DOMAINS: Array<{
  domain: FleetEvidenceDomain;
  evidence: string[];
}> = [
  { domain: 'identity', evidence: ['Controlled configuration identifier', 'Owner and revision history'] },
  { domain: 'geometry', evidence: ['Configuration-controlled CAD assembly', 'Coordinate frame and explicit units', 'Dimensioned drawing or model validation'] },
  { domain: 'mass', evidence: ['Mass properties from the exact CAD revision', 'Component-level mass ledger', 'Uncertainty and growth allowance'] },
  { domain: 'crew', evidence: ['Crew capacity basis', 'Occupancy and emergency egress analysis'] },
  { domain: 'propulsion', evidence: ['Engine cycle and operating envelope', 'Thrust, specific impulse and propellant definition', 'Feed system and transient analysis'] },
  { domain: 'electrical-power', evidence: ['Generation and storage architecture', 'Peak, average and fault loads', 'Eclipse and degraded-mode analysis'] },
  { domain: 'thermal-control', evidence: ['Heat loads and rejection paths', 'Radiator configuration and environment', 'Thermal transient and fault analysis'] },
  { domain: 'communications', evidence: ['Link budgets and antenna configuration', 'Pointing, availability and latency requirements'] },
  { domain: 'structures-loads', evidence: ['Limit and ultimate load cases', 'Material allowables and joint analysis', 'Structural margins and independent review'] },
  { domain: 'cad-revision', evidence: ['Imported CAD file and SHA-256 digest', 'CAD application/version and export metadata', 'Revision parent and change record'] },
  { domain: 'life-support', evidence: ['Atmosphere and water closure budgets', 'Consumables, reliability and fault response', 'Crew health monitoring and emergency provisions'] },
  { domain: 'radiation-protection', evidence: ['Mission environment and exposure model', 'Shielding material/geometry basis', 'Dose limits and uncertainty analysis'] },
  { domain: 'mission-profile', evidence: ['Target, epoch and trajectory constraints', 'Delta-v and duration requirements', 'Abort, contingency and disposal strategy'] },
  { domain: 'verification', evidence: ['Requirements-to-test traceability', 'Test procedures and acceptance criteria', 'Independent review records and unresolved findings'] },
];

/**
 * A gate map of what is and is not in the unified vessel record. It deliberately
 * does not infer missing subsystem values or convert a conceptual label into
 * an engineering readiness score.
 */
export function assessFleetVesselReadiness(
  vessel: EngineeringVesselRecord,
): FleetVesselReadinessAssessment {
  const warnings: string[] = [];
  const identityValid = typeof vessel.id === 'string' && vessel.id.length > 0
    && typeof vessel.designation === 'string' && vessel.designation.length > 0
    && typeof vessel.name === 'string' && vessel.name.length > 0;
  const geometryValid = [vessel.dimensionsM?.length, vessel.dimensionsM?.beam, vessel.dimensionsM?.height]
    .every((value) => typeof value === 'number' && Number.isFinite(value) && value > 0);
  const massValid = vessel.massKg !== null && Number.isFinite(vessel.massKg) && vessel.massKg >= 0
    && vessel.massBreakdownKg !== null
    && Math.abs(vessel.massBreakdownKg.dry + vessel.massBreakdownKg.propellant + vessel.massBreakdownKg.payload - vessel.massKg)
      <= Math.max(0.001, vessel.massKg * 1e-9);
  const crewValid = vessel.crewCount !== null && Number.isSafeInteger(vessel.crewCount) && vessel.crewCount >= 0;

  const declared: Partial<Record<FleetEvidenceDomain, boolean>> = {
    identity: identityValid,
    geometry: geometryValid,
    mass: massValid,
    crew: crewValid,
  };
  const domains = REQUIRED_DOMAINS.map(({ domain, evidence }): FleetDomainAssessment => {
    const present = declared[domain] === true;
    return {
      domain,
      status: present ? 'declared-hypothesis' : 'not-provided',
      evidenceClass: present ? vessel.evidenceClass : null,
      requiredEvidence: evidence,
      sourceReference: present ? vessel.sourceTraceability : null,
    };
  });
  const populatedDomains = domains.filter((domain) => domain.status === 'declared-hypothesis').length;
  const missingDomains = domains.length - populatedDomains;
  if (vessel.evidenceClass !== 'measured' && vessel.evidenceClass !== 'derived'
      && vessel.evidenceClass !== 'simulated' && vessel.evidenceClass !== 'hypothesis') {
    warnings.push('Evidence class is invalid.');
  }
  if (vessel.evidenceClass === 'hypothesis') {
    warnings.push('All populated vessel fields remain hypotheses pending independent evidence and review.');
  }
  if (missingDomains > 0) warnings.push(`${missingDomains} of ${domains.length} engineering evidence domains are not provided.`);
  return {
    vesselId: vessel.id,
    designation: vessel.designation,
    name: vessel.name,
    sourceModule: vessel.sourceModule,
    overallStatus: identityValid && geometryValid && massValid && crewValid
      ? 'conceptual-record-only' : 'invalid-record',
    populatedDomains,
    missingDomains,
    domains,
    warnings,
  };
}

export function buildUnifiedFleetReadinessRegister(
  vessels: readonly EngineeringVesselRecord[] = AEGIS_YARD_FLEET,
) {
  const assessments = vessels.map(assessFleetVesselReadiness);
  return {
    schemaVersion: 1 as const,
    status: 'EVIDENCE_GAP_REGISTER_NOT_DESIGN_APPROVAL' as const,
    vesselCount: assessments.length,
    totalEvidenceDomains: REQUIRED_DOMAINS.length,
    populatedDomainCount: assessments.reduce((sum, vessel) => sum + vessel.populatedDomains, 0),
    missingDomainCount: assessments.reduce((sum, vessel) => sum + vessel.missingDomains, 0),
    vessels: assessments,
    interpretation: 'This register reports only whether a field is present in the shared vessel record. A declared-hypothesis field is not verified. Missing data are not inferred. No readiness percentage, flight approval or safety conclusion is produced.',
  };
}


/** Compact shared agent view: define domain requirements once, not once per vessel. */
export function buildUnifiedFleetReadinessAgentBrief(
  vessels: readonly EngineeringVesselRecord[] = AEGIS_YARD_FLEET,
) {
  const assessments = vessels.map(assessFleetVesselReadiness);
  return {
    schemaVersion: 1 as const,
    status: 'EVIDENCE_GAP_REGISTER_NOT_DESIGN_APPROVAL' as const,
    vesselCount: assessments.length,
    totalEvidenceDomains: REQUIRED_DOMAINS.length,
    populatedDomainCount: assessments.reduce((sum, vessel) => sum + vessel.populatedDomains, 0),
    missingDomainCount: assessments.reduce((sum, vessel) => sum + vessel.missingDomains, 0),
    domainRequirements: REQUIRED_DOMAINS,
    vessels: assessments.map((vessel) => ({
      vesselId: vessel.vesselId,
      designation: vessel.designation,
      name: vessel.name,
      sourceModule: vessel.sourceModule,
      overallStatus: vessel.overallStatus,
      populatedDomains: vessel.populatedDomains,
      missingDomains: vessel.missingDomains,
      declaredHypothesisDomains: vessel.domains.filter((domain) => domain.status === 'declared-hypothesis').map((domain) => domain.domain),
      notProvidedDomains: vessel.domains.filter((domain) => domain.status === 'not-provided').map((domain) => domain.domain),
      warnings: vessel.warnings,
    })),
    interpretation: 'Field coverage only. Declared hypotheses are not verified. Missing data are not inferred. No readiness percentage, flight approval or safety conclusion is produced.',
  };
}
