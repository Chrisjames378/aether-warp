import assert from 'node:assert/strict';
import testCase from 'node:test';
import { createCryosleepResearchBrief, CRYOSLEEP_RESEARCH_WORKSTREAMS } from '../src/shared/cryosleepResearchFramework';

testCase('cryosleep roadmap explicitly distinguishes research maturity from human capability', () => {
  const brief = createCryosleepResearchBrief();
  assert.equal(brief.humanCryosleepStatus, 'not-demonstrated');
  assert.equal(brief.evidenceClass, 'research-roadmap-not-clinical-guidance');
  assert.equal(brief.workstreams.length, 8);
  assert.ok(CRYOSLEEP_RESEARCH_WORKSTREAMS.some((item) => item.maturity === 'unsolved-human-application'));
  assert.match(brief.decisionRule, /must not convert an aspirational 100% target.*or present an unvalidated intervention as safe/);
  assert.match(brief.successMetric, /100% traceability and review coverage/);
  assert.match(brief.successMetric, /not a 100% probability/);
});
