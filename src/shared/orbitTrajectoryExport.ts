/**
 * Bounded trajectory export for review and reproducibility.
 * Exports only propagated states; it never labels a trajectory as flight-ready.
 */
import type { OrbitalPerturbationResult } from './perturbedOrbit';

export type TrajectoryExportFormat = 'json' | 'csv';
const MAX_EXPORT_ROWS = 10_000;

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportOrbitTrajectory(
  result: OrbitalPerturbationResult,
  format: TrajectoryExportFormat,
  maxRows = 5_000,
): string {
  if (!Number.isSafeInteger(maxRows) || maxRows < 2 || maxRows > MAX_EXPORT_ROWS) {
    throw new RangeError(`maxRows must be an integer from 2 to ${MAX_EXPORT_ROWS}.`);
  }
  if (!Array.isArray(result.states) || result.states.length === 0) throw new Error('Trajectory contains no states.');
  const stride = Math.max(1, Math.ceil((result.states.length - 1) / (maxRows - 1)));
  const sampled = result.states.filter((_, index) => index === 0 || index === result.states.length - 1 || index % stride === 0);
  const rows = sampled.length > maxRows
    ? [...sampled.slice(0, maxRows - 1), sampled[sampled.length - 1]]
    : sampled;
  const metadata = {
    schema: 'aether-warp-orbit-trajectory-v1',
    forceModel: result.forceModel,
    status: result.status,
    requestedDurationS: result.requestedDurationS,
    propagatedDurationS: result.propagatedDurationS,
    integrationSteps: result.integrationSteps,
    assumptions: result.assumptions,
    terminationReason: result.terminationReason,
    exportSampling: { originalStateCount: result.states.length, exportedStateCount: rows.length, stride, maxRows },
    boundary: 'Analysis output only; not flight navigation, mission certification or safety approval.',
  };
  if (format === 'json') return JSON.stringify({ metadata, states: rows }, null, 2);
  if (format !== 'csv') throw new Error('Unsupported trajectory export format.');
  const header = ['elapsed_s','x_m','y_m','z_m','vx_mps','vy_mps','vz_mps','radius_m','specific_energy_j_kg'];
  const lines = [header.join(',')];
  for (const state of rows) {
    lines.push([
      state.elapsedS, ...state.positionM, ...state.velocityMps,
      state.radiusM, state.specificMechanicalEnergyJkg,
    ].map(csvCell).join(','));
  }
  lines.push('', `# schema,${metadata.schema}`, `# force_model,${metadata.forceModel}`, `# status,${metadata.status}`, `# original_state_count,${metadata.exportSampling.originalStateCount}`, `# exported_state_count,${metadata.exportSampling.exportedStateCount}`, `# stride,${metadata.exportSampling.stride}`);
  return lines.join('\n');
}
