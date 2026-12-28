/**
 * Explicit-input CAD manufacturability preflight.
 * This does not infer dimensions or manufacturing properties from a mesh.
 * All values must come from controlled CAD metadata, drawings or process owners.
 */
export type ManufacturingProcess =
  | 'cnc-machining'
  | 'sheet-metal'
  | 'additive-metal'
  | 'polymer-additive'
  | 'composite-layup'
  | 'welded-assembly'
  | 'unknown';

export interface CadManufacturingInput {
  modelSha256: string;
  process: ManufacturingProcess;
  materialSpecification: string;
  minimumWallThicknessMm: number | null;
  minimumFeatureSizeMm: number | null;
  minimumInternalRadiusMm: number | null;
  toleranceMm: number | null;
  maximumPartEnvelopeMm: [number, number, number] | null;
  estimatedPartMassKg: number | null;
  inspectionMethod: string | null;
  criticalInterfacesDefined: boolean;
  loadCasesLinked: boolean;
  materialAllowablesLinked: boolean;
  processQualificationLinked: boolean;
}

export interface CadManufacturingFinding {
  id: string;
  severity: 'blocker' | 'warning' | 'information';
  message: string;
}

export interface CadManufacturingAssessment {
  status: 'blocked' | 'incomplete' | 'ready-for-independent-review';
  modelSha256: string;
  process: ManufacturingProcess;
  findings: CadManufacturingFinding[];
  missingInputs: string[];
  disclaimer: string;
}

const SHA256 = /^[a-f0-9]{64}$/i;
const positiveOrNull = (value: number | null) => value === null || (Number.isFinite(value) && value > 0);

export function assessCadManufacturability(input: CadManufacturingInput): CadManufacturingAssessment {
  const findings: CadManufacturingFinding[] = [];
  const missing: string[] = [];
  const add = (id: string, severity: CadManufacturingFinding['severity'], message: string) => findings.push({ id, severity, message });

  if (!SHA256.test(input.modelSha256)) add('model-hash', 'blocker', 'A valid SHA-256 model revision binding is required.');
  if (input.process === 'unknown') missing.push('Manufacturing process selection');
  if (!input.materialSpecification.trim()) missing.push('Controlled material specification');
  if (input.minimumWallThicknessMm === null) missing.push('Minimum wall thickness from CAD or drawing');
  if (input.minimumFeatureSizeMm === null) missing.push('Minimum feature size from CAD or drawing');
  if (input.minimumInternalRadiusMm === null) missing.push('Minimum internal radius from CAD or drawing');
  if (input.toleranceMm === null) missing.push('Dimensional tolerance from drawing/GD&T');
  if (input.maximumPartEnvelopeMm === null) missing.push('Maximum part envelope');
  if (input.estimatedPartMassKg === null) missing.push('Estimated part mass');
  if (!input.inspectionMethod?.trim()) missing.push('Inspection method');
  if (!input.criticalInterfacesDefined) missing.push('Critical interface definition');
  if (!input.loadCasesLinked) missing.push('Linked structural/thermal load cases');
  if (!input.materialAllowablesLinked) missing.push('Material allowables and environmental compatibility');
  if (!input.processQualificationLinked) missing.push('Qualified manufacturing process evidence');

  for (const [label, value] of [
    ['Minimum wall thickness', input.minimumWallThicknessMm],
    ['Minimum feature size', input.minimumFeatureSizeMm],
    ['Minimum internal radius', input.minimumInternalRadiusMm],
    ['Tolerance', input.toleranceMm],
    ['Estimated part mass', input.estimatedPartMassKg],
  ] as const) {
    if (!positiveOrNull(value)) add(label.toLowerCase().replaceAll(' ', '-'), 'blocker', `${label} must be positive and finite when supplied.`);
  }
  if (input.maximumPartEnvelopeMm && (!input.maximumPartEnvelopeMm.every((v) => Number.isFinite(v) && v > 0))) {
    add('part-envelope', 'blocker', 'Part envelope dimensions must be positive finite millimetres.');
  }
  if (input.process === 'unknown') add('process', 'blocker', 'A manufacturing process must be selected before process-specific review.');
  if (missing.length > 0) add('missing-inputs', 'warning', `${missing.length} manufacturing or verification inputs remain missing.`);
  if (!input.loadCasesLinked || !input.materialAllowablesLinked) {
    add('structural-evidence', 'blocker', 'Manufacturing review cannot substitute for structural analysis or material allowables.');
  }
  if (!input.processQualificationLinked) add('process-qualification', 'blocker', 'Process qualification evidence is not linked.');
  if (!input.criticalInterfacesDefined) add('interfaces', 'warning', 'Critical interfaces and tolerance stack-ups are not defined.');
  if (!input.inspectionMethod?.trim()) add('inspection', 'warning', 'No inspection method is specified for acceptance evidence.');

  const hasBlocker = findings.some((item) => item.severity === 'blocker');
  const status = hasBlocker ? 'blocked' : missing.length ? 'incomplete' : 'ready-for-independent-review';
  return {
    status, modelSha256: input.modelSha256, process: input.process,
    findings, missingInputs: missing,
    disclaimer: 'Preflight completeness only. No geometry was inspected by this function, no manufacturing capability is certified, and no structural, thermal, fatigue, fracture, human-rating or flight-safety approval is implied.',
  };
}
