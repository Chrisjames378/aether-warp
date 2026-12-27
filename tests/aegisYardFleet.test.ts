import assert from 'node:assert/strict';
import test from 'node:test';
import { AEGIS_YARD_FLEET, AEGIS_YARD_FLEET_SOURCE } from '../src/shared/aegisYardFleet';
import { isEngineeringVesselRecord } from '../src/shared/engineeringWorkspace';

test('imports all six Aegis-Yard vessels into the shared engineering catalogue', () => {
  assert.equal(AEGIS_YARD_FLEET.length, 6);
  assert.equal(AEGIS_YARD_FLEET_SOURCE.length, 6);
  assert.equal(new Set(AEGIS_YARD_FLEET.map((vessel) => vessel.id)).size, 6);
  assert.deepEqual(AEGIS_YARD_FLEET.map((vessel) => vessel.name), [
    'Kestrel', 'Meridian', 'Helios', 'Boreal', 'Valence', 'Vesper',
  ]);
  assert.ok(AEGIS_YARD_FLEET.every(isEngineeringVesselRecord));
});

test('Aegis-Yard CAD maturity labels are not treated as engineering evidence', () => {
  assert.ok(AEGIS_YARD_FLEET.every((vessel) => vessel.evidenceClass === 'hypothesis'));
  assert.deepEqual(AEGIS_YARD_FLEET_SOURCE.map((vessel) => vessel.status), [
    'Flight Spec', 'Active CAD', 'Active CAD', 'Prototype', 'Flight Spec', 'Concept',
  ]);
  assert.equal(AEGIS_YARD_FLEET.find((vessel) => vessel.sourceId === 'av-01-kestrel')?.massKg, 82_500);
  assert.equal(AEGIS_YARD_FLEET.find((vessel) => vessel.sourceId === 'av-02-meridian')?.massKg, 282_400);
  assert.equal(AEGIS_YARD_FLEET.find((vessel) => vessel.sourceId === 'av-06-vesper')?.massKg, 685_000);
});
