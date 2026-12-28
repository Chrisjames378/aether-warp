export type EngineeringEvidenceClass = 'measured' | 'derived' | 'simulated' | 'hypothesis';

const EVIDENCE_LABELS: Record<EngineeringEvidenceClass, string> = {
  measured: 'MEASURED — supported by an identified instrument, dataset, or test record.',
  derived: 'DERIVED — calculated from stated inputs and equations; assumptions must be shown.',
  simulated: 'SIMULATED — produced by a model; not evidence that the physical system works.',
  hypothesis: 'HYPOTHESIS — proposed concept requiring independent validation.',
};

export function describeEvidenceClass(kind: EngineeringEvidenceClass): string {
  return EVIDENCE_LABELS[kind];
}

export const ENGINEERING_EVIDENCE_BOUNDARY = [
  '[Evidence and safety boundary]',
  'Separate measured facts, derived calculations, simulations, and hypotheses; label each claim.',
  'Never present a simulated output, assumed parameter, model-generated statement, or concept design as a measured result or demonstrated capability.',
  'For every quantitative claim, state units, inputs, assumptions, method, and uncertainty where known.',
  'Warp-drive and faster-than-light propulsion concepts are speculative; do not imply experimental validation or practical feasibility.',
  'If evidence is missing, say NOT VERIFIED and identify the test or source needed.',
].join(' ');
