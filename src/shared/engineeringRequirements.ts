import { AEGIS_YARD_FLEET } from './aegisYardFleet';

export type RequirementDomain =
  | 'identity' | 'geometry' | 'mass' | 'crew' | 'propulsion'
  | 'electrical-power' | 'thermal-control' | 'communications'
  | 'structures-loads' | 'cad-revision' | 'life-support'
  | 'radiation-protection' | 'mission-profile' | 'verification';

export type RequirementStatus = 'needs-evidence' | 'ready-for-independent-review';
export type VerificationMethod =
  | 'inspection' | 'analysis' | 'test' | 'demonstration'
  | 'document-review' | 'independent-calculation';

export interface RequirementTemplate {
  domain: RequirementDomain;
  title: string;
  statement: string;
  verificationMethod: VerificationMethod;
  acceptanceCriterion: string;
}

export interface FleetRequirementRecord extends RequirementTemplate {
  id: string;
  vesselId: string;
  sourceBasis: 'hypothesis';
  evidenceRefs: readonly string[];
  status: RequirementStatus;
  verified: false;
}

export interface RequirementEvidenceReference {
  id: string;
  uri: string;
  sha256: string;
  evidenceClass: 'measured' | 'derived' | 'simulated' | 'hypothesis';
  revision: string;
}

/** Evidence record with explicit ownership by one vessel and one requirement. */
export interface ScopedRequirementEvidenceRecord extends RequirementEvidenceReference {
  vesselId: string;
  requirementId: string;
}

export interface EngineeringDefectRecord {
  id: string;
  vesselId: string;
  requirementId: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  description: string;
  evidenceRefs: readonly string[];
  status: 'open' | 'contained' | 'awaiting-review';
  createdBy: 'human' | 'agent';
}

export interface IndependentReviewRecord {
  requirementId: string;
  decision: 'accept-for-next-stage' | 'reject' | 'defer';
  reviewerIds: readonly [string, string];
  evidenceRefs: readonly string[];
  rationale: string;
  recordedBy: 'human';
  authenticatedIdentity: false;
}

export const REQUIREMENT_TEMPLATES: readonly RequirementTemplate[] = [
  { domain: 'identity', title: 'Configuration identity', statement: 'The vessel configuration and applicable design baseline shall be uniquely identified.', verificationMethod: 'document-review', acceptanceCriterion: 'A controlled configuration identifier, revision and source record are present and mutually consistent.' },
  { domain: 'geometry', title: 'Geometry definition', statement: 'The released geometry shall define dimensions, units, coordinate frame and controlled assembly revision.', verificationMethod: 'inspection', acceptanceCriterion: 'Native CAD and neutral export are revision-bound; units, datum and coordinate frame are explicit; independent geometry checks pass.' },
  { domain: 'mass', title: 'Mass properties', statement: 'The vessel mass statement shall close across structure, propulsion, power, thermal, avionics, life support, crew and payload.', verificationMethod: 'analysis', acceptanceCriterion: 'Every mass item has source, revision, unit and uncertainty; independent mass closure is within the approved project tolerance.' },
  { domain: 'crew', title: 'Crew accommodation', statement: 'Crew capacity and occupied-volume assumptions shall be supported by a controlled human-factors layout.', verificationMethod: 'inspection', acceptanceCriterion: 'Crew count, volume, access, restraint, egress and operational assumptions are reviewed against an approved human-factors basis.' },
  { domain: 'propulsion', title: 'Propulsion performance', statement: 'Propulsion performance shall be supported by controlled engine, propellant, feed-system and operating-envelope evidence.', verificationMethod: 'test', acceptanceCriterion: 'Supplier or test evidence supports thrust, specific impulse, duty cycle, propellant compatibility and margins over the mission envelope.' },
  { domain: 'electrical-power', title: 'Electrical power closure', statement: 'Generation, storage, distribution and load demand shall close for nominal and fault operating modes.', verificationMethod: 'analysis', acceptanceCriterion: 'Time-phased load cases, energy storage, conversion losses, redundancy and degraded modes meet approved margins.' },
  { domain: 'thermal-control', title: 'Thermal control closure', statement: 'Heat sources, transport paths, rejection surfaces and temperature limits shall be defined for mission phases.', verificationMethod: 'analysis', acceptanceCriterion: 'Coupled thermal cases demonstrate component limits and radiator performance with stated uncertainties and fault cases.' },
  { domain: 'communications', title: 'Communications link', statement: 'Command, telemetry and mission communications shall meet link availability and data-rate requirements.', verificationMethod: 'analysis', acceptanceCriterion: 'End-to-end link budgets include pointing, coding, implementation, atmospheric or environmental losses where applicable, and verified margins.' },
  { domain: 'structures-loads', title: 'Structural load capability', statement: 'Primary and secondary structures shall withstand defined limit, ultimate, fatigue and dynamic load cases.', verificationMethod: 'analysis', acceptanceCriterion: 'Loads, material allowables, factors, joints, buckling, fatigue and test correlation are independently reviewed.' },
  { domain: 'cad-revision', title: 'CAD revision traceability', statement: 'The design evidence shall identify the exact CAD artifact, revision, units, coordinate frame and export provenance.', verificationMethod: 'inspection', acceptanceCriterion: 'Filename, byte count and SHA-256 match the imported artifact; native source, export settings and revision lineage are recorded.' },
  { domain: 'life-support', title: 'Life-support capability', statement: 'Atmosphere, water, waste, food, monitoring and emergency life-support functions shall be bounded by mission duration and crew loads.', verificationMethod: 'test', acceptanceCriterion: 'Mass/energy balances, redundancy, consumables, failure response and integrated test evidence meet the approved crewed-mission requirements.' },
  { domain: 'radiation-protection', title: 'Radiation protection', statement: 'Radiation exposure and shielding shall be assessed across mission trajectories, solar events and material configurations.', verificationMethod: 'analysis', acceptanceCriterion: 'Environment model, transport method, geometry/material inputs, uncertainty and crew dose limits are independently reviewed.' },
  { domain: 'mission-profile', title: 'Mission profile and constraints', statement: 'Mission phases, environments, duration, interfaces, abort modes and operational constraints shall be controlled.', verificationMethod: 'document-review', acceptanceCriterion: 'A versioned mission profile traces every phase to subsystem requirements, environments, margins and contingency constraints.' },
  { domain: 'verification', title: 'Verification closure', statement: 'Each requirement shall map to an approved verification method, acceptance criterion and objective evidence.', verificationMethod: 'independent-calculation', acceptanceCriterion: 'All required verification records are complete, revision-matched, independently reviewed and dispositioned by authorised human reviewers.' },
] as const;

export function buildFleetRequirementRegister(): {
  status: 'REQUIREMENT_BASELINE_ONLY_NOT_VERIFICATION';
  vesselCount: number;
  requirementCount: number;
  needsEvidenceCount: number;
  readyForReviewCount: number;
  verifiedCount: 0;
  requirements: FleetRequirementRecord[];
  interpretation: string;
} {
  const requirements = AEGIS_YARD_FLEET.flatMap((vessel) =>
    REQUIREMENT_TEMPLATES.map((template) => ({
      ...template,
      id: `${vessel.id}:REQ:${template.domain.toUpperCase().replace(/-/g, '_')}`,
      vesselId: vessel.id,
      sourceBasis: 'hypothesis' as const,
      evidenceRefs: [] as readonly string[],
      status: 'needs-evidence' as const,
      verified: false as const,
    })),
  );
  return {
    status: 'REQUIREMENT_BASELINE_ONLY_NOT_VERIFICATION',
    vesselCount: AEGIS_YARD_FLEET.length,
    requirementCount: requirements.length,
    needsEvidenceCount: requirements.filter((item) => item.status === 'needs-evidence').length,
    readyForReviewCount: 0,
    verifiedCount: 0,
    requirements,
    interpretation: 'These are controlled requirement shells, not approved vessel requirements. All 84 records need project-specific values, evidence and authorised review. Agents cannot mark requirements verified or close defects. Review records in this schema are self-attested until connected to authenticated reviewer identity and durable audit storage.',
  };
}

const SHA256 = /^[a-f0-9]{64}$/i;
const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;

function findControlledRequirement(requirementId: string): { id: string; vesselId: string } | undefined {
  const separator = ':REQ:';
  const splitAt = requirementId.lastIndexOf(separator);
  if (splitAt <= 0) return undefined;
  const vesselId = requirementId.slice(0, splitAt);
  const domain = requirementId.slice(splitAt + separator.length).toLowerCase().replace(/_/g, '-');
  if (!AEGIS_YARD_FLEET.some((vessel) => vessel.id === vesselId)) return undefined;
  if (!REQUIREMENT_TEMPLATES.some((template) => template.domain === domain)) return undefined;
  return { id: requirementId, vesselId };
}

export function validateRequirementEvidenceReference(reference: RequirementEvidenceReference): string[] {
  const errors: string[] = [];
  if (!reference || typeof reference !== 'object') return ['Evidence reference must be an object.'];
  if (typeof reference.id !== 'string' || !SAFE_ID.test(reference.id)) errors.push('Evidence reference ID is invalid.');

  let parsedUri: URL | null = null;
  if (typeof reference.uri !== 'string' || reference.uri.length > 2048) {
    errors.push('Evidence URI must be HTTPS and no longer than 2048 characters.');
  } else {
    if (!/^https:\/\/[^/?#]+(?:[/?#]|$)/i.test(reference.uri)) {
      errors.push('Evidence URI must include an explicit HTTPS authority and hostname.');
    }
    try {
      parsedUri = new URL(reference.uri);
    } catch {
      errors.push('Evidence URI must be a valid absolute URL.');
    }
    if (parsedUri && (parsedUri.protocol !== 'https:' || !parsedUri.hostname
      || parsedUri.username.length > 0 || parsedUri.password.length > 0)) {
      errors.push('Evidence URI must use HTTPS, include a hostname and contain no embedded credentials.');
    }
  }

  if (typeof reference.sha256 !== 'string' || !SHA256.test(reference.sha256)) errors.push('Evidence SHA-256 must be 64 hexadecimal characters.');
  if (typeof reference.revision !== 'string' || !reference.revision.trim() || reference.revision.length > 128) errors.push('Evidence revision is required and must be bounded.');
  if (!['measured', 'derived', 'simulated', 'hypothesis'].includes(reference.evidenceClass)) errors.push('Evidence class is invalid.');
  return errors;
}

/**
 * Confirms that requirement evidence references resolve to the supplied source
 * registry and that the registered artifact metadata is identical. This is a
 * consistency check only: it does not fetch, hash, authenticate or judge sources.
 */
export function validateRequirementEvidenceBindings(
  requirementId: string,
  references: readonly RequirementEvidenceReference[],
  registeredSources: readonly RequirementEvidenceReference[],
): string[] {
  const errors: string[] = [];
  if (typeof requirementId !== 'string' || !findControlledRequirement(requirementId)) {
    errors.push('Evidence bindings must target a requirement in the controlled fleet baseline.');
    return errors;
  }
  if (!Array.isArray(references) || !Array.isArray(registeredSources)) {
    return [...errors, 'Evidence references and source registry must be arrays.'];
  }

  const sourceIds = new Set<string>();
  const duplicateSourceIds = new Set<string>();
  for (const source of registeredSources) {
    if (!source || typeof source !== 'object' || typeof source.id !== 'string' || !SAFE_ID.test(source.id)) continue;
    if (sourceIds.has(source.id)) duplicateSourceIds.add(source.id);
    sourceIds.add(source.id);
  }
  if (duplicateSourceIds.size) errors.push('Source registry contains duplicate evidence IDs.');

  const seen = new Set<string>();
  for (const reference of references) {
    errors.push(...validateRequirementEvidenceReference(reference));
    if (!reference || typeof reference !== 'object' || typeof reference.id !== 'string' || !SAFE_ID.test(reference.id)) continue;
    if (seen.has(reference.id)) {
      errors.push(`Evidence reference ID ${reference.id} is duplicated for this requirement.`);
      continue;
    }
    seen.add(reference.id);
    const matches = registeredSources.filter((source) => source && typeof source === 'object' && source.id === reference.id);
    if (matches.length !== 1) {
      errors.push(`Evidence reference ${reference.id} must resolve to exactly one registered source.`);
      continue;
    }
    const [registered] = matches;
    const registeredDigest = typeof registered.sha256 === 'string' ? registered.sha256.toLowerCase() : null;
    const referenceDigest = typeof reference.sha256 === 'string' ? reference.sha256.toLowerCase() : null;
    if (registered.uri !== reference.uri
      || registeredDigest === null || referenceDigest === null || registeredDigest !== referenceDigest
      || registered.evidenceClass !== reference.evidenceClass
      || registered.revision !== reference.revision) {
      errors.push(`Evidence reference ${reference.id} metadata does not match the registered source revision.`);
    }
  }
  return errors;
}

/**
 * Resolve evidence IDs and enforce exact vessel/requirement ownership.
 * This checks declared metadata only; it does not authenticate or fetch sources.
 */
export function validateScopedRequirementEvidenceBindings(
  vesselId: string,
  requirementId: string,
  evidenceRefs: readonly string[],
  registeredSources: readonly ScopedRequirementEvidenceRecord[],
): string[] {
  const errors: string[] = [];
  const requirement = typeof requirementId === 'string' ? findControlledRequirement(requirementId) : undefined;
  if (!requirement) errors.push('Evidence must link to a requirement in the controlled fleet baseline.');
  else if (requirement.vesselId !== vesselId) errors.push('Evidence vessel ID does not match its linked requirement.');
  if (typeof vesselId !== 'string' || !SAFE_ID.test(vesselId)) errors.push('Evidence vessel ID is invalid.');
  if (!Array.isArray(evidenceRefs) || evidenceRefs.length === 0) errors.push('At least one evidence reference ID is required.');
  if (!Array.isArray(registeredSources)) return [...errors, 'Registered evidence source collection must be an array.'];

  const byId = new Map<string, ScopedRequirementEvidenceRecord[]>();
  for (const source of registeredSources) {
    if (!source || typeof source !== 'object' || typeof source.id !== 'string' || !SAFE_ID.test(source.id)) continue;
    byId.set(source.id, [...(byId.get(source.id) ?? []), source]);
  }
  for (const [id, records] of byId) {
    if (records.length !== 1) errors.push(`Registered evidence ID ${id} must be unique.`);
  }
  if (!Array.isArray(evidenceRefs)) return errors;
  const seen = new Set<string>();
  for (const id of evidenceRefs) {
    if (typeof id !== 'string' || !SAFE_ID.test(id)) {
      errors.push('Evidence reference IDs must be valid stable identifiers.');
      continue;
    }
    if (seen.has(id)) {
      errors.push(`Evidence reference ID ${id} is duplicated.`);
      continue;
    }
    seen.add(id);
    const records = byId.get(id) ?? [];
    if (records.length !== 1) {
      errors.push(`Evidence reference ${id} must resolve to exactly one registered source.`);
      continue;
    }
    const source = records[0];
    errors.push(...validateRequirementEvidenceReference(source));
    if (source.vesselId !== vesselId) errors.push(`Evidence source ${id} belongs to a different vessel.`);
    if (source.requirementId !== requirementId) errors.push(`Evidence source ${id} belongs to a different requirement.`);
  }
  return errors;
}

export function validateIndependentReviewRecord(
  review: IndependentReviewRecord,
  registeredSources?: readonly ScopedRequirementEvidenceRecord[],
): string[] {
  const errors: string[] = [];
  if (!review || typeof review !== 'object') return ['Review record must be an object.'];
  const reviewers = Array.isArray(review.reviewerIds) ? review.reviewerIds : [];
  const [first, second] = reviewers;
  if (reviewers.length !== 2 || typeof first !== 'string' || typeof second !== 'string'
    || !first.trim() || !second.trim() || first === second) {
    errors.push('Two distinct reviewer identifiers are required.');
  }
  if (typeof review.requirementId !== 'string' || !SAFE_ID.test(review.requirementId)) {
    errors.push('A valid requirement ID is required.');
  } else if (!findControlledRequirement(review.requirementId)) {
    errors.push('Review requirement ID is not present in the controlled fleet baseline.');
  }
  if (!['accept-for-next-stage', 'reject', 'defer'].includes(review.decision)) errors.push('Review decision is invalid.');
  if (typeof review.rationale !== 'string' || !review.rationale.trim() || review.rationale.length > 4000) errors.push('A bounded review rationale is required.');
  if (!Array.isArray(review.evidenceRefs) || review.evidenceRefs.length === 0
    || review.evidenceRefs.some((ref) => typeof ref !== 'string' || !SAFE_ID.test(ref))) {
    errors.push('At least one valid evidence reference ID is required.');
  }
  if (review.recordedBy !== 'human') errors.push('Only a human-entered review record is accepted.');
  if (review.authenticatedIdentity !== false) errors.push('This schema does not assert authenticated reviewer identity.');
  if (registeredSources !== undefined && typeof review.requirementId === 'string') {
    const requirement = findControlledRequirement(review.requirementId);
    if (requirement) errors.push(...validateScopedRequirementEvidenceBindings(requirement.vesselId, review.requirementId, review.evidenceRefs, registeredSources));
  }
  return errors;
}

export function validateEngineeringDefectRecord(
  defect: EngineeringDefectRecord,
  registeredSources?: readonly ScopedRequirementEvidenceRecord[],
): string[] {
  const errors: string[] = [];
  if (!defect || typeof defect !== 'object') return ['Defect record must be an object.'];
  const validId = (value: unknown): value is string => typeof value === 'string' && SAFE_ID.test(value);
  if (!validId(defect.id) || !validId(defect.vesselId) || !validId(defect.requirementId)) {
    errors.push('Defect, vessel and requirement IDs must be stable identifiers.');
  } else {
    const linkedRequirement = findControlledRequirement(defect.requirementId);
    if (!linkedRequirement) errors.push('Defect requirement ID is not present in the controlled fleet baseline.');
    else if (linkedRequirement.vesselId !== defect.vesselId) errors.push('Defect vessel ID does not match its linked requirement.');
  }
  if (typeof defect.description !== 'string' || !defect.description.trim() || defect.description.length > 4000) errors.push('Defect description is required and must be bounded.');
  if (!['low', 'moderate', 'high', 'critical'].includes(defect.severity)) errors.push('Defect severity is invalid.');
  if (!['open', 'contained', 'awaiting-review'].includes(defect.status)) errors.push('Defect status is invalid.');
  if (!['human', 'agent'].includes(defect.createdBy)) errors.push('Defect creator must be identified as human or agent.');
  if (!Array.isArray(defect.evidenceRefs) || defect.evidenceRefs.some((ref) => typeof ref !== 'string' || !SAFE_ID.test(ref))) errors.push('Defect evidence references must be valid stable identifiers.');
  if (registeredSources !== undefined && typeof defect.vesselId === 'string' && typeof defect.requirementId === 'string') {
    errors.push(...validateScopedRequirementEvidenceBindings(defect.vesselId, defect.requirementId, defect.evidenceRefs, registeredSources));
  }
  return errors;
}
