import type { AgentRole, HybridModelId, HybridStrategy } from '../src/shared/warpTypes';

export type AgentModelMap = Record<AgentRole, HybridModelId>;

const LEGACY_DEFAULT_MODELS = new Set([
  'openai-gpt-4o-mini',
  'openai-gpt-4.1-mini',
  'openai-gpt-4o',
  'openai-o3-mini',
]);

/**
 * Upgrade saved preset defaults to the current model map without overwriting
 * valid deliberate overrides. Custom strategy maps retain their chosen legacy
 * model IDs until the operator changes them.
 */
export function migratePersistedAgentModelMap(
  strategy: HybridStrategy,
  storedModelMap: Partial<Record<AgentRole, string>> | undefined,
  currentPreset: AgentModelMap,
  validModelIds: readonly HybridModelId[],
): AgentModelMap {
  const valid = new Set<string>(validModelIds);
  const migrated = { ...currentPreset };

  for (const role of Object.keys(currentPreset) as AgentRole[]) {
    const candidate = storedModelMap?.[role];
    if (typeof candidate !== 'string' || !valid.has(candidate)) continue;

    if (strategy !== 'custom' && LEGACY_DEFAULT_MODELS.has(candidate)) {
      // Known historical preset choice: update to the current policy.
      migrated[role] = currentPreset[role];
      continue;
    }

    // Preserve deliberate, valid overrides and all custom strategy choices.
    migrated[role] = candidate as HybridModelId;
  }

  return migrated;
}
