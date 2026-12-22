import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_ROLES } from '../src/shared/warpTypes';
import { AGENT_SYSTEM_TEMPLATES } from '../server/agentMemory';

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
