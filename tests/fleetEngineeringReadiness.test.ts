import test from 'node:test';
import assert from 'node:assert/strict';
import { AEGIS_YARD_FLEET } from '../src/shared/aegisYardFleet';
import { assessFleetVesselReadiness, buildUnifiedFleetReadinessRegister } from '../src/shared/fleetEngineeringReadiness';

test('unified fleet register exposes evidence gaps for all six Aegis-Yard vessels without inflating readiness', () => {
  const register = buildUnifiedFleetReadinessRegister();
  assert.equal(register.vesselCount, 6);
  assert.equal(register.status, 'EVIDENCE_GAP_REGISTER_NOT_DESIGN_APPROVAL');
  assert.equal(register.totalEvidenceDomains, 14);
  assert.equal(register.populatedDomainCount, 24);
  assert.equal(register.missingDomainCount, 60);
  assert.ok(register.vessels.every((vessel) => vessel.overallStatus === 'conceptual-record-only'));
  assert.ok(register.vessels.every((vessel) => vessel.populatedDomains === 4));
  assert.ok(register.vessels.every((vessel) => vessel.missingDomains === 10));
  assert.ok(register.vessels.every((vessel) => vessel.warnings.some((warning) => /remain hypotheses/i.test(warning))));
  assert.match(register.interpretation, /No readiness percentage/);
});

test('fleet gap register explicitly lists CAD, propulsion, power, thermal, life-support and verification evidence', () => {
  const assessment = assessFleetVesselReadiness(AEGIS_YARD_FLEET[0]);
  const domains = assessment.domains.map((domain) => domain.domain);
  for (const required of ['cad-revision', 'propulsion', 'electrical-power', 'thermal-control', 'life-support', 'verification']) {
    assert.ok(domains.includes(required as typeof domains[number]));
    assert.equal(assessment.domains.find((domain) => domain.domain === required)?.status, 'not-provided');
  }
  assert.ok(assessment.domains.find((domain) => domain.domain === 'geometry')?.requiredEvidence.some((item) => /coordinate frame/i.test(item)));
});

test('invalid fleet records are flagged instead of receiving a partial readiness assessment', () => {
  const invalid = {
    ...AEGIS_YARD_FLEET[0],
    dimensionsM: { length: Number.NaN, beam: 1, height: 1 },
    massKg: 10,
  };
  const assessment = assessFleetVesselReadiness(invalid);
  assert.equal(assessment.overallStatus, 'invalid-record');
  assert.equal(assessment.domains.find((domain) => domain.domain === 'geometry')?.status, 'not-provided');
  assert.equal(assessment.domains.find((domain) => domain.domain === 'mass')?.status, 'not-provided');
});
