/**
 * Perturbed orbit propagation with J2 and a third-body differential acceleration.
 * The primary and third-body positions are treated as fixed for one integration run.
 * SI units are mandatory. This remains a bounded analysis model, not flight software.
 */
import type { TwoBodyOrbitInput, TwoBodyOrbitResult, TwoBodyOrbitState } from './twoBodyOrbit';

export interface OrbitalPerturbationInput extends TwoBodyOrbitInput {
  primaryJ2?: number;
  /** Equatorial reference radius for J2; defaults to the collision radius. */
  j2ReferenceRadiusM?: number;
  thirdBody?: {
    gravitationalParameterM3ps2: number;
    positionFromPrimaryM: [number, number, number];
  };
}

export interface OrbitalPerturbationResult extends TwoBodyOrbitResult {
  forceModel: 'two-body' | 'two-body+j2' | 'two-body+third-body' | 'two-body+j2+third-body';
  perturbationContributions: {
    j2Enabled: boolean;
    thirdBodyEnabled: boolean;
    thirdBodyPositionAssumedFixed: boolean;
  };
}

type V = [number, number, number];
type D = { p: V; v: V };

const MAX_DURATION_S = 365 * 86400;
const MAX_STEP_S = 3600;
const MAX_STEPS = 50000;
const norm = (v: V) => Math.hypot(v[0], v[1], v[2]);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const plus = (a: V, b: V, scale: number): V => [
  a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale,
];

function acceleration(position: V, mu: number, radius: number, j2: number, third?: OrbitalPerturbationInput['thirdBody']): V {
  const r = norm(position);
  const centralScale = -mu / (r * r * r);
  const result: V = [position[0] * centralScale, position[1] * centralScale, position[2] * centralScale];

  if (j2 !== 0) {
    const zRatio2 = (position[2] * position[2]) / (r * r);
    const factor = 1.5 * j2 * mu * radius * radius / (r ** 5);
    result[0] += factor * position[0] * (5 * zRatio2 - 1);
    result[1] += factor * position[1] * (5 * zRatio2 - 1);
    result[2] += factor * position[2] * (5 * zRatio2 - 3);
  }

  if (third) {
    const delta: V = [
      third.positionFromPrimaryM[0] - position[0],
      third.positionFromPrimaryM[1] - position[1],
      third.positionFromPrimaryM[2] - position[2],
    ];
    const distance = norm(delta);
    const thirdDistance = norm(third.positionFromPrimaryM);
    if (distance <= 0 || thirdDistance <= 0) throw new Error('Third-body geometry is singular.');
    const bodyScale = third.gravitationalParameterM3ps2 / (distance ** 3);
    const indirectScale = third.gravitationalParameterM3ps2 / (thirdDistance ** 3);
    result[0] += bodyScale * delta[0] - indirectScale * third.positionFromPrimaryM[0];
    result[1] += bodyScale * delta[1] - indirectScale * third.positionFromPrimaryM[1];
    result[2] += bodyScale * delta[2] - indirectScale * third.positionFromPrimaryM[2];
  }
  return result;
}

function derivative(p: V, v: V, input: OrbitalPerturbationInput, j2: number, j2Radius: number, third?: OrbitalPerturbationInput['thirdBody']): D {
  return { p: [...v], v: acceleration(p, input.gravitationalParameterM3ps2, j2Radius, j2, third) };
}

function rk4(p: V, v: V, dt: number, input: OrbitalPerturbationInput, j2: number, j2Radius: number, third?: OrbitalPerturbationInput['thirdBody']) {
  const k1 = derivative(p, v, input, j2, j2Radius, third);
  const p2 = plus(p, k1.p, dt / 2), v2 = plus(v, k1.v, dt / 2);
  if (norm(p2) <= input.primaryBodyRadiusM) return { p, v, impact: true };
  const k2 = derivative(p2, v2, input, j2, j2Radius, third);
  const p3 = plus(p, k2.p, dt / 2), v3 = plus(v, k2.v, dt / 2);
  if (norm(p3) <= input.primaryBodyRadiusM) return { p, v, impact: true };
  const k3 = derivative(p3, v3, input, j2, j2Radius, third);
  const p4 = plus(p, k3.p, dt), v4 = plus(v, k3.v, dt);
  if (norm(p4) <= input.primaryBodyRadiusM) return { p, v, impact: true };
  const k4 = derivative(p4, v4, input, j2, j2Radius, third);
  const combine = (x: V, a: V, b: V, c: V, d: V): V => [
    x[0] + dt / 6 * (a[0] + 2*b[0] + 2*c[0] + d[0]),
    x[1] + dt / 6 * (a[1] + 2*b[1] + 2*c[1] + d[1]),
    x[2] + dt / 6 * (a[2] + 2*b[2] + 2*c[2] + d[2]),
  ];
  const nextP = combine(p, k1.p, k2.p, k3.p, k4.p);
  return { p: nextP, v: combine(v, k1.v, k2.v, k3.v, k4.v), impact: norm(nextP) <= input.primaryBodyRadiusM };
}

function makeState(t: number, p: V, v: V, mu: number): TwoBodyOrbitState {
  const r = norm(p);
  const h = cross(p, v);
  return {
    elapsedS: t, positionM: [...p], velocityMps: [...v], radiusM: r,
    specificMechanicalEnergyJkg: dot(v, v) / 2 - mu / r,
    specificAngularMomentumM2ps: h,
  };
}

export function propagatePerturbedOrbit(input: OrbitalPerturbationInput): OrbitalPerturbationResult {
  const j2 = input.primaryJ2 ?? 0;
  const third = input.thirdBody;
  if (![...input.positionM, ...input.velocityMps].every(Number.isFinite)) throw new Error('Initial state must be finite.');
  if (!(input.gravitationalParameterM3ps2 > 0) || !Number.isFinite(input.gravitationalParameterM3ps2)) throw new Error('Primary gravitational parameter must be positive.');
  if (!(input.primaryBodyRadiusM > 0) || !Number.isFinite(input.primaryBodyRadiusM)) throw new Error('Primary radius must be positive.');
  if (!Number.isFinite(input.durationS) || input.durationS <= 0 || input.durationS > MAX_DURATION_S) throw new Error('Duration is outside the supported range.');
  if (!Number.isFinite(input.timeStepS) || input.timeStepS <= 0 || input.timeStepS > MAX_STEP_S) throw new Error('Time step is outside the supported range.');
  if (!Number.isFinite(j2) || Math.abs(j2) > 1) throw new Error('J2 must be a finite dimensionless coefficient with magnitude no greater than 1.');
  const j2Radius = input.j2ReferenceRadiusM ?? input.primaryBodyRadiusM;
  if (!Number.isFinite(j2Radius) || j2Radius <= 0) throw new Error('J2 reference radius must be finite and positive.');
  if (third && (!(third.gravitationalParameterM3ps2 > 0) || !Number.isFinite(third.gravitationalParameterM3ps2)
    || !third.positionFromPrimaryM.every(Number.isFinite) || norm(third.positionFromPrimaryM) <= 0)) {
    throw new Error('Third-body gravitational parameter and position must be finite and physically positive.');
  }
  let p: V = [...input.positionM], v: V = [...input.velocityMps];
  if (norm(p) <= input.primaryBodyRadiusM) throw new Error('Initial position intersects the primary-body collision radius.');
  const steps = Math.ceil(input.durationS / input.timeStepS);
  if (steps > MAX_STEPS) throw new Error('Propagation exceeds the 50,000-step workload limit.');
  const dt = input.durationS / steps;
  const states: TwoBodyOrbitState[] = [makeState(0, p, v, input.gravitationalParameterM3ps2)];
  let propagated = 0;
  let status: 'completed' | 'impact' = 'completed';
  let terminationReason: string | null = null;
  for (let i = 1; i <= steps; i += 1) {
    const next = rk4(p, v, dt, input, j2, j2Radius, third);
    if (next.impact) {
      status = 'impact';
      terminationReason = 'Trajectory intersects the primary-body collision radius within an RK4 stage or integration step.';
      break;
    }
    if (![...next.p, ...next.v].every(Number.isFinite)) throw new Error('Integration became non-finite; reduce step size or review inputs.');
    if (norm(next.p) <= input.primaryBodyRadiusM) {
      status = 'impact';
      terminationReason = 'Trajectory intersects the primary-body collision radius within this integration step.';
      break;
    }
    p = next.p; v = next.v; propagated = i * dt;
    states.push(makeState(propagated, p, v, input.gravitationalParameterM3ps2));
  }
  const first = states[0], last = states[states.length - 1];
  const energyDrift = Math.abs(last.specificMechanicalEnergyJkg - first.specificMechanicalEnergyJkg)
    / Math.max(Math.abs(first.specificMechanicalEnergyJkg), 1e-30);
  const h0 = first.specificAngularMomentumM2ps, h1 = last.specificAngularMomentumM2ps;
  const hNorm = norm(h0);
  const hDrift = hNorm === 0 ? 0 : norm([h1[0]-h0[0], h1[1]-h0[1], h1[2]-h0[2]]) / hNorm;
  return {
    status, assumptions: [
      'Newtonian inertial Cartesian dynamics with a central point-mass primary.',
      'J2 uses a fixed primary equatorial axis aligned with the inertial z-axis and the supplied J2 reference radius.',
      'Third-body acceleration is differential (direct minus indirect) and its position is fixed during the run.',
      'Fixed-step RK4; numerical convergence must be demonstrated by step refinement.',
      'No atmosphere, drag, higher gravity harmonics, moving ephemerides, additional bodies, radiation pressure, thrust, attitude or relativistic effects.',
      'Energy and angular momentum are not conserved when non-central perturbations are enabled; drift is diagnostic only.',
    ],
    states, requestedDurationS: input.durationS, propagatedDurationS: propagated,
    integrationSteps: states.length - 1,
    initialSpecificEnergyJkg: first.specificMechanicalEnergyJkg,
    finalSpecificEnergyJkg: last.specificMechanicalEnergyJkg,
    relativeEnergyDrift: energyDrift,
    initialSpecificAngularMomentumM2ps: [...h0],
    finalSpecificAngularMomentumM2ps: [...h1],
    relativeAngularMomentumDrift: hDrift,
    terminationReason,
    forceModel: j2 && third ? 'two-body+j2+third-body' : j2 ? 'two-body+j2' : third ? 'two-body+third-body' : 'two-body',
    perturbationContributions: { j2Enabled: j2 !== 0, thirdBodyEnabled: Boolean(third), thirdBodyPositionAssumedFixed: Boolean(third) },
  };
}

export function compareOrbitTimeSteps(input: OrbitalPerturbationInput, coarseStepS: number, fineStepS: number) {
  if (!(fineStepS > 0) || !(coarseStepS > fineStepS)) throw new Error('Coarse step must be greater than a positive fine step.');
  const coarse = propagatePerturbedOrbit({ ...input, timeStepS: coarseStepS });
  const fine = propagatePerturbedOrbit({ ...input, timeStepS: fineStepS });
  const a = coarse.states[coarse.states.length - 1], b = fine.states[fine.states.length - 1];
  const positionDifferenceM = norm([a.positionM[0]-b.positionM[0], a.positionM[1]-b.positionM[1], a.positionM[2]-b.positionM[2]]);
  const velocityDifferenceMps = norm([a.velocityMps[0]-b.velocityMps[0], a.velocityMps[1]-b.velocityMps[1], a.velocityMps[2]-b.velocityMps[2]]);
  return {
    coarseStepS, fineStepS, positionDifferenceM, velocityDifferenceMps,
    relativePositionDifference: positionDifferenceM / Math.max(norm(b.positionM), 1),
    relativeVelocityDifference: velocityDifferenceMps / Math.max(norm(b.velocityMps), 1),
    interpretation: 'Numerical sensitivity indicator only; choose a mission-specific tolerance and compare with an independent validated propagator.',
  };
}
