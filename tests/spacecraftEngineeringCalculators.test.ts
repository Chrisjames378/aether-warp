import assert from 'node:assert/strict';
import testCase from 'node:test';
import {
  calculateMassProperties, estimateIdealDeltaV, calculatePowerBudget,
  estimateRadiatorArea, calculateRfLinkBudget,
} from '../src/shared/spacecraftEngineeringCalculators';

testCase('mass properties calculate weighted centre of mass and reject duplicate IDs', () => {
  const result = calculateMassProperties([
    { id: 'hull', massKg: 100, centreOfMassMm: { x: 0, y: 0, z: 0 } },
    { id: 'payload', massKg: 50, centreOfMassMm: { x: 3000, y: 0, z: 0 } },
  ]);
  assert.equal(result.totalMassKg, 150);
  assert.equal(result.centreOfMassMm.x, 1000);
  assert.throws(() => calculateMassProperties([
    { id: 'x', massKg: 1, centreOfMassMm: { x: 0, y: 0, z: 0 } },
    { id: 'x', massKg: 1, centreOfMassMm: { x: 0, y: 0, z: 0 } },
  ]), /Duplicate/);
  assert.throws(() => calculateMassProperties([]), /At least one/);
  assert.throws(() => calculateMassProperties([
    { id: 'bad', massKg: Number.MAX_VALUE, centreOfMassMm: { x: Number.MAX_VALUE, y: 0, z: 0 } },
  ]), /numeric range/);
});

testCase('ideal rocket-equation delta-v is deterministic and rejects impossible mass ratios', () => {
  const result = estimateIdealDeltaV(1000, 2000, 300);
  assert.ok(Math.abs(result.deltaVKmPerS - 2.040) < 0.002);
  assert.equal(result.massRatio, 2);
  assert.throws(() => estimateIdealDeltaV(1000, 1000, 300), /must exceed/);
});

testCase('power budget accounts for duty cycle, reserve and zero-generation edge cases', () => {
  const result = calculatePowerBudget(1500, [
    { id: 'avionics', powerW: 500, dutyCycle: 1 },
    { id: 'payload', powerW: 1000, dutyCycle: 0.5 },
  ], 0.2);
  assert.equal(result.averageLoadW, 1000);
  assert.equal(result.reserveW, 200);
  assert.equal(result.marginW, 300);
  assert.equal(result.marginPercent, 20);
  const noGeneration = calculatePowerBudget(0, [{ id: 'load', powerW: 100, dutyCycle: 1 }]);
  assert.equal(noGeneration.marginPercent, null);
  assert.ok(Number.isFinite(noGeneration.marginW));
  assert.throws(() => calculatePowerBudget(100, [{ id: 'bad', powerW: 1, dutyCycle: 2 }]), /dutyCycle/);
});

testCase('radiator sizing rejects a non-positive thermal gradient', () => {
  const result = estimateRadiatorArea(1000, 300, 3, 0.9);
  assert.ok(result.radiatorAreaM2 > 0);
  assert.throws(() => estimateRadiatorArea(1000, 3, 300, 0.9), /must exceed/);
});

testCase('RF link budget calculates free-space loss and rejects invalid ranges', () => {
  const result = calculateRfLinkBudget({
    transmitPowerDbm: 30, transmitGainDbi: 10, receiveGainDbi: 10,
    frequencyMHz: 2400, distanceKm: 1000, systemLossDb: 3, receiverSensitivityDbm: -100,
  });
  assert.ok(result.freeSpacePathLossDb > 0);
  assert.equal(result.linkMarginDb, result.receivedPowerDbm + 100);
  assert.throws(() => calculateRfLinkBudget({
    transmitPowerDbm: 1, transmitGainDbi: 1, receiveGainDbi: 1,
    frequencyMHz: 0, distanceKm: 1, systemLossDb: 0, receiverSensitivityDbm: -90,
  }), /frequencyMHz/);
});
