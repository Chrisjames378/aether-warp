import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessClaimEvidence,
  evaluateLearningAssessment,
  validateEvidenceSource,
  type EvidenceClaimRecord,
  type EvidenceSourceRecord,
} from '../src/shared/scienceEvidenceLedger';

const source: EvidenceSourceRecord = {
  id: 'NASA-SEH',
  title: 'NASA Systems Engineering Handbook',
  organisationOrAuthors: 'NASA',
  url: 'https://www.nasa.gov/reference/systems-engineering-handbook/',
  publishedAt: '2016-12-01',
  retrievedAt: '2026-12-28',
  evidenceType: 'official-guidance',
  peerReviewed: false,
  methods: 'Agency systems-engineering guidance document.',
  populationOrSystem: 'Spaceflight systems engineering processes.',
  limitations: ['Guidance does not validate a specific spacecraft design.'],
  status: 'active',
};

const claim: EvidenceClaimRecord = {
  id: 'claim-verification-vs-validation',
  statement: 'Verification and validation answer different engineering questions.',
  kind: 'derived-result',
  evidenceIds: ['NASA-SEH'],
  assumptions: ['The handbook is applicable as process guidance.'],
  uncertainty: 'Project-specific interpretation requires review.',
  status: 'not-verified',
};

test('evidence source metadata requires traceable method, limitations and secure URL', () => {
  assert.deepEqual(validateEvidenceSource(source), []);
  assert.ok(validateEvidenceSource({ ...source, url: 'http://example.com', limitations: [] }).length >= 2);
  assert.ok(validateEvidenceSource({ ...source, contentSha256: 'not-a-hash' }).some((item) => item.includes('SHA-256')));
});

test('claim assessment distinguishes linked citations from proof', () => {
  const result = assessClaimEvidence(claim, [source]);
  assert.equal(result.status, 'review-required');
  assert.equal(result.usableSources, 1);
  assert.ok(result.warnings.some((item) => item.includes('not peer reviewed')) === false);
});

test('missing and retracted evidence block a claim from review', () => {
  assert.equal(assessClaimEvidence({ ...claim, evidenceIds: ['missing'] }, [source]).status, 'blocked');
  const retracted = assessClaimEvidence(claim, [{ ...source, status: 'retracted' }]);
  assert.equal(retracted.status, 'blocked');
  assert.ok(retracted.warnings.some((item) => item.includes('retracted')));
});

test('agent assertions are never treated as independent evidence', () => {
  const result = assessClaimEvidence({ ...claim, kind: 'agent-assertion' }, [source]);
  assert.ok(result.warnings.some((item) => item.includes('not independent evidence')));
});

test('learning assessment requires every objective, evidence and a passing demonstration', () => {
  const empty = evaluateLearningAssessment({
    moduleId: 'SCI-01',
    objectiveIds: ['SCI-01-01', 'SCI-01-02'],
    results: [],
    status: 'not-reviewed',
  }, '2026-12-28');
  assert.equal(empty.status, 'not-reviewed');
  assert.deepEqual(empty.missingObjectiveIds, ['SCI-01-01', 'SCI-01-02']);

  const complete = evaluateLearningAssessment({
    moduleId: 'SCI-01',
    objectiveIds: ['SCI-01-01'],
    results: [{
      objectiveId: 'SCI-01-01',
      demonstrated: true,
      evidenceRefs: ['paper:doi:10.1234/example'],
      assessor: 'independent-reviewer-01',
      assessedAt: '2026-12-28',
      score: 3,
      feedback: 'Reproduced the calculation and stated its limits.',
    }],
    status: 'in-progress',
  }, '2026-12-28');
  assert.equal(complete.status, 'assessed');
});

test('learning assessment expires when its review date has passed', () => {
  const result = evaluateLearningAssessment({
    moduleId: 'SCI-04',
    objectiveIds: ['SCI-04-01'],
    results: [],
    status: 'not-reviewed',
    nextReviewDue: '2026-12-01',
  }, '2026-12-28');
  assert.equal(result.status, 'needs-refresh');
  assert.ok(result.warnings.some((item) => item.includes('review date has passed')));
});
