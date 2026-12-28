/**
 * Deterministic orbital input sensitivity. Scenarios are bounded perturbations,
 * not statistical distributions, confidence intervals or mission uncertainty.
 */
import { propagatePerturbedOrbit, type OrbitalPerturbationInput } from './perturbedOrbit';

export interface OrbitScenarioEnvelopeInput {
  nominal: OrbitalPerturbationInput;
  variationFraction?: number;
}

export function calculateOrbitScenarioEnvelope(input: OrbitScenarioEnvelopeInput) {
  const variation = input.variationFraction ?? 0.001;
  if (!Number.isFinite(variation) || variation < 0 || variation > 0.05) {
    throw new RangeError('Orbital scenario variation must be between 0 and 0.05.');
  }
  const scale = (value: number, factor: number) => value * factor;
  const make = (factor: number): OrbitalPerturbationInput => ({
    ...input.nominal,
    positionM: input.nominal.positionM.map((v) => scale(v, factor)) as [number, number, number],
    velocityMps: input.nominal.velocityMps.map((v) => scale(v, factor)) as [number, number, number],
    gravitationalParameterM3ps2: scale(input.nominal.gravitationalParameterM3ps2, factor),
    primaryJ2: input.nominal.primaryJ2 === undefined ? undefined : input.nominal.primaryJ2,
    thirdBody: input.nominal.thirdBody ? {
      ...input.nominal.thirdBody,
      positionFromPrimaryM: input.nominal.thirdBody.positionFromPrimaryM.map((v) => scale(v, factor)) as [number, number, number],
    } : undefined,
  });
  const scenarios = {
    lower: propagatePerturbedOrbit(make(1 - variation)),
    nominal: propagatePerturbedOrbit(input.nominal),
    upper: propagatePerturbedOrbit(make(1 + variation)),
  };
  const metrics = (result: typeof scenarios.nominal) => {
    const final = result.states[result.states.length - 1];
    return { finalRadiusM: final.radiusM, finalSpeedMps: Math.hypot(...final.velocityMps), propagatedDurationS: result.propagatedDurationS, status: result.status };
  };
  const values = { lower: metrics(scenarios.lower), nominal: metrics(scenarios.nominal), upper: metrics(scenarios.upper) };
  return {
    variationFraction: variation,
    scenarios: values,
    envelope: {
      finalRadiusM: { min: Math.min(values.lower.finalRadiusM, values.nominal.finalRadiusM, values.upper.finalRadiusM), max: Math.max(values.lower.finalRadiusM, values.nominal.finalRadiusM, values.upper.finalRadiusM) },
      finalSpeedMps: { min: Math.min(values.lower.finalSpeedMps, values.nominal.finalSpeedMps, values.upper.finalSpeedMps), max: Math.max(values.lower.finalSpeedMps, values.nominal.finalSpeedMps, values.upper.finalSpeedMps) },
    },
    interpretation: 'Deterministic coupled scaling of initial position, initial velocity, primary gravitational parameter and third-body position. Not a probability distribution, covariance analysis, Monte Carlo result or validated mission uncertainty bound.',
    assumptions: ['J2 coefficient is held fixed.', 'Duration and integration step are held fixed.', 'All scenario changes are coupled by one scalar and are not independent parameter tolerances.'],
  };
}
