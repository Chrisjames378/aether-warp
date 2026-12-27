import type { EngineeringVesselRecord } from './engineeringWorkspace';

export const ENGINEERING_PLAN_PHASES = [
  { id: 'design', label: 'Design & requirements' },
  { id: 'structure', label: 'Primary structure' },
  { id: 'systems', label: 'Propulsion & spacecraft systems' },
  { id: 'integration', label: 'Assembly & integration' },
  { id: 'verification', label: 'Ground verification' },
] as const;

export type EngineeringPlanPhaseId = typeof ENGINEERING_PLAN_PHASES[number]['id'];

export interface EngineeringPlanAssumptions {
  /** Explicit planning assumption, not a supplier quote or validated estimate. */
  costPerKgUsd: number;
  contingencyPct: number;
  phaseDurationsMonths: Record<EngineeringPlanPhaseId, number>;
}

export interface EngineeringPlanPhase {
  id: EngineeringPlanPhaseId;
  label: string;
  startMonth: number;
  durationMonths: number;
  endMonth: number;
}

export interface EngineeringPlanEstimate {
  schemaVersion: 1;
  vesselId: string;
  sourceModule: EngineeringVesselRecord['sourceModule'];
  evidenceClass: EngineeringVesselRecord['evidenceClass'];
  massKg: number | null;
  phases: EngineeringPlanPhase[];
  totalDurationMonths: number;
  baseCostUsd: number | null;
  contingencyUsd: number | null;
  totalCostUsd: number | null;
  riskAssessment: 'unassessed';
  estimateBasis: 'explicit-user-planning-assumptions';
  disclaimer: string;
}

const DEFAULT_DURATIONS: EngineeringPlanAssumptions['phaseDurationsMonths'] = {
  design: 4,
  structure: 8,
  systems: 10,
  integration: 5,
  verification: 4,
};

export const DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS: EngineeringPlanAssumptions = {
  costPerKgUsd: 0,
  contingencyPct: 20,
  phaseDurationsMonths: DEFAULT_DURATIONS,
};

function positiveFinite(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${label} must be a finite number greater than zero.`);
  }
  return value;
}

/**
 * Creates a transparent planning envelope. Cost is only calculated when the
 * caller supplies a positive cost-per-kg assumption; no source cost is inferred.
 * Risk remains unassessed until a separate evidence-backed risk review exists.
 */
export function createEngineeringPlan(
  vessel: EngineeringVesselRecord,
  assumptions: EngineeringPlanAssumptions = DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
): EngineeringPlanEstimate {
  if (!vessel || typeof vessel.id !== 'string' || !vessel.id.trim()) {
    throw new TypeError('A valid shared engineering vessel record is required.');
  }
  if (assumptions.contingencyPct < 0 || assumptions.contingencyPct > 100
      || !Number.isFinite(assumptions.contingencyPct)) {
    throw new TypeError('Contingency must be between 0 and 100 percent.');
  }

  let cursor = 0;
  const phases = ENGINEERING_PLAN_PHASES.map((definition) => {
    const durationMonths = positiveFinite(
      assumptions.phaseDurationsMonths[definition.id],
      `Duration for ${definition.id}`,
    );
    if (!Number.isInteger(durationMonths) || durationMonths > 600) {
      throw new TypeError(`Duration for ${definition.id} must be a whole number from 1 to 600 months.`);
    }
    const phase = {
      id: definition.id,
      label: definition.label,
      startMonth: cursor,
      durationMonths,
      endMonth: cursor + durationMonths,
    };
    cursor = phase.endMonth;
    return phase;
  });

  if (!Number.isFinite(assumptions.costPerKgUsd) || assumptions.costPerKgUsd < 0) {
    throw new TypeError('Cost per kg must be a finite number greater than or equal to zero.');
  }
  const hasCostAssumption = assumptions.costPerKgUsd > 0;
  const baseCostUsd = vessel.massKg !== null && hasCostAssumption
    ? vessel.massKg * assumptions.costPerKgUsd
    : null;
  const contingencyUsd = baseCostUsd === null
    ? null
    : baseCostUsd * assumptions.contingencyPct / 100;

  return {
    schemaVersion: 1,
    vesselId: vessel.id,
    sourceModule: vessel.sourceModule,
    evidenceClass: vessel.evidenceClass,
    massKg: vessel.massKg,
    phases,
    totalDurationMonths: cursor,
    baseCostUsd,
    contingencyUsd,
    totalCostUsd: baseCostUsd === null ? null : baseCostUsd + (contingencyUsd ?? 0),
    riskAssessment: 'unassessed',
    estimateBasis: 'explicit-user-planning-assumptions',
    disclaimer: 'Planning scenario only. Cost and schedule are assumption-driven, not quotations, validated forecasts, safety assessments, certification or flight-readiness evidence.',
  };
}
