import test from 'node:test';
import assert from 'node:assert/strict';
import { assessEvidenceProvenance, canonicalizeDoi, canonicalizeEvidenceUrl, validateEvidenceStatusEvent } from '../src/shared/scienceEvidenceProvenance';
import { assessCadRevisionTraceability, validateCadRevisionManifest, type CadRevisionManifest } from '../src/shared/cadRevisionTraceability';
import { calculateOrbitScenarioEnvelope } from '../src/shared/orbitScenarioEnvelope';
import { exportOrbitTrajectory } from '../src/shared/orbitTrajectoryExport';
import type { EvidenceSourceRecord } from '../src/shared/scienceEvidenceLedger';
import { propagatePerturbedOrbit } from '../src/shared/perturbedOrbit';

const source: EvidenceSourceRecord = {
  id: 'src-1', title: 'Example source', organisationOrAuthors: 'Research group',
  url: 'https://EXAMPLE.org/paper/?utm_source=test#section', publishedAt: '2024-01-01',
  retrievedAt: '2026-12-28', doi: 'https://doi.org/10.1234/ABC.1',
  evidenceType: 'primary-study', peerReviewed: true, methods: 'Controlled study',
  populationOrSystem: 'Defined test system', limitations: ['Limited sample'],
  contentSha256: 'a'.repeat(64), status: 'active',
};

const orbitInput = {
  positionM: [7_000_000, 0, 0] as [number, number, number],
  velocityMps: [0, 7_546.05329, 0] as [number, number, number],
  gravitationalParameterM3ps2: 3.986004418e14,
  primaryBodyRadiusM: 6_371_000,
  durationS: 600,
  timeStepS: 10,
};

test('evidence provenance canonicalizes DOI and safe HTTPS URL without claiming authenticity', () => {
  assert.equal(canonicalizeDoi(source.doi), '10.1234/abc.1');
  assert.equal(canonicalizeEvidenceUrl(source.url), 'https://example.org/paper');
  const assessment = assessEvidenceProvenance(source, '2026-12-28');
  assert.equal(assessment.status, 'active');
  assert.equal(assessment.freshness, 'current');
  assert.equal(assessment.canonicalDoi, '10.1234/abc.1');
  assert.equal(canonicalizeEvidenceUrl('http://example.org/paper'), null);
});

test('evidence status transitions require dated human rationale and cannot silently reactivate retracted sources', () => {
  assert.deepEqual(validateEvidenceStatusEvent({
    sourceId: 'src-1', from: 'active', to: 'needs-review',
    changedAt: '2026-12-28', reason: 'Newer review found', reviewerId: 'reviewer-1',
  }), []);
  assert.ok(validateEvidenceStatusEvent({
    sourceId: 'src-1', from: 'retracted', to: 'active',
    changedAt: '2026-12-28', reason: 'Appeal', reviewerId: 'reviewer-1',
  }).some((item) => item.includes('new source record')));
});

test('CAD revision manifest binds filename, bytes and digest exactly', () => {
  const manifest: CadRevisionManifest = {
    schemaVersion: 1, modelId: 'vehicle-01', revisionId: 'rev-02',
    fileName: 'vehicle.step', mediaType: 'model/step', fileSizeBytes: 2048,
    sha256: 'b'.repeat(64), units: 'mm', exportedAt: '2026-12-28T00:00:00Z',
    authorOrSystem: 'CAD engineer', cadApplication: 'FreeCAD', cadApplicationVersion: '1.0',
    parentRevisionSha256: 'a'.repeat(64),
  };
  assert.deepEqual(validateCadRevisionManifest(manifest), []);
  const match = assessCadRevisionTraceability(manifest, {
    fileName: 'vehicle.step', fileSizeBytes: 2048, sha256: 'b'.repeat(64),
  });
  assert.equal(match.status, 'matched');
  assert.deepEqual(match.verifiedFields, ['fileName', 'fileSizeBytes', 'sha256']);
  const mismatch = assessCadRevisionTraceability(manifest, {
    fileName: 'vehicle.step', fileSizeBytes: 2049, sha256: 'c'.repeat(64),
  });
  assert.equal(mismatch.status, 'mismatch');
  assert.equal(mismatch.errors.length, 2);
});

test('orbital scenario envelope is deterministic and bounded, not probabilistic', () => {
  const envelope = calculateOrbitScenarioEnvelope({ nominal: orbitInput, variationFraction: 0.001 });
  assert.equal(envelope.variationFraction, 0.001);
  assert.ok(envelope.envelope.finalRadiusM.min <= envelope.scenarios.nominal.finalRadiusM);
  assert.ok(envelope.envelope.finalRadiusM.max >= envelope.scenarios.nominal.finalRadiusM);
  assert.match(envelope.interpretation, /Not a probability distribution/);
  assert.throws(() => calculateOrbitScenarioEnvelope({ nominal: orbitInput, variationFraction: 0.051 }), /between 0 and 0.05/);
});

test('trajectory JSON and CSV exports preserve provenance and cap sampled rows', () => {
  const result = propagatePerturbedOrbit({ ...orbitInput, durationS: 1_000, timeStepS: 1 });
  const json = JSON.parse(exportOrbitTrajectory(result, 'json', 20));
  assert.ok(json.states.length <= 20);
  assert.equal(json.metadata.forceModel, 'two-body');
  assert.equal(json.metadata.exportSampling.originalStateCount, result.states.length);
  const csv = exportOrbitTrajectory(result, 'csv', 20);
  assert.match(csv, /elapsed_s,x_m,y_m,z_m/);
  assert.match(csv, /aether-warp-orbit-trajectory-v1/);
  assert.throws(() => exportOrbitTrajectory(result, 'csv', 10_001), /maxRows/);
});
