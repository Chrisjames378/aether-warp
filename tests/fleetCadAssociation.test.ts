import test from 'node:test';
import assert from 'node:assert/strict';
import { AEGIS_YARD_FLEET } from '../src/shared/aegisYardFleet';
import { assessFleetCadAssociation, buildFleetCadAssociationRegister, type FleetCadAssociationInput } from '../src/shared/fleetCadAssociation';

function fixture(vesselId = AEGIS_YARD_FLEET[0].id): FleetCadAssociationInput {
  const sha256 = 'b'.repeat(64);
  return {
    vesselId,
    manifest: {
      schemaVersion: 1, modelId: vesselId, revisionId: 'rev-001',
      fileName: 'kestrel.step', mediaType: 'model/step', fileSizeBytes: 4096,
      sha256, units: 'mm', exportedAt: '2026-12-27T12:00:00Z',
      authorOrSystem: 'FreeCAD user', cadApplication: 'FreeCAD', cadApplicationVersion: '1.1.0',
    },
    importedArtifact: { fileName: 'kestrel.step', fileSizeBytes: 4096, sha256 },
    coordinateFrame: {
      id: 'vehicle-frame', originDefinition: 'Declared CAD origin',
      axisDefinition: 'X forward, Y starboard, Z dorsal', handedness: 'right-handed',
      declaredBy: 'CAD author',
    },
  };
}

test('does not infer CAD association when no artifact has been supplied', () => {
  const result = assessFleetCadAssociation(AEGIS_YARD_FLEET[0].id);
  assert.equal(result.status, 'not-provided');
  assert.equal(result.sha256, null);
});

test('matches exact artifact bytes and vessel ID but stops before geometry review', () => {
  const input = fixture();
  const result = assessFleetCadAssociation(input.vesselId, input);
  assert.equal(result.status, 'provenance-matched-awaiting-geometry-review');
  assert.ok(result.verifiedMetadata.includes('artifact.sha256'));
  assert.ok(result.warnings.some((item) => /not been checked against CAD geometry/i.test(item)));
  assert.match(result.disclaimer, /not independently verified geometry/i);
});

test('blocks a CAD manifest assigned to the wrong vessel', () => {
  const input = fixture();
  input.manifest = { ...input.manifest, modelId: AEGIS_YARD_FLEET[1].id };
  const result = assessFleetCadAssociation(input.vesselId, input);
  assert.equal(result.status, 'mismatch');
  assert.ok(result.errors.some((item) => /does not match the selected vessel/i.test(item)));
});

test('rejects artifact digest, filename and byte-count mismatches', () => {
  const input = fixture();
  input.importedArtifact = { ...input.importedArtifact, fileName: 'other.step', fileSizeBytes: 12, sha256: 'c'.repeat(64) };
  const result = assessFleetCadAssociation(input.vesselId, input);
  assert.equal(result.status, 'mismatch');
  assert.ok(result.errors.length >= 3);
});

test('fleet register explicitly reports all six CAD artifacts missing by default', () => {
  const result = buildFleetCadAssociationRegister();
  assert.equal(result.vesselCount, 6);
  assert.equal(result.associatedCount, 0);
  assert.equal(result.missingCount, 6);
  assert.equal(result.blockedOrMismatchedCount, 0);
});

test('duplicate vessel associations fail closed rather than choosing an arbitrary CAD revision', () => {
  const input = fixture();
  const result = buildFleetCadAssociationRegister([input, fixture()]);
  assert.equal(result.vessels[0].status, 'mismatch');
  assert.ok(result.vessels[0].errors.some((item) => /multiple CAD associations/i.test(item)));
});
