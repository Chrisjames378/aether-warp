import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptAegisYardVessel } from '../src/shared/engineeringWorkspace';
import {
  createEngineeringPlan,
  DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
} from '../src/shared/engineeringPlanning';

const vessel = adaptAegisYardVessel({
  id: 'AV-01',
  designation: 'AV-01',
  name: 'Kestrel',
  dimensionsM: { length: 120, beam: 24, height: 18 },
  mass: { dryTonnes: 100, propellantTonnes: 50, payloadTonnes: 10 },
  crew: 8,
  status: 'Flight Spec',
}, 'hypothesis');

test('shared vessel record creates a sequenced 4D plan with transparent phase boundaries', () => {
  const plan = createEngineeringPlan(vessel);
  assert.equal(plan.vesselId, 'aegis-yard:AV-01');
  assert.equal(plan.phases.length, 5);
  assert.equal(plan.phases[0].startMonth, 0);
  assert.equal(plan.phases[0].endMonth, plan.phases[1].startMonth);
  assert.equal(plan.totalDurationMonths, 31);
  assert.equal(plan.riskAssessment, 'unassessed');
  assert.equal(plan.baseCostUsd, null);
  assert.equal(plan.evidenceClass, 'hypothesis');
});

test('5D costs are calculated only from an explicit positive cost-per-kg assumption', () => {
  const plan = createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    costPerKgUsd: 2_000,
    contingencyPct: 15,
  });
  assert.equal(plan.baseCostUsd, 320_000_000);
  assert.equal(plan.contingencyUsd, 48_000_000);
  assert.equal(plan.totalCostUsd, 368_000_000);
  assert.equal(plan.estimateBasis, 'explicit-user-planning-assumptions');
});

test('invalid contingency, zero phase duration and excessive phase duration are rejected', () => {
  assert.throws(() => createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    contingencyPct: 101,
  }), /Contingency/);
  assert.throws(() => createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    costPerKgUsd: -1,
  }), /Cost per kg/);
  assert.throws(() => createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    costPerKgUsd: Number.NaN,
  }), /Cost per kg/);
  assert.throws(() => createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    phaseDurationsMonths: { ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS.phaseDurationsMonths, design: 0 },
  }), /greater than zero/);
  assert.throws(() => createEngineeringPlan(vessel, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    phaseDurationsMonths: { ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS.phaseDurationsMonths, design: 601 },
  }), /whole number/);
});

test('unknown mass remains unknown and is never converted into a fabricated cost', () => {
  const unknownMass = { ...vessel, massKg: null, massBreakdownKg: null };
  const plan = createEngineeringPlan(unknownMass, {
    ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
    costPerKgUsd: 1_000,
  });
  assert.equal(plan.massKg, null);
  assert.equal(plan.totalCostUsd, null);
});
