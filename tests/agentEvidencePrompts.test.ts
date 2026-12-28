import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_ROLES } from '../src/shared/warpTypes';
import { AGENT_SYSTEM_TEMPLATES, buildAgentToolContext } from '../server/agentMemory';

test('every specialist has an evidence-first system instruction', () => {
  for (const role of AGENT_ROLES) {
    const prompt = AGENT_SYSTEM_TEMPLATES[role];
    assert.ok(prompt, `Missing system instruction for ${role}`);
    assert.match(prompt, /evidence|assumptions|uncertainty|validated|unproven|requirements|data|speculative|constraints/i);
  }
});

test('specialist prompts do not direct agents to assert speculative hardware as fact', () => {
  assert.match(AGENT_SYSTEM_TEMPLATES['Propulsion Physicist'], /not.*experimentally validated/i);
  assert.match(AGENT_SYSTEM_TEMPLATES['Red-Team Critic'], /falsifying evidence/i);
  assert.match(AGENT_SYSTEM_TEMPLATES['Fleet Safety Officer'], /only when evidence/i);
});

test('agent context includes the canonical fleet registry and labels unknowns', () => {
  const context = buildAgentToolContext({
    role: 'Mission Planner',
    warpFactor: 1,
    distanceLy: 4.24,
    spacecraftConfig: { crewCount: 0, seedShipMassKg: 42_800, shieldThicknessCm: 10 },
    dossier: { propulsion: 'conceptual', spacesuit: 'TBD', colony_payload: 'TBD', communications: 'TBD' },
  });
  assert.match(context, /Fleet registry — conceptual data, not a certified design/);
  assert.match(context, /warp: AETHER-WARP; mission=Interstellar R&D; basis=source-derived; evidence=hypothesis/);
  assert.match(context, /mass=NOT DEFINED/);
  assert.match(context, /4\.8 GW \(Stated concept parameter only; not independently validated\)/);
  assert.match(context, /Heavy Interstellar Carrier/);
  assert.match(context, /speed=NOT ESTIMATED/);
  assert.match(context, /performanceBasis=No physically validated cruise speed/);
  assert.match(context, /planning range only/);
});
