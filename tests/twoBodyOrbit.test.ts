import test from 'node:test';
import assert from 'node:assert/strict';
import { propagateTwoBodyOrbit } from '../src/shared/twoBodyOrbit';

const earthMu = 3.986004418e14;
const earthRadius = 6_371_000;
const orbitRadius = 7_000_000;

test('two-body RK4 propagation preserves a circular orbit and conserved quantities', () => {
  const circularSpeed = Math.sqrt(earthMu / orbitRadius);
  const period = 2 * Math.PI * Math.sqrt((orbitRadius ** 3) / earthMu);
  const result = propagateTwoBodyOrbit({
    positionM: [orbitRadius, 0, 0],
    velocityMps: [0, circularSpeed, 0],
    gravitationalParameterM3ps2: earthMu,
    primaryBodyRadiusM: earthRadius,
    durationS: period,
    timeStepS: 10,
  });

  assert.equal(result.status, 'completed');
  assert.equal(result.integrationSteps, Math.ceil(period / 10));
  assert.ok(Math.abs(result.states.at(-1)!.radiusM - orbitRadius) < 1);
  assert.ok(Math.abs(result.states.at(-1)!.positionM[1]) < 1);
  assert.ok(result.relativeEnergyDrift < 1e-8);
  assert.ok(result.relativeAngularMomentumDrift < 1e-8);
  assert.equal(result.states[0].elapsedS, 0);
  assert.ok(Math.abs(result.propagatedDurationS - period) < 1e-8);
});

test('two-body propagation reports a collision and returns the last valid state', () => {
  const result = propagateTwoBodyOrbit({
    positionM: [7_000_000, 0, 0],
    velocityMps: [0, 0, 0],
    gravitationalParameterM3ps2: earthMu,
    primaryBodyRadiusM: earthRadius,
    durationS: 3_000,
    timeStepS: 30,
  });

  assert.equal(result.status, 'impact');
  assert.ok(result.terminationReason?.includes('collision radius'));
  assert.ok(result.states.every((state) => state.radiusM > earthRadius));
  assert.ok(result.propagatedDurationS < result.requestedDurationS);
});

test('positive-energy escape trajectories are allowed and remain explicitly model-bounded', () => {
  const result = propagateTwoBodyOrbit({
    positionM: [orbitRadius, 0, 0],
    velocityMps: [0, 12_000, 0],
    gravitationalParameterM3ps2: earthMu,
    primaryBodyRadiusM: earthRadius,
    durationS: 1_000,
    timeStepS: 20,
  });

  assert.equal(result.status, 'completed');
  assert.ok(result.finalSpecificEnergyJkg > 0);
  assert.ok(result.states.at(-1)!.radiusM > orbitRadius);
  assert.ok(result.assumptions.some((item) => item.includes('one spherical primary body')));
});

test('two-body propagation rejects invalid units, ranges and computational budgets', () => {
  const base = {
    positionM: [orbitRadius, 0, 0] as [number, number, number],
    velocityMps: [0, 7_500, 0] as [number, number, number],
    gravitationalParameterM3ps2: earthMu,
    primaryBodyRadiusM: earthRadius,
    durationS: 1_000,
    timeStepS: 10,
  };

  assert.throws(() => propagateTwoBodyOrbit({ ...base, gravitationalParameterM3ps2: 0 }), /positive/);
  assert.throws(() => propagateTwoBodyOrbit({ ...base, timeStepS: 0 }), /Time step/);
  assert.throws(() => propagateTwoBodyOrbit({ ...base, durationS: 0 }), /Duration/);
  assert.throws(() => propagateTwoBodyOrbit({ ...base, durationS: 1_000, timeStepS: 0.01 }), /computational limit/);
  assert.throws(() => propagateTwoBodyOrbit({ ...base, positionM: [earthRadius, 0, 0] }), /inside or on/);
  assert.throws(() => propagateTwoBodyOrbit({ ...base, velocityMps: [Number.NaN, 0, 0] }), /finite/);
});
