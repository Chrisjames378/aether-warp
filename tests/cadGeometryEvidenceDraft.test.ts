import test from 'node:test';
import assert from 'node:assert/strict';
import { assessFleetCadAssociation, type FleetCadAssociationInput } from '../src/shared/fleetCadAssociation';
import { buildCadGeometryEvidenceDraft, type CadGeometryEvidenceSnapshot } from '../src/shared/cadGeometryEvidenceDraft';
import { AEGIS_YARD_FLEET } from '../src/shared/aegisYardFleet';

const vesselId = AEGIS_YARD_FLEET[0].id;
const sha256 = 'd'.repeat(64);

function fixture(): FleetCadAssociationInput {
  return {
    vesselId,
    manifest: {
      schemaVersion: 1, modelId: vesselId, revisionId: 'freecad-r17',
      fileName: 'assembly.glb', mediaType: 'model/gltf-binary', fileSizeBytes: 8192,
      sha256, units: 'mm', exportedAt: '2026-12-28T00:00:00Z',
      authorOrSystem: 'engineering team', cadApplication: 'FreeCAD', cadApplicationVersion: '1.1.0',
    },
    importedArtifact: { fileName: 'assembly.glb', fileSizeBytes: 8192, sha256 },
    coordinateFrame: {
      id: 'vehicle-datum', originDefinition: 'Native FreeCAD assembly origin',
      axisDefinition: 'X forward, Y starboard, Z dorsal', handedness: 'right-handed',
      declaredBy: 'engineering team',
    },
  };
}

const geometry: CadGeometryEvidenceSnapshot = {
  topology: {
    meshCount: 3, triangleCount: 1200, degenerateTriangles: 0, nonFiniteVertices: 0,
    boundaryEdges: 18, nonManifoldEdges: 0, closedMeshCount: 1,
  },
  enclosedVolumeUnits3: null,
  surfaceCentroid: { x: 12.5, y: -2, z: 4 },
  overlapCandidateCount: 2,
  review: {
    status: 'REVIEW_REQUIRED',
    findings: [{ code: 'OPEN_BOUNDARIES', severity: 'warning', message: 'Open mesh edges need review.' }],
  },
};

function build(input = fixture()) {
  const association = assessFleetCadAssociation(vesselId, input);
  return buildCadGeometryEvidenceDraft({
    association,
    associationInput: input,
    artifact: { fileName: 'assembly.glb', fileSizeBytes: 8192, sha256 },
    geometry,
    components: [{ id: '0:hull', name: 'Hull', path: 'Assembly / Hull', vertices: 600, triangles: 200 }],
  });
}

test('creates a local draft bound to the exact vessel, CAD revision and geometry metrics', () => {
  const draft = build();
  assert.equal(draft.status, 'DRAFT_ONLY_NOT_VERIFIED');
  assert.equal(draft.vesselId, vesselId);
  assert.equal(draft.artifact.sha256, sha256);
  assert.equal(draft.artifact.revisionId, 'freecad-r17');
  assert.equal(draft.geometryScreening.topology.boundaryEdges, 18);
  assert.equal(draft.componentInventory.length, 1);
  assert.deepEqual(draft.requirementCandidates.map((item) => item.requirementId), [
    vesselId + ':REQ:GEOMETRY', vesselId + ':REQ:CAD_REVISION',
  ]);
  assert.ok(draft.requirementCandidates.every((item) => item.disposition === 'awaiting-human-review'));
  assert.ok(draft.limitations.some((item) => /Surface centroid is not centre of mass/i.test(item)));
});

test('rejects evidence drafting without a provenance-matched vessel association', () => {
  const input = fixture();
  input.manifest = { ...input.manifest, modelId: AEGIS_YARD_FLEET[1].id };
  assert.throws(() => build(input), /provenance-matched vessel association/i);
});

test('rejects unknown units and unknown coordinate handedness', () => {
  const unknownUnits = fixture();
  unknownUnits.manifest = { ...unknownUnits.manifest, units: 'unknown' };
  assert.throws(() => build(unknownUnits), /Explicit CAD units/i);
  const unknownFrame = fixture();
  unknownFrame.coordinateFrame = { ...unknownFrame.coordinateFrame, handedness: 'unknown' };
  assert.throws(() => build(unknownFrame), /known handedness/i);
});

test('rejects a geometry draft if artifact bytes do not match the matched manifest', () => {
  const input = fixture();
  assert.throws(() => buildCadGeometryEvidenceDraft({
    association: assessFleetCadAssociation(vesselId, input),
    associationInput: input,
    artifact: { fileName: 'assembly.glb', fileSizeBytes: 8192, sha256: 'e'.repeat(64) },
    geometry,
    components: [],
  }), /exact matched vessel artifact/i);
});

test('rejects invalid metrics and component inventory rather than exporting misleading evidence', () => {
  const input = fixture();
  const association = assessFleetCadAssociation(vesselId, input);
  assert.throws(() => buildCadGeometryEvidenceDraft({
    association, associationInput: input,
    artifact: { fileName: 'assembly.glb', fileSizeBytes: 8192, sha256 },
    geometry: { ...geometry, topology: { ...geometry.topology, boundaryEdges: -1 } },
    components: [],
  }), /finite non-negative integers/i);
  assert.throws(() => buildCadGeometryEvidenceDraft({
    association, associationInput: input,
    artifact: { fileName: 'assembly.glb', fileSizeBytes: 8192, sha256 },
    geometry,
    components: [{ id: '', name: 'Hull', path: 'Assembly / Hull', vertices: 10, triangles: 3 }],
  }), /Component inventory is invalid/i);
});
