import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET_REGISTRY, getFleetVessel } from '../src/shared/fleetRegistry';

test('fleet registry preserves all six catalogue hulls with unique stable IDs', () => {
  assert.equal(FLEET_REGISTRY.length, 6);
  assert.equal(new Set(FLEET_REGISTRY.map((vessel) => vessel.id)).size, 6);
  for (const id of ['seed', 'warp', 'explorer', 'research', 'carrier', 'scout']) {
    assert.ok(getFleetVessel(id), `Missing fleet vessel: ${id}`);
  }
});

test('unknown engineering values remain null rather than being fabricated as zero', () => {
  for (const vessel of FLEET_REGISTRY) {
    assert.equal(vessel.lengthM, null);
    assert.equal(typeof vessel.massKg === 'number' || vessel.massKg === null, true);
    assert.ok(vessel.sourceTraceability.length > 0);
  }
  assert.equal(getFleetVessel('explorer')?.massKg, null);
  assert.equal(getFleetVessel('explorer')?.crewCount, null);
});

test('source-derived and proposed hulls retain explicit evidence classes', () => {
  const seed = getFleetVessel('seed');
  const warp = getFleetVessel('warp');
  const proposed = FLEET_REGISTRY.filter((vessel) => vessel.registryBasis === 'proposed');
  assert.equal(seed?.registryBasis, 'source-derived');
  assert.equal(seed?.evidenceClass, 'derived');
  assert.equal(warp?.evidenceClass, 'hypothesis');
  assert.equal(proposed.length, 4);
  assert.ok(proposed.every((vessel) => vessel.evidenceClass === 'hypothesis'));
});

test('warp concept figures are explicitly stated concept parameters, not validated metrics', () => {
  const warp = getFleetVessel('warp');
  assert.equal(warp?.statedPowerGw, 4.8);
  assert.equal(warp?.massKg, null);
  assert.match(warp?.propulsion ?? '', /theoretical/i);
  assert.match(warp?.sourceTraceability ?? '', /No experimental validation/i);
});
