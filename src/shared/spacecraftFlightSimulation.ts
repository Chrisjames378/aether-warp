/**
 * One-dimensional constant-thrust vacuum burn interval simulator.
 * Concept trade-study only: excludes gravity, drag, steering, staging and engine transients.
 */
const G0 = 9.80665;
const SPEED_OF_LIGHT_M_PER_S = 299_792_458;
const NEWTONIAN_SPEED_LIMIT_M_PER_S = SPEED_OF_LIGHT_M_PER_S * 0.01;

export interface FlightSimulationInput {
  dryMassKg: number;
  propellantMassKg: number;
  thrustN: number;
  specificImpulseS: number;
  burnDurationS: number;
  timeStepS: number;
  initialVelocityMPerS?: number;
}

export interface FlightSimulationResult {
  initialMassKg: number;
  finalMassKg: number;
  propellantUsedKg: number;
  propellantRemainingKg: number;
  burnDurationS: number;
  simulatedDurationS: number;
  deltaVMPerS: number;
  finalVelocityMPerS: number;
  finalSpeedKmPerS: number;
  maximumAccelerationMPerS2: number;
  distanceTravelledM: number;
  integrationSteps: number;
  propellantMassFlowKgPerS: number;
}

function positive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be finite and greater than zero.`);
}
function nonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be finite and non-negative.`);
}

/**
 * Integrates a straight-line, constant-thrust burn followed by coast.
 * Burn stops at requested duration or when propellant is exhausted.
 */
export function simulateConstantThrustFlight(input: FlightSimulationInput): FlightSimulationResult {
  const { dryMassKg, propellantMassKg, thrustN, specificImpulseS, burnDurationS, timeStepS } = input;
  const initialVelocity = input.initialVelocityMPerS ?? 0;
  positive(dryMassKg, 'dryMassKg');
  positive(propellantMassKg, 'propellantMassKg');
  positive(thrustN, 'thrustN');
  positive(specificImpulseS, 'specificImpulseS');
  positive(burnDurationS, 'burnDurationS');
  positive(timeStepS, 'timeStepS');
  nonNegative(initialVelocity, 'initialVelocityMPerS');
  if (initialVelocity >= NEWTONIAN_SPEED_LIMIT_M_PER_S) throw new RangeError('Initial speed is outside this Newtonian simulator range (must be below 1% of light speed).');
  if (burnDurationS > 7 * 24 * 60 * 60) throw new RangeError('burnDurationS cannot exceed seven days in this interactive simulator.');
  if (timeStepS > 60) throw new RangeError('timeStepS cannot exceed 60 seconds.');
  const initialMassKg = dryMassKg + propellantMassKg;
  if (!Number.isFinite(initialMassKg)) throw new RangeError('Initial mass exceeds the supported numeric range.');
  const massFlow = thrustN / (specificImpulseS * G0);
  if (!Number.isFinite(massFlow) || massFlow <= 0) throw new RangeError('Propellant mass flow is outside the supported numeric range.');
  const stepsRequired = Math.ceil(burnDurationS / timeStepS);
  if (stepsRequired > 100_000) throw new RangeError('Choose a larger time step; this run would exceed 100,000 integration steps.');

  let mass = initialMassKg;
  let propellantUsed = 0;
  let velocity = initialVelocity;
  let distance = 0;
  let elapsed = 0;
  let burnElapsed = 0;
  let maxAcceleration = 0;
  let steps = 0;
  while (elapsed < burnDurationS - 1e-12 && propellantUsed < propellantMassKg - 1e-12) {
    const dtRequested = Math.min(timeStepS, burnDurationS - elapsed);
    const dt = Math.min(dtRequested, (propellantMassKg - propellantUsed) / massFlow);
    if (!(dt > 0)) break;
    const used = massFlow * dt;
    const nextMass = Math.max(dryMassKg, mass - used);
    const averageMass = (mass + nextMass) / 2;
    const acceleration = thrustN / averageMass;
    const nextVelocity = velocity + acceleration * dt;
    distance += (velocity + nextVelocity) * 0.5 * dt;
    velocity = nextVelocity;
    mass = nextMass;
    propellantUsed += used;
    elapsed += dt;
    burnElapsed += dt;
    maxAcceleration = Math.max(maxAcceleration, acceleration);
    steps += 1;
  }
  if (velocity >= NEWTONIAN_SPEED_LIMIT_M_PER_S) throw new RangeError('Predicted speed reaches the 1% light-speed model boundary; use a relativistic flight model.');
  const finalMassKg = Math.max(dryMassKg, initialMassKg - propellantUsed);
  const deltaVMPerS = velocity - initialVelocity;
  const values = [finalMassKg, propellantUsed, velocity, distance, deltaVMPerS, maxAcceleration, elapsed];
  if (!values.every(Number.isFinite)) throw new RangeError('Flight simulation exceeded the supported numeric range.');
  return {
    initialMassKg, finalMassKg, propellantUsedKg: propellantUsed,
    propellantRemainingKg: Math.max(0, propellantMassKg - propellantUsed),
    burnDurationS: burnElapsed, simulatedDurationS: elapsed,
    deltaVMPerS, finalVelocityMPerS: velocity,
    finalSpeedKmPerS: velocity / 1000,
    maximumAccelerationMPerS2: maxAcceleration,
    distanceTravelledM: distance, integrationSteps: steps,
    propellantMassFlowKgPerS: massFlow,
  };
}
