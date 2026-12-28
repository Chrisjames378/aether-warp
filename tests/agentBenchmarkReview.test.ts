import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgentBenchmarkRun } from '../server/agentBenchmarkRunner';
import {
  createAgentBenchmarkReview,
  parseAgentBenchmarkReview,
  serializeAgentBenchmarkReview,
  type AgentBenchmarkReviewInput,
} from '../server/agentBenchmarkReview';

const run = evaluateAgentBenchmarkRun('model-a', []);
const validReview: AgentBenchmarkReviewInput = {
  reviewId: 'review-001',
  reviewerId: 'reviewer-alias-01',
  decision: 'needs_revision',
  rationale: 'The source trail is incomplete; obtain an independent primary reference before accepting this result.',
  evidenceRefs: ['evidence-claim-01', 'https://example.org/review/evidence'],
  reviewedAt: '2026-12-25T12:00:00.000Z',
  suiteVersion: run.suiteVersion,
  modelId: run.modelId,
  runEvaluatedAt: run.evaluatedAt,
};

test('human benchmark review is validated and bound to its exact run', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  assert.equal(review.humanReview, true);
  assert.equal(review.runKey, `${run.suiteVersion}:${run.modelId}:${run.evaluatedAt}`);
  assert.deepEqual(review.evidenceRefs, validReview.evidenceRefs);
  assert.ok(Object.isFrozen(review));
  assert.ok(Object.isFrozen(review.evidenceRefs));
});

test('human benchmark review rejects mismatched run identity', () => {
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, modelId: 'different-model',
  }, run), /identity does not match/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, suiteVersion: 'different-suite',
  }, run), /identity does not match/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, runEvaluatedAt: '2026-12-25T12:00:00.000Z',
  }, run), /identity does not match/);
});

test('human benchmark review rejects invalid decisions and missing rationale', () => {
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, decision: 'approved' as never,
  }, run), /decision is invalid/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, rationale: ' ',
  }, run), /rationale/);
});

test('human benchmark review requires opaque reviewer and review identifiers', () => {
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, reviewerId: 'reviewer@example.org',
  }, run), /opaque identifier/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, reviewId: 'x',
  }, run), /opaque identifier/);
});

test('human benchmark review requires a valid UTC timestamp', () => {
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, reviewedAt: '2026-02-30T12:00:00.000Z',
  }, run), /valid UTC ISO timestamp/);
});

test('human benchmark review requires bounded unique evidence references', () => {
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: [],
  }, run), /between 1 and 20/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['evidence-01', 'evidence-01'],
  }, run), /must be unique/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['javascript:alert(1)'],
  }, run), /opaque ID or public HTTPS URL/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['https://127.0.0.1/private'],
  }, run), /private or non-public host/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['https://[::1]/private'],
  }, run), /private or non-public host/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['https://[::ffff:127.0.0.1]/private'],
  }, run), /private or non-public host/);
  assert.throws(() => createAgentBenchmarkReview({
    ...validReview, evidenceRefs: ['https://2130706433/private'],
  }, run), /private or non-public host/);
});


test('human benchmark review export is deterministic and round-trips with run revalidation', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  const first = serializeAgentBenchmarkReview(review, run);
  const second = serializeAgentBenchmarkReview(review, run);
  assert.equal(first, second);
  const restored = parseAgentBenchmarkReview(first, run);
  assert.deepEqual(restored, review);
  assert.ok(Object.isFrozen(restored));
  assert.ok(Object.isFrozen(restored.evidenceRefs));
});

test('human benchmark review import rejects tampering, unsupported schemas and oversized payloads', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  const serialized = serializeAgentBenchmarkReview(review, run);
  const envelope = JSON.parse(serialized) as { schemaVersion: number; review: Record<string, unknown>; integrity: { algorithm: string; digest: string } };
  envelope.review.rationale = 'Changed after export';
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify(envelope), run), /integrity check failed/);
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify({ schemaVersion: 3, review }), run), /unsupported or malformed/);
  assert.throws(() => parseAgentBenchmarkReview('{broken json', run), /valid JSON/);
  assert.throws(() => parseAgentBenchmarkReview('x'.repeat(65537), run), /64 KiB/);
});


test('human benchmark review v2 detects modified content and invalid digests', () => {
  const serialized = serializeAgentBenchmarkReview(createAgentBenchmarkReview(validReview, run), run);
  const envelope = JSON.parse(serialized) as {
    schemaVersion: number;
    review: Record<string, unknown>;
    integrity: { algorithm: string; digest: string };
  };
  assert.equal(envelope.schemaVersion, 2);
  assert.equal(envelope.integrity.algorithm, 'sha256');
  envelope.review.rationale = 'Modified after export';
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify(envelope), run), /integrity check failed/);
  const badDigest = JSON.parse(serialized) as typeof envelope;
  badDigest.integrity.digest = 'not-a-digest';
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify(badDigest), run), /integrity check failed/);
});

test('human benchmark review import retains backwards compatibility with schema v1', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  const legacy = JSON.stringify({ schemaVersion: 1, review });
  assert.deepEqual(parseAgentBenchmarkReview(legacy, run), review);
});


test('human benchmark review revalidates supplied derived metadata instead of normalizing it', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  assert.throws(() => serializeAgentBenchmarkReview({
    ...review,
    runKey: 'different-suite:different-model:2026-12-25T12:00:00.000Z',
  }, run), /run key does not match/);
  assert.throws(() => serializeAgentBenchmarkReview({
    ...review,
    humanReview: false as true,
  }, run), /human-review marker is invalid/);
});


test('human benchmark review import rejects unknown envelope and review fields', () => {
  const review = createAgentBenchmarkReview(validReview, run);
  const serialized = JSON.parse(serializeAgentBenchmarkReview(review, run)) as {
    schemaVersion: number; review: Record<string, unknown>; integrity: { algorithm: string; digest: string };
  };
  const extraEnvelope = { ...serialized, unexpected: true };
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify(extraEnvelope), run), /unsupported fields/);
  const extraReview = { ...serialized, review: { ...serialized.review, unexpected: true } };
  assert.throws(() => parseAgentBenchmarkReview(JSON.stringify(extraReview), run), /unsupported fields/);
});
