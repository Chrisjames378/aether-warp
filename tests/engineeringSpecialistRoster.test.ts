import assert from 'node:assert/strict';
import testCase from 'node:test';
import { AGENT_ROLE_METADATA, AGENT_ROLES } from '../src/shared/warpTypes';
import { AGENT_SYSTEM_TEMPLATES, AGENT_TOOL_ALLOWLISTS } from '../server/agentMemory';

const newSpecialists = [
  'Cryobiology Research',
  'Organ Preservation Engineer',
  'Rewarming Systems Engineer',
  'Radiation Biology Specialist',
  'Life Support Reliability Engineer',
  'Cryosleep Red-Team',
  'Orbital Mechanics Specialist',
  'Propulsion & Fuel Analyst',
  'Spacecraft Systems Integrator',
  'CAD Manufacturing Engineer',
] as const;

testCase('every new spacecraft and cryosleep specialist is registered with metadata, prompt and scoped tools', () => {
  for (const role of newSpecialists) {
    assert.ok(AGENT_ROLES.includes(role), role + ' is in the agent roster');
    assert.ok(AGENT_ROLE_METADATA[role].specialty.length > 10, role + ' has a specialty');
    assert.ok(AGENT_ROLE_METADATA[role].defaultPrompt.length > 20, role + ' has a default task');
    assert.ok(AGENT_SYSTEM_TEMPLATES[role].length > 50, role + ' has a system prompt');
    assert.ok(Array.isArray(AGENT_TOOL_ALLOWLISTS[role]), role + ' has a tool allowlist');
    assert.ok(AGENT_TOOL_ALLOWLISTS[role].length > 0, role + ' has scoped tools');
  }
});

testCase('cryosleep red-team is explicitly instructed to challenge unsupported success claims', () => {
  assert.match(AGENT_SYSTEM_TEMPLATES['Cryosleep Red-Team'], /falsify/i);
  assert.match(AGENT_SYSTEM_TEMPLATES['Cryosleep Red-Team'], /aspirational 100% target/i);
});

testCase('new agent roles are unique and registered exactly once', () => {
  assert.equal(new Set(AGENT_ROLES).size, AGENT_ROLES.length);
  for (const role of newSpecialists) {
    assert.equal(AGENT_ROLES.filter((candidate) => candidate === role).length, 1);
  }
});
