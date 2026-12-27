import assert from 'node:assert/strict';
import testCase from 'node:test';
import { simulateConstantThrustFlight } from '../src/shared/spacecraftFlightSimulation';

testCase('constant-thrust simulator reports fuel use, delta-v, speed and distance', () => {
  const result = simulateConstantThrustFlight({
    dryMassKg: 1000, propellantMassKg: 1000, thrustN: 10000,
    specificImpulseS: 300, burnDurationS: 30, timeStepS: 0.1,
  });
  assert.ok(result.propellantUsedKg > 0);
  assert.ok(result.propellantUsedKg < 1000);
  assert.ok(result.finalMassKg < result.initialMassKg);
  assert.ok(result.finalVelocityMPerS > 0);
  assert.equal(result.finalSpeedKmPerS, result.finalVelocityMPerS / 1000);
  assert.ok(result.distanceTravelledM > 0);
  assert.ok(result.integrationSteps > 0);
});

testCase('simulator stops at propellant depletion and never goes below dry mass', () => {
  const result = simulateConstantThrustFlight({
    dryMassKg: 1000, propellantMassKg: 1, thrustN: 10000,
    specificImpulseS: 300, burnDurationS: 1000, timeStepS: 1,
  });
  assert.ok(result.propellantRemainingKg < 1e-9);
  assert.ok(Math.abs(result.finalMassKg - 1000) < 1e-8);
  assert.ok(result.burnDurationS < 1000);
});

testCase('simulator validates inputs and bounds computational work', () => {
  const base = { dryMassKg: 1000, propellantMassKg: 100, thrustN: 1000, specificImpulseS: 300, burnDurationS: 10, timeStepS: 0.1 };
  assert.throws(() => simulateConstantThrustFlight({ ...base, timeStepS: 0 }), /timeStepS/);
  assert.throws(() => simulateConstantThrustFlight({ ...base, burnDurationS: 700000 }), /seven days/);
  assert.throws(() => simulateConstantThrustFlight({ ...base, timeStepS: 0.00001 }), /100,000/);
  assert.throws(() => simulateConstantThrustFlight({ ...base, initialVelocityMPerS: -1 }), /non-negative/);
  assert.throws(() => simulateConstantThrustFlight({ ...base, initialVelocityMPerS: 3_000_000 }), /1% of light speed/);
  assert.throws(() => simulateConstantThrustFlight({ ...base, initialVelocityMPerS: 2_997_920 }), /Predicted speed reaches the 1% light-speed model boundary/);
});
