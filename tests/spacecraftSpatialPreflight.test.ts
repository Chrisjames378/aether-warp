import assert from 'node:assert/strict';
import test from 'node:test';
import { runSpatialPreflight, validateSpatialPreflightManifest, verifySpatialModelBinding } from '../src/utils/spacecraftSpatialPreflight';

const sample = {
  schemaVersion: 1,
  modelBinding: { fileName: 'inspection.glb', byteLength: 2048, sha256: 'a'.repeat(64), digestAlgorithm: 'SHA-256' },
  walkableSurfaces: [{
    id: 'floor-crew', roomId: 'crew', meshPath: 'Deck 01 / Crew floor',
    authoredBounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 4, y: 0.1, z: 6 } },
  }],
  obstacleMeshPaths: ['Deck 01 / Equipment rack'],
  portalClearances: [{
    id: 'hatch-01', meshPath: 'Deck 01 / Hatch 01',
    openingWidthM: 0.9, openingHeightM: 2.05, requiredWidthM: 0.8, requiredHeightM: 2,
  }],
};

test('spatial preflight validates exact model binding and authored spatial references', () => {
  const manifest = validateSpatialPreflightManifest(sample);
  verifySpatialModelBinding(manifest, { fileName: 'inspection.glb', byteLength: 2048, sha256: 'a'.repeat(64) });
  assert.throws(() => verifySpatialModelBinding(manifest, { fileName: 'other.glb', byteLength: 2048, sha256: 'a'.repeat(64) }), /different model/);
});

test('spatial preflight reports matched references and portal clearance margins for human review', () => {
  const result = runSpatialPreflight(validateSpatialPreflightManifest(sample), [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ]);
  assert.equal(result.status, 'ready-for-human-review');
  assert.deepEqual(result.matchedWalkableSurfacePaths, ['Deck 01 / Crew floor']);
  assert.deepEqual(result.matchedObstaclePaths, ['Deck 01 / Equipment rack']);
  assert.deepEqual(result.portals[0], {
    id: 'hatch-01', geometryStatus: 'matched', clearanceStatus: 'meets-authored-envelope',
    widthMarginM: 0.09999999999999998, heightMarginM: 0.04999999999999982,
  });
  assert.ok(result.limitations.some((item) => item.includes('not measurements from the imported triangles')));
});

test('spatial preflight blocks missing references and undersized authored portal clearances', () => {
  const manifest = validateSpatialPreflightManifest({
    ...sample,
    portalClearances: [{ ...sample.portalClearances[0], openingWidthM: 0.7, openingHeightM: 1.8 }],
  });
  const result = runSpatialPreflight(manifest, [{ path: 'Deck 01 / Crew floor' }]);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.missingObstaclePaths, ['Deck 01 / Equipment rack']);
  assert.equal(result.portals[0].geometryStatus, 'missing');
  assert.equal(result.portals[0].clearanceStatus, 'unverified-geometry');
  const matched = runSpatialPreflight(manifest, [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ]);
  assert.equal(matched.portals[0].clearanceStatus, 'below-authored-envelope');
  assert.equal(matched.status, 'blocked');
});

test('spatial preflight rejects malformed bindings, duplicate IDs and invalid dimensions', () => {
  assert.throws(() => validateSpatialPreflightManifest({ ...sample, modelBinding: { ...sample.modelBinding, sha256: 'bad' } }), /SHA-256 digest/);
  assert.throws(() => validateSpatialPreflightManifest({ ...sample, portalClearances: [sample.portalClearances[0], sample.portalClearances[0]] }), /Duplicate portal clearance ID/);
  assert.throws(() => validateSpatialPreflightManifest({ ...sample, portalClearances: [{ ...sample.portalClearances[0], openingWidthM: 0 }] }), /positive finite metre dimensions/);
  assert.throws(() => validateSpatialPreflightManifest({ ...sample, walkableSurfaces: [{ ...sample.walkableSurfaces[0], authoredBounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 0, z: 1 } } }] }), /positive volume/);
});


test('spatial preflight fails closed when a required spatial inventory is empty', () => {
  for (const key of ['walkableSurfaces', 'obstacleMeshPaths', 'portalClearances']) {
    const manifest = validateSpatialPreflightManifest({ ...sample, [key]: [] });
    const result = runSpatialPreflight(manifest, [
      { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
    ]);
    assert.equal(result.status, 'blocked', key);
    assert.equal(result.coverageIssues.length, 1, key);
    assert.match(result.coverageIssues[0], /coverage is unknown/, key);
  }
});
