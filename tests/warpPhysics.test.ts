import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClientTelemetry,
  computeSpacecraftEngineering,
  formatTransitDuration,
} from '../src/utils/warpPhysics.ts';

test('telemetry returns finite, structured values for a nominal scenario', () => {
  const result = computeClientTelemetry(10, 4.24);
  assert.equal(result.warpFactorC, 10);
  assert.equal(result.distanceLy, 4.24);
  assert.ok(Number.isFinite(result.apparentSpeedMs));
  assert.ok(Number.isFinite(result.exoticFuelMassKg));
  assert.ok(Number.isFinite(result.hawkingBubbleTempK));
  assert.equal(result.radialProfile.length, 25);
  assert.ok(result.viability.simConfidencePct >= 0 && result.viability.simConfidencePct <= 100);
  assert.ok(result.viability.realWorldFeasibilityPct <= 14.5);
});

test('telemetry guards zero and negative warp factors from division by zero', () => {
  const result = computeClientTelemetry(0, 4.24);
  assert.equal(result.warpFactorC, 0.1);
  assert.ok(Number.isFinite(result.transitYears));
});

test('spacecraft estimate respects documented configuration bounds', () => {
  const result = computeSpacecraftEngineering(10, 4.24, {
    crewCount: 100,
    seedShipMassKg: 1,
    shieldThicknessCm: 100,
  });
  assert.ok(result.totalDryMassKg > 0);
  assert.equal(result.seedShipMassKg, 5000);
  assert.ok(result.shieldMassKg > 0);
  assert.ok(result.heavyLiftLaunches >= 1);
  assert.ok(Number.isFinite(result.radiatorAreaM2));
});

test('transit duration formats months, years, and long durations', () => {
  assert.match(formatTransitDuration(0.5, 10), /months$/);
  assert.match(formatTransitDuration(4.24, 1), /years$/);
  assert.match(formatTransitDuration(2537000, 1), /years$/);
});
