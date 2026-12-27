import assert from 'node:assert/strict';
import testCase from 'node:test';
import { createEngineeringTradeStudyReport, type EngineeringTradeStudyInputs } from '../src/shared/engineeringTradeStudyReport';

const scenario: EngineeringTradeStudyInputs = {
  massElements: [
    { id: 'hull', massKg: 1000, centreOfMassMm: { x: 0, y: 0, z: 0 } },
    { id: 'payload', massKg: 200, centreOfMassMm: { x: 1000, y: 0, z: 0 } },
  ],
  propulsion: { dryMassKg: 1000, initialMassKg: 1500, specificImpulseS: 300 },
  power: { generationW: 2000, reserveFraction: 0.2, loads: [{ id: 'avionics', powerW: 1000, dutyCycle: 1 }] },
  thermal: { heatDissipationW: 500, radiatorTemperatureK: 300, environmentTemperatureK: 3, emissivity: 0.9 },
  communications: {
    transmitPowerDbm: 20, transmitGainDbi: 10, receiveGainDbi: 10,
    frequencyMHz: 2400, distanceKm: 1000, systemLossDb: 2, receiverSensitivityDbm: -110,
  },
};

testCase('trade-study report captures all five calculator inputs and results with explicit hypothesis provenance', () => {
  const report = createEngineeringTradeStudyReport(scenario, '2026-12-28T00:00:00.000Z');
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.evidenceClass, 'hypothesis');
  assert.equal(report.provenance.defaultsAreMeasurements, false);
  assert.equal(report.results.massProperties.totalMassKg, 1200);
  assert.equal(report.results.power.marginW, 800);
  assert.ok(report.results.propulsion.deltaVKmPerS > 0);
  assert.ok(report.results.thermal.radiatorAreaM2 > 0);
  assert.ok(Number.isFinite(report.results.communications.linkMarginDb));
  assert.equal(report.inputs.massElements[1].centreOfMassMm.x, 1000);
});

testCase('trade-study report is an immutable snapshot of caller input and rejects invalid timestamps or calculations', () => {
  const input = structuredClone(scenario);
  const report = createEngineeringTradeStudyReport(input, '2026-12-28T00:00:00.000Z');
  input.massElements[0].massKg = 9999;
  assert.equal(report.inputs.massElements[0].massKg, 1000);
  assert.throws(() => createEngineeringTradeStudyReport(scenario, 'not-a-date'), /ISO-8601/);
  const invalid = structuredClone(scenario);
  invalid.propulsion.initialMassKg = invalid.propulsion.dryMassKg;
  assert.throws(() => createEngineeringTradeStudyReport(invalid, '2026-12-28T00:00:00.000Z'), /must exceed/);
});
