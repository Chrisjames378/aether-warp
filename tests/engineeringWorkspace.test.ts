import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adaptAegisYardVessel,
  isEngineeringVesselRecord,
} from '../src/shared/engineeringWorkspace';

const aegisVessel = {
  id: 'av-07-bastion',
  designation: 'AV-07',
  name: 'Bastion',
  status: 'Active CAD',
  dimensionsM: { length: 142, beam: 36, height: 24 },
  mass: { dryTonnes: 8_200, propellantTonnes: 1_400, payloadTonnes: 600 },
  crew: 48,
};

test('Aegis-Yard adapter preserves identity and converts tonnes to kilograms', () => {
  const result = adaptAegisYardVessel(aegisVessel, 'hypothesis');
  assert.equal(result.sourceModule, 'aegis-yard');
  assert.equal(result.sourceId, 'av-07-bastion');
  assert.equal(result.id, 'aegis-yard:av-07-bastion');
  assert.equal(result.massKg, 10_200_000);
  assert.deepEqual(result.massBreakdownKg, {
    dry: 8_200_000,
    propellant: 1_400_000,
    payload: 600_000,
  });
  assert.deepEqual(result.dimensionsM, aegisVessel.dimensionsM);
  assert.equal(result.evidenceClass, 'hypothesis');
  assert.match(result.sourceTraceability, /Aegis-Yard main/);
  assert.equal(isEngineeringVesselRecord(result), true);
});

test('Aegis-Yard adapter requires an explicit evidence class and physical units', () => {
  assert.throws(() => adaptAegisYardVessel(aegisVessel, 'unknown' as never));
  assert.throws(() => adaptAegisYardVessel({
    ...aegisVessel,
    dimensionsM: { ...aegisVessel.dimensionsM, length: Number.NaN },
  }, 'hypothesis'));
  assert.throws(() => adaptAegisYardVessel({
    ...aegisVessel,
    mass: { ...aegisVessel.mass, dryTonnes: -1 },
  }, 'hypothesis'));
  assert.throws(() => adaptAegisYardVessel({
    ...aegisVessel,
    crew: 1.5,
  }, 'hypothesis'));
});

test('shared record guard rejects malformed identity, schema and dimensions', () => {
  const valid = adaptAegisYardVessel(aegisVessel, 'derived');
  assert.equal(isEngineeringVesselRecord(valid), true);
  assert.equal(isEngineeringVesselRecord({ ...valid, schemaVersion: 2 }), false);
  assert.equal(isEngineeringVesselRecord({ ...valid, id: '../private' }), false);
  assert.equal(isEngineeringVesselRecord({
    ...valid,
    dimensionsM: { ...valid.dimensionsM, beam: 0 },
  }), false);
  assert.equal(isEngineeringVesselRecord({ ...valid, evidenceClass: 'approved' }), false);
  assert.equal(isEngineeringVesselRecord({
    ...valid,
    massBreakdownKg: { ...valid.massBreakdownKg!, dry: 1 },
  }), false);
});
