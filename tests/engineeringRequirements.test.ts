import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFleetRequirementRegister,
  validateEngineeringDefectRecord,
  validateIndependentReviewRecord,
  validateRequirementEvidenceReference,
  validateRequirementEvidenceBindings,
  validateScopedRequirementEvidenceBindings,
} from '../src/shared/engineeringRequirements';

test('builds stable requirement shells for every vessel and every evidence domain without claiming verification', () => {
  const register = buildFleetRequirementRegister();
  assert.equal(register.vesselCount, 6);
  assert.equal(register.requirementCount, 84);
  assert.equal(register.needsEvidenceCount, 84);
  assert.equal(register.readyForReviewCount, 0);
  assert.equal(register.verifiedCount, 0);
  assert.equal(new Set(register.requirements.map((item) => item.id)).size, 84);
  assert.ok(register.requirements.every((item) => item.sourceBasis === 'hypothesis' && item.evidenceRefs.length === 0 && item.verified === false));
  assert.match(register.interpretation, /authenticated reviewer identity/i);
});

test('evidence references require HTTPS, SHA-256, explicit class and revision', () => {
  const valid = { id: 'paper-1', uri: 'https://example.org/paper', sha256: 'a'.repeat(64), evidenceClass: 'measured' as const, revision: 'rev-1' };
  assert.deepEqual(validateRequirementEvidenceReference(valid), []);
  assert.ok(validateRequirementEvidenceReference({ ...valid, uri: 'http://example.org', sha256: 'bad' }).length >= 2);
});

test('independent review records require two distinct human reviewers and evidence, without asserting identity authentication', () => {
  const requirement = buildFleetRequirementRegister().requirements[0];
  const valid = { requirementId: requirement.id, decision: 'defer' as const, reviewerIds: ['reviewer-a', 'reviewer-b'] as const, evidenceRefs: ['evidence-1'], rationale: 'More CAD evidence required.', recordedBy: 'human' as const, authenticatedIdentity: false as const };
  assert.deepEqual(validateIndependentReviewRecord(valid), []);
  assert.ok(validateIndependentReviewRecord({ ...valid, reviewerIds: ['same', 'same'] }).some((item) => /distinct reviewer/i.test(item)));
  assert.ok(validateIndependentReviewRecord({ ...valid, evidenceRefs: [] }).some((item) => /evidence reference/i.test(item)));
  const scopedSource = { id: 'evidence-1', uri: 'https://example.org/review', sha256: 'e'.repeat(64), evidenceClass: 'measured' as const, revision: 'rev-1', vesselId: requirement.vesselId, requirementId: requirement.id };
  assert.deepEqual(validateIndependentReviewRecord(valid, [scopedSource]), []);
  assert.ok(validateIndependentReviewRecord(valid, []).some((item) => /exactly one registered source/i.test(item)));
  assert.ok(validateIndependentReviewRecord(valid, [{ ...scopedSource, requirementId: buildFleetRequirementRegister().requirements[1].id }]).some((item) => /different requirement/i.test(item)));
});

test('defect records remain open/contained/awaiting-review and require stable traceability', () => {
  const requirement = buildFleetRequirementRegister().requirements[0];
  const valid = { id: 'defect-1', vesselId: requirement.vesselId, requirementId: requirement.id, severity: 'high' as const, description: 'Coordinate frame not supplied.', evidenceRefs: [], status: 'open' as const, createdBy: 'agent' as const };
  assert.deepEqual(validateEngineeringDefectRecord(valid), []);
  const scopedSource = { id: 'defect-evidence-1', uri: 'https://example.org/defect', sha256: 'f'.repeat(64), evidenceClass: 'measured' as const, revision: 'rev-1', vesselId: requirement.vesselId, requirementId: requirement.id };
  assert.deepEqual(validateEngineeringDefectRecord({ ...valid, evidenceRefs: [scopedSource.id] }, [scopedSource]), []);
  assert.ok(validateEngineeringDefectRecord({ ...valid, evidenceRefs: [scopedSource.id] }, [{ ...scopedSource, vesselId: buildFleetRequirementRegister().requirements[14].vesselId }]).some((item) => /different vessel/i.test(item)));
  assert.ok(validateEngineeringDefectRecord({ ...valid, id: 'bad id', description: '' }).length >= 2);
});

test('evidence URI validation parses absolute HTTPS URLs and rejects malformed or credential-bearing URLs', () => {
  const valid = { id: 'paper-2', uri: 'https://example.org/research?id=42', sha256: 'b'.repeat(64), evidenceClass: 'derived' as const, revision: 'rev-2' };
  assert.deepEqual(validateRequirementEvidenceReference(valid), []);
  for (const uri of ['https://', 'https:///missing-host', 'https://user:secret@example.org/paper', 'https://example.org:invalid/paper', 'javascript:alert(1)', 'http://example.org/paper']) {
    assert.ok(validateRequirementEvidenceReference({ ...valid, uri }).length > 0, uri);
  }
});

test('evidence reference validation fails closed for malformed runtime values', () => {
  assert.ok(validateRequirementEvidenceReference(null as never).length > 0);
  assert.ok(validateRequirementEvidenceReference({ id: 7, uri: {}, sha256: null, evidenceClass: 'measured', revision: 3 } as never).length >= 4);
});


test('review and defect records reject malformed values and broken vessel-requirement links', () => {
  assert.ok(validateIndependentReviewRecord(null as never).length > 0);
  const requirement = buildFleetRequirementRegister().requirements[0];
  const review = { requirementId: requirement.id, decision: 'defer' as const, reviewerIds: ['reviewer-a', 'reviewer-b'] as const, evidenceRefs: ['evidence-1'], rationale: 'Awaiting geometry evidence.', recordedBy: 'human' as const, authenticatedIdentity: false as const };
  assert.ok(validateIndependentReviewRecord({ ...review, requirementId: 'unknown:REQ:GEOMETRY' }).some((item) => /controlled fleet baseline/i.test(item)));
  assert.ok(validateIndependentReviewRecord({ ...review, decision: 'maybe' as never }).some((item) => /decision is invalid/i.test(item)));
  assert.ok(validateIndependentReviewRecord({ ...review, evidenceRefs: [null] as never }).some((item) => /valid evidence reference/i.test(item)));

  const defectRequirement = buildFleetRequirementRegister().requirements[0];
  const otherVessel = buildFleetRequirementRegister().requirements[14].vesselId;
  const defect = { id: 'defect-2', vesselId: defectRequirement.vesselId, requirementId: defectRequirement.id, severity: 'high' as const, description: 'Coordinate frame not supplied.', evidenceRefs: [], status: 'open' as const, createdBy: 'agent' as const };
  assert.ok(validateEngineeringDefectRecord({ ...defect, vesselId: otherVessel }).some((item) => /does not match/i.test(item)));
  assert.ok(validateEngineeringDefectRecord({ ...defect, requirementId: 'unknown:REQ:GEOMETRY' }).some((item) => /controlled fleet baseline/i.test(item)));
  assert.ok(validateEngineeringDefectRecord({ ...defect, evidenceRefs: [null] as never }).some((item) => /valid stable identifiers/i.test(item)));
  assert.ok(validateEngineeringDefectRecord(null as never).length > 0);
});


test('requirement evidence bindings resolve exact registered source revisions', () => {
  const requirementId = buildFleetRequirementRegister().requirements[0].id;
  const source = { id: 'paper-bound-1', uri: 'https://example.org/paper-v1', sha256: 'c'.repeat(64), evidenceClass: 'measured' as const, revision: 'rev-1' };
  assert.deepEqual(validateRequirementEvidenceBindings(requirementId, [source], [source]), []);
  assert.ok(validateRequirementEvidenceBindings(requirementId, [{ ...source, revision: 'rev-2' }], [source]).some((item) => /metadata does not match/i.test(item)));
  assert.ok(validateRequirementEvidenceBindings(requirementId, [source], []).some((item) => /exactly one registered source/i.test(item)));
  assert.ok(validateRequirementEvidenceBindings(requirementId, [source, source], [source]).some((item) => /duplicated/i.test(item)));
  assert.ok(validateRequirementEvidenceBindings(requirementId, [source], [source, source]).some((item) => /duplicate evidence IDs/i.test(item)));
  assert.ok(validateRequirementEvidenceBindings('unknown:REQ:GEOMETRY', [source], [source]).some((item) => /controlled fleet baseline/i.test(item)));
  assert.ok(validateRequirementEvidenceBindings(requirementId, [null] as never, [source]).length > 0);
  assert.ok(validateRequirementEvidenceBindings(requirementId, [{ ...source, sha256: 7 } as never], [source]).length > 0);
});


test('scoped evidence bindings reject missing, duplicate, cross-vessel and cross-requirement sources', () => {
  const requirements = buildFleetRequirementRegister().requirements;
  const target = requirements[0];
  const otherVesselRequirement = requirements[14];
  const otherRequirementSameVessel = requirements[1];
  const source = {
    id: 'scoped-evidence-1',
    uri: 'https://example.org/evidence',
    sha256: 'd'.repeat(64),
    evidenceClass: 'measured' as const,
    revision: 'rev-1',
    vesselId: target.vesselId,
    requirementId: target.id,
  };
  assert.deepEqual(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [source.id], [source]), []);
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, ['missing-evidence'], [source]).some((item) => /exactly one registered source/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [source.id], [{ ...source, vesselId: otherVesselRequirement.vesselId }]).some((item) => /different vessel/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [source.id], [{ ...source, requirementId: otherRequirementSameVessel.id }]).some((item) => /different requirement/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(otherVesselRequirement.vesselId, target.id, [source.id], [source]).some((item) => /does not match/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [source.id], [source, source]).some((item) => /must be unique/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [source.id, source.id], [source]).some((item) => /duplicated/i.test(item)));
  assert.ok(validateScopedRequirementEvidenceBindings(target.vesselId, target.id, [], [source]).some((item) => /at least one/i.test(item)));
});
