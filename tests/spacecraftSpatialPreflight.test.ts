import assert from 'node:assert/strict';
import test from 'node:test';
import { runSpatialPreflight, validateSpatialPreflightManifest, verifySpatialModelBinding } from '../src/utils/spacecraftSpatialPreflight';
import { analyzeTriangleGeometry } from '../src/utils/spacecraftTriangleGeometry';
import { measureRectangularPortalAperture } from '../src/utils/portalApertureGeometry';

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

const floorEvidence = new Map([
  ['Deck 01 / Crew floor', { diagnostics: analyzeTriangleGeometry({ positions: [0, 0, 0, 4, 0, 0, 0, 0, 6] }), worldPositionsM: new Float64Array([0,0,0,4,0,0,0,0,6]) }],
  ['Deck 01 / Equipment rack', { diagnostics: analyzeTriangleGeometry({ positions: [0.5, 0.2, 0.5, 1.5, 0.2, 0.5, 0.5, 0.2, 1.5] }), worldPositionsM: new Float64Array([0.5,0.2,0.5,1.5,0.2,0.5,0.5,0.2,1.5]) }],
  ['Deck 01 / Hatch 01', { diagnostics: analyzeTriangleGeometry({ positions: [0,0,0, 0,2,0, 0,2,0.9, 0,0,0.9], indices: [0,1,2,0,2,3] }), worldPositionsM: new Float64Array([0,0,0,0,2,0,0,2,0.9,0,0,0.9]), indices: [0,1,2,0,2,3], portalAperture: measureRectangularPortalAperture({ positions: [0,0,0, 0,2,0, 0,2,0.9, 0,0,0.9], indices: [0,1,2,0,2,3] }) }],
]);

test('spatial preflight reports measured walkable geometry and portal clearance margins for human review', () => {
  const result = runSpatialPreflight(validateSpatialPreflightManifest(sample), [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ], floorEvidence);
  assert.equal(result.status, 'ready-for-human-review');
  assert.deepEqual(result.matchedWalkableSurfacePaths, ['Deck 01 / Crew floor']);
  assert.deepEqual(result.matchedObstaclePaths, ['Deck 01 / Equipment rack']);
  assert.deepEqual(result.obstacleGeometry, [{ meshPath: 'Deck 01 / Equipment rack', status: 'measured', minimumGapM: 0.1 }]);
  assert.deepEqual(result.walkableGeometry, [{ id: 'floor-crew', status: 'measured', surfaceAreaM2: 12, nearHorizontalAreaFraction: 1 }]);
  assert.deepEqual(result.portals[0], {
    id: 'hatch-01', geometryStatus: 'measured', clearanceStatus: 'meets-required-clearance',
    measuredWidthM: 0.9, measuredHeightM: 2, widthMarginM: 0.09999999999999998, heightMarginM: 0,
  });
  assert.ok(result.limitations.some((item) => item.includes('dedicated rectangular aperture mesh')));
});


test('spatial preflight blocks walkable surfaces without measured geometry evidence', () => {
  const manifest = validateSpatialPreflightManifest(sample);
  const result = runSpatialPreflight(manifest, [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ]);
  assert.equal(result.status, 'blocked');
  assert.equal(result.walkableGeometry[0].status, 'missing');
  assert.equal(result.obstacleGeometry[0].status, 'missing');
});

test('spatial preflight blocks walkable geometry outside authored bounds or lacking horizontal area', () => {
  const manifest = validateSpatialPreflightManifest(sample);
  const outside = new Map([['Deck 01 / Crew floor', { diagnostics: analyzeTriangleGeometry({ positions: [10, 0, 0, 14, 0, 0, 10, 0, 6] }) }]]);
  const outsideResult = runSpatialPreflight(manifest, [{ path: 'Deck 01 / Crew floor' }], outside);
  assert.equal(outsideResult.walkableGeometry[0].status, 'outside-authored-bounds');
  assert.equal(outsideResult.status, 'blocked');

  const verticalManifest = validateSpatialPreflightManifest({
    ...sample,
    walkableSurfaces: [{ ...sample.walkableSurfaces[0], authoredBounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0.1, y: 4, z: 6 } } }],
  });
  const vertical = new Map([['Deck 01 / Crew floor', { diagnostics: analyzeTriangleGeometry({ positions: [0, 0, 0, 0, 4, 0, 0, 0, 6] }) }]]);
  const verticalResult = runSpatialPreflight(verticalManifest, [{ path: 'Deck 01 / Crew floor' }], vertical);
  assert.equal(verticalResult.walkableGeometry[0].status, 'insufficient-horizontal-area');
  assert.equal(verticalResult.status, 'blocked');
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
  assert.equal(matched.portals[0].clearanceStatus, 'unverified-geometry');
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


test('spatial preflight blocks obstacle bounds intersecting an authored walkable envelope', () => {
  const manifest = validateSpatialPreflightManifest(sample);
  const intersectingObstacle = new Map([
    ...floorEvidence,
    ['Deck 01 / Equipment rack', { diagnostics: analyzeTriangleGeometry({ positions: [0.5, 0.05, 0.5, 1.5, 0.05, 0.5, 0.5, 0.05, 1.5] }), worldPositionsM: new Float64Array([0.5,0.05,0.5,1.5,0.05,0.5,0.5,0.05,1.5]) }],
  ]);
  const result = runSpatialPreflight(manifest, [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ], intersectingObstacle);
  assert.equal(result.obstacleGeometry[0].status, 'triangle-intersects-walkable-envelope');
  assert.equal(result.status, 'blocked');
});

test('spatial preflight does not claim a measured gap when broad bounds overlap but triangles miss', () => {
  const manifest = validateSpatialPreflightManifest(sample);
  const positions = [3.9,0.05,6.2, 4.2,0.05,5.9, 4.2,0.05,6.2];
  const evidence = new Map([
    ...floorEvidence,
    ['Deck 01 / Equipment rack', { diagnostics: analyzeTriangleGeometry({ positions }), worldPositionsM: new Float64Array(positions) }],
  ]);
  const result = runSpatialPreflight(manifest, [
    { path: 'Deck 01 / Crew floor' }, { path: 'Deck 01 / Equipment rack' }, { path: 'Deck 01 / Hatch 01' },
  ], evidence);
  assert.equal(result.obstacleGeometry[0].status, 'measured');
  assert.equal(result.obstacleGeometry[0].minimumGapM, null);
  assert.equal(result.status, 'ready-for-human-review');
});
