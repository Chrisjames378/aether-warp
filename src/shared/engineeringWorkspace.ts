import type { EngineeringEvidenceClass } from './evidencePolicy';

export const ENGINEERING_WORKSPACE_SCHEMA_VERSION = 1 as const;

export type EngineeringSourceModule = 'aether-warp' | 'fleet-design-lab' | 'aegis-yard';

export interface EngineeringVesselRecord {
  schemaVersion: typeof ENGINEERING_WORKSPACE_SCHEMA_VERSION;
  id: string;
  sourceId: string;
  sourceModule: EngineeringSourceModule;
  designation: string;
  name: string;
  dimensionsM: {
    length: number;
    beam: number;
    height: number;
  };
  massKg: number | null;
  massBreakdownKg: {
    dry: number;
    propellant: number;
    payload: number;
  } | null;
  crewCount: number | null;
  evidenceClass: EngineeringEvidenceClass;
  sourceTraceability: string;
}

export interface AegisYardVesselInput {
  id: string;
  designation: string;
  name: string;
  status?: string;
  dimensionsM: {
    length: number;
    beam: number;
    height: number;
  };
  mass: {
    dryTonnes: number;
    propellantTonnes: number;
    payloadTonnes: number;
  };
  crew: number;
}

const EVIDENCE_CLASSES = new Set<EngineeringEvidenceClass>([
  'measured',
  'derived',
  'simulated',
  'hypothesis',
]);

function validId(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 128
    && value.trim() === value
    && /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value);
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function finitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Convert an Aegis-Yard vessel without guessing units or evidence quality. */
export function adaptAegisYardVessel(
  input: AegisYardVesselInput,
  evidenceClass: EngineeringEvidenceClass,
): EngineeringVesselRecord {
  if (!validId(input.id) || !validId(input.designation)) {
    throw new TypeError('Aegis vessel ID and designation must be stable identifiers.');
  }
  if (typeof input.name !== 'string' || input.name.trim().length === 0 || input.name.length > 160) {
    throw new TypeError('Aegis vessel name must be a non-empty string up to 160 characters.');
  }
  const dimensions = input.dimensionsM;
  if (
    !dimensions
    || !finitePositive(dimensions.length)
    || !finitePositive(dimensions.beam)
    || !finitePositive(dimensions.height)
  ) {
    throw new TypeError('Aegis vessel dimensions must be finite positive metres.');
  }
  const mass = input.mass;
  if (
    !mass
    || !finiteNonNegative(mass.dryTonnes)
    || !finiteNonNegative(mass.propellantTonnes)
    || !finiteNonNegative(mass.payloadTonnes)
  ) {
    throw new TypeError('Aegis vessel mass values must be finite non-negative tonnes.');
  }
  if (!Number.isSafeInteger(input.crew) || input.crew < 0) {
    throw new TypeError('Aegis vessel crew count must be a non-negative integer.');
  }
  if (!EVIDENCE_CLASSES.has(evidenceClass)) {
    throw new TypeError('An explicit engineering evidence class is required.');
  }

  const massBreakdownKg = {
    dry: mass.dryTonnes * 1_000,
    propellant: mass.propellantTonnes * 1_000,
    payload: mass.payloadTonnes * 1_000,
  };
  const massKg = massBreakdownKg.dry + massBreakdownKg.propellant + massBreakdownKg.payload;
  if (!Number.isFinite(massKg)) {
    throw new TypeError('Converted vessel mass exceeds the supported numeric range.');
  }

  return {
    schemaVersion: ENGINEERING_WORKSPACE_SCHEMA_VERSION,
    id: `aegis-yard:${input.id}`,
    sourceId: input.id,
    sourceModule: 'aegis-yard',
    designation: input.designation,
    name: input.name.trim(),
    dimensionsM: { ...dimensions },
    massKg,
    massBreakdownKg,
    crewCount: input.crew,
    evidenceClass,
    sourceTraceability: `Aegis-Yard main / ${input.id}${input.status ? ` / design status: ${input.status}` : ''}`,
  };
}

/** Runtime guard for records crossing module or persistence boundaries. */
export function isEngineeringVesselRecord(value: unknown): value is EngineeringVesselRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<EngineeringVesselRecord>;
  const dimensions = record.dimensionsM;
  return record.schemaVersion === ENGINEERING_WORKSPACE_SCHEMA_VERSION
    && validId(record.id)
    && validId(record.sourceId)
    && (record.sourceModule === 'aether-warp' || record.sourceModule === 'fleet-design-lab' || record.sourceModule === 'aegis-yard')
    && typeof record.designation === 'string' && record.designation.trim().length > 0
    && typeof record.name === 'string' && record.name.trim().length > 0
    && Boolean(dimensions && finitePositive(dimensions.length) && finitePositive(dimensions.beam) && finitePositive(dimensions.height))
    && (record.massKg === null || finiteNonNegative(record.massKg))
    && (record.massBreakdownKg === null || Boolean(
      record.massBreakdownKg
      && finiteNonNegative(record.massBreakdownKg.dry)
      && finiteNonNegative(record.massBreakdownKg.propellant)
      && finiteNonNegative(record.massBreakdownKg.payload)
      && record.massKg !== null
      && Math.abs(
        record.massBreakdownKg.dry
        + record.massBreakdownKg.propellant
        + record.massBreakdownKg.payload
        - record.massKg
      ) <= Math.max(0.001, record.massKg * 1e-9)
    ))
    && (record.crewCount === null || (typeof record.crewCount === 'number' && Number.isSafeInteger(record.crewCount) && record.crewCount >= 0))
    && EVIDENCE_CLASSES.has(record.evidenceClass as EngineeringEvidenceClass)
    && typeof record.sourceTraceability === 'string'
    && record.sourceTraceability.trim().length > 0;
}
