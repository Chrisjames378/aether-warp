import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_ROLES,
  type AgentRole,
  type HybridModelId,
  type HybridStrategy,
} from '../src/shared/warpTypes';
import { STRATEGY_AGENT_PRESETS, VALID_HYBRID_MODEL_IDS } from '../server/hybridRouter';
import { migratePersistedAgentModelMap, type AgentModelMap } from '../server/modelRegistryMigration';

const makeMap = (modelId: HybridModelId): AgentModelMap =>
  Object.fromEntries(AGENT_ROLES.map((role) => [role, modelId])) as AgentModelMap;

test('non-custom saved preset replaces known legacy model defaults with current role assignments', () => {
  const roles: AgentRole[] = ['Mission Planner', 'Propulsion Physicist', 'Fleet Safety Officer'];
  const legacy = {
    'Mission Planner': 'openai-gpt-4o-mini',
    'Propulsion Physicist': 'openai-o3-mini',
    'Fleet Safety Officer': 'openai-gpt-4o',
  };
  const result = migratePersistedAgentModelMap(
    'balanced',
    legacy,
    STRATEGY_AGENT_PRESETS.balanced,
    VALID_HYBRID_MODEL_IDS,
  );

  for (const role of roles) {
    assert.equal(result[role], STRATEGY_AGENT_PRESETS.balanced[role]);
    assert.ok(result[role].startsWith('openai-gpt-6'));
  }
});

test('custom strategy preserves intentional legacy and current model selections', () => {
  const defaults = makeMap('openai-gpt-6.2-sol');
  const stored = {
    'Mission Planner': 'openai-gpt-4o-mini',
    'Propulsion Physicist': 'openai-gpt-6.3-astra',
  };
  const result = migratePersistedAgentModelMap(
    'custom',
    stored,
    defaults,
    VALID_HYBRID_MODEL_IDS,
  );

  assert.equal(result['Mission Planner'], 'openai-gpt-4o-mini');
  assert.equal(result['Propulsion Physicist'], 'openai-gpt-6.3-astra');
  assert.equal(result.Director, defaults.Director);
});

test('non-custom strategy keeps valid intentional overrides outside the legacy preset list', () => {
  const customOverride: HybridModelId = 'gemini-3.1-flash-lite';
  const stored = { 'Interstellar Diplomat': customOverride };
  const result = migratePersistedAgentModelMap(
    'balanced',
    stored,
    STRATEGY_AGENT_PRESETS.balanced,
    VALID_HYBRID_MODEL_IDS,
  );

  assert.equal(result['Interstellar Diplomat'], customOverride);
  assert.equal(result['Propulsion Physicist'], STRATEGY_AGENT_PRESETS.balanced['Propulsion Physicist']);
});

test('invalid stored identifiers fall back to the current preset instead of persisting', () => {
  const defaults = makeMap('openai-gpt-6.2-sol');
  const stored = {
    'Mission Planner': 'made-up-model-id',
    'Propulsion Physicist': 'openai-gpt-4o-mini',
  };
  const result = migratePersistedAgentModelMap(
    'balanced' as HybridStrategy,
    stored,
    defaults,
    VALID_HYBRID_MODEL_IDS,
  );

  assert.equal(result['Mission Planner'], defaults['Mission Planner']);
  assert.equal(result['Propulsion Physicist'], defaults['Propulsion Physicist']);
});
