/**
 * Bounded Newtonian two-body orbit propagation using fixed-step RK4.
 *
 * SI units are mandatory. The primary body is spherical and is the only gravity
 * source. This is a deterministic educational/engineering analysis utility, not
 * a high-fidelity mission propagator or flight-certified navigation system.
 */

export interface TwoBodyOrbitInput {
  /** Initial inertial position relative to the primary-body centre, metres. */
  positionM: [number, number, number];
  /** Initial inertial velocity relative to the primary body, metres/second. */
  velocityMps: [number, number, number];
  /** Primary-body standard gravitational parameter, m^3/s^2. */
  gravitationalParameterM3ps2: number;
  /** Primary-body mean/effective collision radius, metres. */
  primaryBodyRadiusM: number;
  /** Propagation duration, seconds. */
  durationS: number;
  /** Maximum integration step, seconds. */
  timeStepS: number;
}

export interface TwoBodyOrbitState {
  elapsedS: number;
  positionM: [number, number, number];
  velocityMps: [number, number, number];
  radiusM: number;
  specificMechanicalEnergyJkg: number;
  specificAngularMomentumM2ps: [number, number, number];
}

export interface TwoBodyOrbitResult {
  status: 'completed' | 'impact';
  assumptions: string[];
  states: TwoBodyOrbitState[];
  requestedDurationS: number;
  propagatedDurationS: number;
  integrationSteps: number;
  initialSpecificEnergyJkg: number;
  finalSpecificEnergyJkg: number;
  relativeEnergyDrift: number;
  initialSpecificAngularMomentumM2ps: [number, number, number];
  finalSpecificAngularMomentumM2ps: [number, number, number];
  relativeAngularMomentumDrift: number;
  terminationReason: string | null;
}

type Vector = [number, number, number];
type Derivative = { position: Vector; velocity: Vector };

const MAX_DURATION_S = 365 * 24 * 60 * 60;
const MAX_STEP_S = 3_600;
const MAX_STEPS = 50_000;

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vector, b: Vector): Vector {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function magnitude(value: Vector): number {
  return Math.sqrt(dot(value, value));
}

function addScaled(a: Vector, b: Vector, scale: number): Vector {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}

function derivative(position: Vector, velocity: Vector, mu: number): Derivative {
  const radius = magnitude(position);
  const factor = -mu / (radius * radius * radius);
  return {
    position: [...velocity],
    velocity: [position[0] * factor, position[1] * factor, position[2] * factor],
  };
}

function stateDerivative(
  position: Vector,
  velocity: Vector,
  mu: number,
  elapsedS: number,
): Derivative {
  const radius = magnitude(position);
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error(`Invalid position radius at t=${elapsedS}s.`);
  }
  return derivative(position, velocity, mu);
}

function rk4(
  position: Vector,
  velocity: Vector,
  mu: number,
  stepS: number,
  bodyRadiusM: number,
  elapsedS: number,
): { position: Vector; velocity: Vector; impact: boolean } {
  const k1 = stateDerivative(position, velocity, mu, elapsedS);
  const p2 = addScaled(position, k1.position, stepS / 2);
  const v2 = addScaled(velocity, k1.velocity, stepS / 2);
  if (magnitude(p2) <= bodyRadiusM) return { position, velocity, impact: true };
  const k2 = stateDerivative(p2, v2, mu, elapsedS + stepS / 2);

  const p3 = addScaled(position, k2.position, stepS / 2);
  const v3 = addScaled(velocity, k2.velocity, stepS / 2);
  if (magnitude(p3) <= bodyRadiusM) return { position, velocity, impact: true };
  const k3 = stateDerivative(p3, v3, mu, elapsedS + stepS / 2);

  const p4 = addScaled(position, k3.position, stepS);
  const v4 = addScaled(velocity, k3.velocity, stepS);
  if (magnitude(p4) <= bodyRadiusM) return { position, velocity, impact: true };
  const k4 = stateDerivative(p4, v4, mu, elapsedS + stepS);

  const combine = (value: Vector, a: Vector, b: Vector, c: Vector, d: Vector): Vector => [
    value[0] + (stepS / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]),
    value[1] + (stepS / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]),
    value[2] + (stepS / 6) * (a[2] + 2 * b[2] + 2 * c[2] + d[2]),
  ];
  const nextPosition = combine(position, k1.position, k2.position, k3.position, k4.position);
  const nextVelocity = combine(velocity, k1.velocity, k2.velocity, k3.velocity, k4.velocity);
  return {
    position: nextPosition,
    velocity: nextVelocity,
    impact: magnitude(nextPosition) <= bodyRadiusM,
  };
}

function conservedValues(position: Vector, velocity: Vector, mu: number) {
  const radius = magnitude(position);
  const energy = dot(velocity, velocity) / 2 - mu / radius;
  const angularMomentum = cross(position, velocity);
  return { radius, energy, angularMomentum };
}

function relativeDrift(initial: Vector, final: Vector): number {
  const denominator = magnitude(initial);
  return denominator === 0 ? 0 : magnitude([
    final[0] - initial[0],
    final[1] - initial[1],
    final[2] - initial[2],
  ]) / denominator;
}

function createState(
  elapsedS: number,
  position: Vector,
  velocity: Vector,
  mu: number,
): TwoBodyOrbitState {
  const values = conservedValues(position, velocity, mu);
  return {
    elapsedS,
    positionM: [...position],
    velocityMps: [...velocity],
    radiusM: values.radius,
    specificMechanicalEnergyJkg: values.energy,
    specificAngularMomentumM2ps: [...values.angularMomentum],
  };
}

export function propagateTwoBodyOrbit(input: TwoBodyOrbitInput): TwoBodyOrbitResult {
  const vectors = [...input.positionM, ...input.velocityMps];
  if (vectors.some((value) => !Number.isFinite(value))) {
    throw new Error('Initial position and velocity must contain finite SI values.');
  }
  if (!Number.isFinite(input.gravitationalParameterM3ps2) || input.gravitationalParameterM3ps2 <= 0) {
    throw new Error('Gravitational parameter must be finite and positive.');
  }
  if (!Number.isFinite(input.primaryBodyRadiusM) || input.primaryBodyRadiusM <= 0) {
    throw new Error('Primary-body radius must be finite and positive.');
  }
  if (!Number.isFinite(input.durationS) || input.durationS <= 0 || input.durationS > MAX_DURATION_S) {
    throw new Error(`Duration must be greater than zero and no more than ${MAX_DURATION_S} seconds.`);
  }
  if (!Number.isFinite(input.timeStepS) || input.timeStepS <= 0 || input.timeStepS > MAX_STEP_S) {
    throw new Error(`Time step must be greater than zero and no more than ${MAX_STEP_S} seconds.`);
  }

  let position: Vector = [...input.positionM];
  let velocity: Vector = [...input.velocityMps];
  if (magnitude(position) <= input.primaryBodyRadiusM) {
    throw new Error('Initial position is inside or on the primary-body collision radius.');
  }
  const stepCount = Math.ceil(input.durationS / input.timeStepS);
  if (stepCount > MAX_STEPS) {
    throw new Error(`Propagation exceeds the ${MAX_STEPS}-step computational limit.`);
  }
  const stepS = input.durationS / stepCount;
  const initial = conservedValues(position, velocity, input.gravitationalParameterM3ps2);
  const states: TwoBodyOrbitState[] = [createState(0, position, velocity, input.gravitationalParameterM3ps2)];
  let propagatedDurationS = 0;
  let status: TwoBodyOrbitResult['status'] = 'completed';
  let terminationReason: string | null = null;

  for (let step = 1; step <= stepCount; step += 1) {
    const next = rk4(position, velocity, input.gravitationalParameterM3ps2, stepS, input.primaryBodyRadiusM, propagatedDurationS);
    if (next.impact) {
      status = 'impact';
      terminationReason = 'Trajectory intersects the primary-body collision radius within the current integration step.';
      break;
    }
    position = next.position;
    velocity = next.velocity;
    propagatedDurationS = step * stepS;
    if (![...position, ...velocity].every(Number.isFinite)) {
      throw new Error('Numerical integration became non-finite; reduce the time step or review the initial conditions.');
    }
    states.push(createState(propagatedDurationS, position, velocity, input.gravitationalParameterM3ps2));
  }

  const final = conservedValues(position, velocity, input.gravitationalParameterM3ps2);
  return {
    status,
    assumptions: [
      'Newtonian point-mass gravity from one spherical primary body only.',
      'Inertial Cartesian frame centred on the primary body; no rotating-frame effects.',
      'No atmosphere, drag, oblateness, third-body gravity, radiation pressure, thrust, attitude control or relativistic effects.',
      'Fixed-step fourth-order Runge-Kutta integration; numerical accuracy depends on time-step convergence.',
      'Primary-body radius is treated as a hard collision boundary, not terrain or an atmosphere model.',
    ],
    states,
    requestedDurationS: input.durationS,
    propagatedDurationS,
    integrationSteps: states.length - 1,
    initialSpecificEnergyJkg: initial.energy,
    finalSpecificEnergyJkg: final.energy,
    relativeEnergyDrift: Math.abs(final.energy - initial.energy) / Math.max(Math.abs(initial.energy), 1e-30),
    initialSpecificAngularMomentumM2ps: [...initial.angularMomentum],
    finalSpecificAngularMomentumM2ps: [...final.angularMomentum],
    relativeAngularMomentumDrift: relativeDrift(initial.angularMomentum, final.angularMomentum),
    terminationReason,
  };
}
