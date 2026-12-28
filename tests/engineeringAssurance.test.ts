import test from 'node:test';
import assert from 'node:assert/strict';
import { propagatePerturbedOrbit, compareOrbitTimeSteps } from '../src/shared/perturbedOrbit';
import {
  calculateMassBudget,
  calculatePowerBudget,
  calculatePropulsionBudget,
  calculateRadiatorArea,
  calculateRadioLinkBudget,
} from '../src/shared/spacecraftSystemsBudgets';
import { calculateSpacecraftBudgetSensitivity } from '../src/shared/spacecraftBudgetSensitivity';
import { assessCadManufacturability } from '../src/shared/cadManufacturingReview';
import { assessCryosleepWorkstreamReview, assessCryosleepProgrammeCoverage } from '../src/shared/cryosleepEvidenceReview';
import type { EvidenceSourceRecord } from '../src/shared/scienceEvidenceLedger';

const earth = {
  positionM: [7_000_000, 0, 0] as [number, number, number],
  velocityMps: [0, 7_546.05329, 0] as [number, number, number],
  gravitationalParameterM3ps2: 3.986004418e14,
  primaryBodyRadiusM: 6_371_000,
  durationS: 5_400,
  timeStepS: 30,
};

test('J2 propagation applies the primary oblateness perturbation', () => {
  const plain = propagatePerturbedOrbit(earth);
  const j2 = propagatePerturbedOrbit({ ...earth, primaryJ2: 1.08262668e-3 });
  assert.equal(j2.forceModel, 'two-body+j2');
  assert.equal(j2.perturbationContributions.j2Enabled, true);
  assert.ok(Math.hypot(
    plain.states.at(-1)!.positionM[0] - j2.states.at(-1)!.positionM[0],
    plain.states.at(-1)!.positionM[1] - j2.states.at(-1)!.positionM[1],
    plain.states.at(-1)!.positionM[2] - j2.states.at(-1)!.positionM[2],
  ) > 0);
});

test('third-body perturbation uses differential acceleration and declares fixed ephemeris assumption', () => {
  const result = propagatePerturbedOrbit({
    ...earth,
    thirdBody: {
      gravitationalParameterM3ps2: 1.32712440018e20,
      positionFromPrimaryM: [149_597_870_700, 0, 0],
    },
  });
  assert.equal(result.forceModel, 'two-body+third-body');
  assert.equal(result.perturbationContributions.thirdBodyPositionAssumedFixed, true);
  assert.ok(result.assumptions.some((item) => item.includes('fixed during the run')));
});

test('combined perturbations and time-step comparison report model sensitivity', () => {
  const input = { ...earth, primaryJ2: 1.08262668e-3 };
  const result = propagatePerturbedOrbit({
    ...input,
    thirdBody: {
      gravitationalParameterM3ps2: 1.32712440018e20,
      positionFromPrimaryM: [149_597_870_700, 0, 0],
    },
  });
  assert.equal(result.forceModel, 'two-body+j2+third-body');
  const comparison = compareOrbitTimeSteps(input, 60, 30);
  assert.ok(comparison.positionDifferenceM >= 0);
  assert.ok(comparison.interpretation.includes('independent validated propagator'));
});

test('perturbed orbit catches a primary-body crossing inside an RK4 step', () => {
  const result = propagatePerturbedOrbit({
    ...earth,
    positionM: [7_000_000, 0, 0],
    velocityMps: [-20_000, 0, 0],
    durationS: 60,
    timeStepS: 60,
  });
  assert.equal(result.status, 'impact');
  assert.ok(result.terminationReason?.includes('RK4 stage'));
  assert.ok(result.states.every((state) => state.radiusM > earth.primaryBodyRadiusM));
});

test('perturbed propagation rejects invalid J2, third-body data and computational loads', () => {
  assert.throws(() => propagatePerturbedOrbit({ ...earth, primaryJ2: 4 }), /J2/);
  assert.throws(() => propagatePerturbedOrbit({
    ...earth,
    thirdBody: { gravitationalParameterM3ps2: 0, positionFromPrimaryM: [1, 0, 0] },
  }), /Third-body/);
  assert.throws(() => propagatePerturbedOrbit({ ...earth, timeStepS: 0.01 }), /50,000-step/);
});


test('spacecraft budget sensitivity returns bounded deterministic adverse and favourable cases', () => {
  const result = calculateSpacecraftBudgetSensitivity({
    mass: {
      structureKg: 1000, propulsionDryKg: 500, propellantKg: 2000,
      powerKg: 200, thermalKg: 100, avionicsKg: 80, lifeSupportKg: 120,
      payloadKg: 300, crewKg: 500, reserveFraction: 0.1,
    },
    propulsion: { specificImpulseS: 300, thrustN: 20_000 },
    power: {
      generationW: 5_000, reserveFraction: 0.2,
      loads: [{ id: 'avionics', name: 'Avionics', peakW: 800, dutyCycle: 1 }],
    },
    radiator: {
      rejectedHeatW: 10_000, emissivity: 0.9, radiatorTemperatureK: 350,
      sinkTemperatureK: 3, viewFactor: 0.8,
    },
    radio: {
      frequencyHz: 8.4e9, rangeM: 1e9, transmitPowerW: 20,
      transmitGainDbi: 40, receiveGainDbi: 45, systemLossDb: 3,
      bandwidthHz: 1e6, noiseFigureDb: 2, requiredSnrDb: 10,
    },
    variationFraction: 0.1,
  });
  assert.equal(result.variationFraction, 0.1);
  assert.ok(result.mass.dryMassKg.low < result.mass.dryMassKg.nominal);
  assert.ok(result.mass.dryMassKg.high > result.mass.dryMassKg.nominal);
  assert.ok(result.propulsion.idealDeltaVKmps.low < result.propulsion.idealDeltaVKmps.nominal);
  assert.ok(result.power.averageMarginW.low < result.power.averageMarginW.nominal);
  assert.ok(result.radiator.requiredAreaM2.low < result.radiator.requiredAreaM2.nominal);
  assert.ok(result.radio.linkMarginDb.low < result.radio.linkMarginDb.nominal);
  assert.match(result.interpretation, /not statistical confidence bounds/);
  assert.throws(() => calculateSpacecraftBudgetSensitivity({
    mass: {
      structureKg: 1, propulsionDryKg: 1, propellantKg: 1, powerKg: 1,
      thermalKg: 1, avionicsKg: 1, lifeSupportKg: 1, payloadKg: 1, crewKg: 1,
      reserveFraction: 0,
    },
    propulsion: { specificImpulseS: 300, thrustN: 1 },
    power: { generationW: 1, reserveFraction: 0, loads: [{ id: 'x', name: 'x', peakW: 1, dutyCycle: 1 }] },
    radiator: { rejectedHeatW: 1, emissivity: 0.9, radiatorTemperatureK: 350, sinkTemperatureK: 3, viewFactor: 1 },
    radio: { frequencyHz: 1e9, rangeM: 1e6, transmitPowerW: 1, transmitGainDbi: 0, receiveGainDbi: 0, systemLossDb: 0, bandwidthHz: 1e3, noiseFigureDb: 0, requiredSnrDb: 0 },
    variationFraction: 0.21,
  }), /between 0 and 0.2/);
});

test('mass and propulsion budgets close from explicit inputs', () => {
  const mass = calculateMassBudget({
    structureKg: 1000, propulsionDryKg: 500, propellantKg: 2000,
    powerKg: 200, thermalKg: 100, avionicsKg: 80, lifeSupportKg: 120,
    payloadKg: 300, crewKg: 500, reserveFraction: 0.1,
  });
  assert.equal(mass.dryMassKg, 2800);
  assert.equal(mass.wetMassKg, 4800);
  assert.equal(mass.planningMassWithReserveKg, 5280);

  const propulsion = calculatePropulsionBudget({
    dryMassKg: 2800, payloadMassKg: 0, propellantMassKg: 2000,
    specificImpulseS: 300, thrustN: 20_000,
  });
  assert.ok(propulsion.idealDeltaVMps > 0);
  assert.ok(propulsion.idealBurnDurationS > 0);
});

test('power budget identifies an average load deficit and rejects invalid duty cycles', () => {
  const budget = calculatePowerBudget({
    generationW: 1000,
    reserveFraction: 0.2,
    loads: [{ id: 'avionics', name: 'Avionics', peakW: 800, dutyCycle: 1 }, { id: 'radio', name: 'Radio', peakW: 500, dutyCycle: 0.5 }],
  });
  assert.equal(budget.averageStatus, 'deficit');
  assert.equal(budget.averageLoadW, 1050);
  assert.throws(() => calculatePowerBudget({
    generationW: 1000, reserveFraction: 0,
    loads: [{ id: 'bad', name: 'Bad', peakW: 1, dutyCycle: 1.5 }],
  }), /duty cycle/);
});

test('radiator area and RF link budget calculate physically dimensioned first-pass results', () => {
  const radiator = calculateRadiatorArea({
    rejectedHeatW: 10_000, emissivity: 0.9, radiatorTemperatureK: 350,
    sinkTemperatureK: 3, viewFactor: 0.8,
  });
  assert.ok(radiator.requiredAreaM2 > 0);
  assert.throws(() => calculateRadiatorArea({
    rejectedHeatW: 100, emissivity: 0.9, radiatorTemperatureK: 3,
    sinkTemperatureK: 300, viewFactor: 1,
  }), /exceed sink/);

  const link = calculateRadioLinkBudget({
    frequencyHz: 8.4e9, rangeM: 1e9, transmitPowerW: 20,
    transmitGainDbi: 40, receiveGainDbi: 45, systemLossDb: 3,
    bandwidthHz: 1e6, noiseFigureDb: 2, requiredSnrDb: 10,
  });
  assert.ok(Number.isFinite(link.freeSpacePathLossDb));
  assert.ok(Number.isFinite(link.linkMarginDb));
});

const hash = 'a'.repeat(64);
const cadInput = {
  modelSha256: hash,
  process: 'cnc-machining' as const,
  materialSpecification: 'ASTM example material specification - confirm exact grade',
  minimumWallThicknessMm: 2,
  minimumFeatureSizeMm: 1,
  minimumInternalRadiusMm: 1,
  toleranceMm: 0.1,
  maximumPartEnvelopeMm: [100, 100, 100] as [number, number, number],
  estimatedPartMassKg: 3,
  inspectionMethod: 'CMM plus drawing-defined NDT where applicable',
  criticalInterfacesDefined: true,
  loadCasesLinked: true,
  materialAllowablesLinked: true,
  processQualificationLinked: true,
};

test('CAD manufacturability review is bound to exact model hash and explicit evidence inputs', () => {
  assert.equal(assessCadManufacturability(cadInput).status, 'ready-for-independent-review');
  const missing = assessCadManufacturability({ ...cadInput, materialAllowablesLinked: false });
  assert.equal(missing.status, 'blocked');
  assert.ok(missing.findings.some((item) => item.id === 'structural-evidence'));
  assert.equal(assessCadManufacturability({ ...cadInput, modelSha256: 'bad' }).status, 'blocked');
});

const sources: EvidenceSourceRecord[] = [
  {
    id: 'S1', title: 'Study one', organisationOrAuthors: 'Independent lab A',
    url: 'https://example.org/study-1', retrievedAt: '2026-12-28', evidenceType: 'primary-study',
    peerReviewed: true, methods: 'Controlled study', populationOrSystem: 'Life support component',
    limitations: ['Ground test only'], status: 'active',
  },
  {
    id: 'S2', title: 'Study two', organisationOrAuthors: 'Independent lab B',
    url: 'https://example.org/study-2', retrievedAt: '2026-12-28', evidenceType: 'technical-report',
    peerReviewed: false, methods: 'Fault injection', populationOrSystem: 'Life support subsystem',
    limitations: ['Limited duration'], status: 'active',
  },
];

test('cryosleep research map requires multiple sources, independent reviewers and complete criteria', () => {
  const review = {
    workstreamId: 'life-support',
    reviewedCriteria: [
      'Redundant sensor architecture',
      'Fault-injection tests',
      'Power-loss and recovery analysis',
    ],
    evidenceSourceIds: ['S1', 'S2'],
    independentReviewerIds: ['reviewer-a', 'reviewer-b'],
    unresolvedContradictions: 0,
    limitationsAndNegativeFindings: ['No human cryosleep evidence exists.'],
    reviewDate: '2026-12-28',
  };
  assert.equal(assessCryosleepWorkstreamReview(review, sources).status, 'research-map-reviewed');
  assert.equal(assessCryosleepWorkstreamReview({ ...review, independentReviewerIds: ['reviewer-a'] }, sources).status, 'independent-review-required');
  const programme = assessCryosleepProgrammeCoverage([review], sources);
  assert.equal(programme.reviewedWorkstreams, 1);
  assert.equal(programme.totalWorkstreams, 8);
  assert.equal(programme.humanCryosleepStatus, 'not-demonstrated');
});

test('cryosleep evidence review rejects unknown workstreams and invalid review dates', () => {
  assert.throws(() => assessCryosleepWorkstreamReview({
    workstreamId: 'unknown', reviewedCriteria: [], evidenceSourceIds: [],
    independentReviewerIds: [], unresolvedContradictions: 0,
    limitationsAndNegativeFindings: [], reviewDate: '2026-12-28',
  }, sources), /Unknown/);
  assert.throws(() => assessCryosleepWorkstreamReview({
    workstreamId: 'life-support', reviewedCriteria: [], evidenceSourceIds: [],
    independentReviewerIds: [], unresolvedContradictions: 0,
    limitationsAndNegativeFindings: [], reviewDate: 'yesterday',
  }, sources), /Review date/);
});
