import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENT_ROLE_METADATA, AGENT_ROLES, STAR_SYSTEMS } from '../src/shared/warpTypes';
import {
  isModelConfiguredInEnv,
  isSafeProviderUrl,
  MODEL_PROVIDER_CONFIG,
  readValidEnvSecret,
} from '../server/providerConfig';
import {
  executeWithResilience,
  providerResilience,
  ProviderResilienceRegistry,
} from '../server/resilience';
import {
  AGENT_SYSTEM_TEMPLATES,
  AGENT_TOOL_ALLOWLISTS,
  agentMemory,
  AgentMemoryStore,
  buildAgentToolContext,
} from '../server/agentMemory';
import {
  BASE_MODEL_CATALOG,
  buildFleetDeployReport,
  getAvailableHybridModels,
  invokeSingleModel,
  resetProviderCircuits,
  runAgentEnsemble,
  STRATEGY_AGENT_PRESETS,
  VALID_HYBRID_MODEL_IDS,
} from '../server/hybridRouter';
import { streamSingleModel } from '../server/modelStream';
import { isAllowedPublicWebhookUrl } from '../server/webhookSecurity';
import {
  computeClientTelemetry,
  computeMultiLegRoutePlan,
  computeOptimalWarpEnvelope,
  computeThermalCostHeatmap,
  computeTrajectoryProfile,
  kmToLightYears,
  milesToLightYears,
} from '../src/utils/warpPhysics';

test('providerConfig validates URLs and filters placeholder secrets', () => {
  assert.equal(isSafeProviderUrl('http://127.0.0.1:11434'), true);
  assert.equal(isSafeProviderUrl('https://ollama.example.com'), true);
  assert.equal(isSafeProviderUrl('ftp://bad.host'), false);
  assert.equal(isSafeProviderUrl('not-a-url'), false);

  const prev = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'MY_OPENAI_API_KEY';
  assert.equal(readValidEnvSecret('OPENAI_API_KEY'), null);
  assert.equal(isModelConfiguredInEnv('openai-gpt-4o-mini'), false);

  process.env.OPENAI_API_KEY = 'sk-test-placeholder-check';
  assert.equal(readValidEnvSecret('OPENAI_API_KEY'), 'sk-test-placeholder-check');
  assert.equal(isModelConfiguredInEnv('openai-gpt-4o-mini'), true);

  if (prev === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = prev;

  assert.equal(isModelConfiguredInEnv('local-echo'), true);
  assert.equal(isModelConfiguredInEnv('mock-reasoner'), true);
});

test('resilience circuit breaker opens after threshold, fails fast, and resets to half-open', async () => {
  const reg = new ProviderResilienceRegistry({ failureThreshold: 2, cooldownMs: 500 });
  assert.equal(reg.canExecute('TestProvider', 1000), true);

  await assert.rejects(
    executeWithResilience(
      'TestProvider',
      async () => {
        const err = new Error('Forbidden') as Error & { statusCode: number };
        err.statusCode = 403;
        throw err;
      },
      { registry: reg, maxRetries: 1, baseDelayMs: 5 },
    ),
  );
  assert.equal(reg.getSnapshot('TestProvider', 1000).state, 'closed');

  reg.recordFailure('TestProvider', 'timeout', 1000);
  assert.equal(reg.getSnapshot('TestProvider', 1000).state, 'open');
  assert.equal(reg.canExecute('TestProvider', 1200), false);

  // Cooldown expires -> half-open -> success closes circuit
  assert.equal(reg.canExecute('TestProvider', 1600), true);
  assert.equal(reg.getSnapshot('TestProvider', 1600).state, 'half-open');
  reg.recordSuccess('TestProvider');
  assert.equal(reg.getSnapshot('TestProvider', 1600).state, 'closed');
});

test('agentMemory stores bounded history and formats tool contexts', () => {
  const mem = new AgentMemoryStore();
  for (let i = 0; i < 20; i++) {
    mem.record('Director', `Finding #${i}`, 'openai-gpt-4o-mini');
  }
  assert.equal(mem.depth('Director'), 12);
  assert.equal(mem.recall('Director', 2).length, 2);

  const ctx = buildAgentToolContext({
    role: 'Propulsion Physicist',
    warpFactor: 10,
    distanceLy: 4.24,
    spacecraftConfig: { crewCount: 6, seedShipMassKg: 42800, shieldThicknessCm: 12 },
    dossier: {
      propulsion: 'Lentz soliton',
      spacesuit: 'MCP 29.6kPa',
      colony_payload: 'Seed ship',
      communications: '1550nm laser',
    },
  });
  assert.match(ctx, /physics_solver/);
  assert.match(ctx, /envelope_optimizer/);
});

test('model registry includes GPT-6 plus xAI, Cohere, Together AI, and offline channels', () => {
  assert.equal(BASE_MODEL_CATALOG.length, VALID_HYBRID_MODEL_IDS.length);
  const catalogIds = BASE_MODEL_CATALOG.map((m) => m.id);
  for (const id of VALID_HYBRID_MODEL_IDS) {
    assert.ok(catalogIds.includes(id), `Catalog missing ${id}`);
    assert.ok(MODEL_PROVIDER_CONFIG[id], `providerConfig missing ${id}`);
  }
  assert.ok(VALID_HYBRID_MODEL_IDS.includes('xai-grok-3-mini'));
  assert.ok(VALID_HYBRID_MODEL_IDS.includes('cohere-command-r-plus'));
  assert.ok(VALID_HYBRID_MODEL_IDS.includes('together-mixtral-8x22b'));
  assert.ok(VALID_HYBRID_MODEL_IDS.includes('local-echo'));
  assert.ok(VALID_HYBRID_MODEL_IDS.includes('mock-reasoner'));
});

test('newAgents roster defines all 13 specialist roles across 3 presets with templates and tools', () => {
  assert.equal(AGENT_ROLES.length, 13);
  for (const role of AGENT_ROLES) {
    assert.ok(AGENT_SYSTEM_TEMPLATES[role], `Missing template for ${role}`);
    assert.ok(AGENT_TOOL_ALLOWLISTS[role]?.length > 0, `Missing tools for ${role}`);
    for (const presetName of ['eco', 'balanced', 'rigor'] as const) {
      const assigned = STRATEGY_AGENT_PRESETS[presetName][role];
      assert.ok(
        VALID_HYBRID_MODEL_IDS.includes(assigned),
        `Invalid preset model ${assigned} for ${presetName}.${role}`,
      );
    }
  }
});

test('offline diagnostic channels respond at zero cost and fleet boot report covers all registered models and 13 agents', async () => {
  const echoRes = await invokeSingleModel(
    'local-echo',
    'Verify Lentz metric soliton telemetry',
    'Diagnostic check',
  );
  assert.equal(echoRes.costUsd, 0);
  assert.equal(echoRes.provider, 'Local Diagnostic');
  assert.match(echoRes.text, /Diagnostic Loopback/);

  const mockRes = await invokeSingleModel(
    'mock-reasoner',
    'Evaluate safety verdict',
    'Return JSON verdict',
  );
  assert.equal(mockRes.costUsd, 0);
  const parsed = JSON.parse(mockRes.text) as {
    approved: boolean;
    risk_level: string;
    note: string;
  };
  assert.equal(parsed.approved, false);
  assert.equal(parsed.risk_level, 'HIGH');
  assert.match(parsed.note, /NOT VERIFIED/i);

  const avail = await getAvailableHybridModels();
  assert.equal(avail.length, BASE_MODEL_CATALOG.length);

  const report = await buildFleetDeployReport(STRATEGY_AGENT_PRESETS.balanced);
  assert.equal(report.modelsRegistered, BASE_MODEL_CATALOG.length);
  assert.equal(report.agentsRegistered, 13);
  assert.equal(report.offlineChannelsCount, 2);
});

test('ensemble consensus falls back gracefully when offline fallback enabled and verifier wins on divergence', async () => {
  const res = await runAgentEnsemble({
    role: 'Propulsion Physicist',
    prompt: 'Audit Hawking flux margin',
    primaryModel: 'local-echo',
    verifierModel: 'mock-reasoner',
    divergenceTolerance: 0,
    allowOfflineFallback: true,
  });
  assert.equal(res.diverged, true);
  assert.equal(res.winner, 'verifier');
  assert.equal(res.totalCostUsd, 0);
});

test('physics optimal envelope solver reliably achieves 100% Sim Integrity for any star distance', () => {
  for (const dist of [4.24, 40.0, 1206, 2537000]) {
    const opt = computeOptimalWarpEnvelope(dist);
    assert.equal(
      opt.projectedSimConfidencePct,
      100,
      `Expected 100% Sim Integrity optimization for distance ${dist} ly`,
    );
    const tel = computeClientTelemetry(
      opt.optimalWarpFactor,
      dist,
      opt.optimalShieldThicknessCm,
    );
    assert.equal(tel.viability.simConfidencePct, 100);
    assert.ok(tel.viability.realWorldFeasibilityPct <= 14.5);
  }
});

test('AGENT_ROLE_METADATA defines valid codes, specialties, and defaultPrompts for all 13 roles', () => {
  const codes = new Set<string>();
  for (const role of AGENT_ROLES) {
    const meta = AGENT_ROLE_METADATA[role];
    assert.ok(meta, `Missing metadata for ${role}`);
    assert.match(meta.code, /^[A-Z]{3}-\d{2}$/);
    assert.ok(!codes.has(meta.code), `Duplicate role code ${meta.code}`);
    codes.add(meta.code);
    assert.ok(meta.specialty.trim().length > 5);
    assert.ok(meta.defaultPrompt.trim().length > 10);
  }
});

test('AgentMemoryStore exports and restores bounded snapshots while filtering invalid entries', () => {
  const src = new AgentMemoryStore();
  for (let i = 0; i < 15; i++) {
    src.record('Quantum Metrologist', `Calibration reading ${i}`, 'local-echo');
  }
  const snapshot = src.exportSnapshot();
  assert.equal(snapshot['Quantum Metrologist']?.length, 12);

  const restored = new AgentMemoryStore();
  restored.importSnapshot({
    ...snapshot,
    'Mission Planner': [
      { timestamp: '2026-01-01T00:00:00.000Z', summary: 'Valid plan', modelId: 'local-echo' },
      { bad: true },
    ],
    UnknownRole: [{ summary: 'Should be ignored' }],
  });

  assert.equal(restored.depth('Quantum Metrologist'), 12);
  assert.equal(restored.depth('Mission Planner'), 1);
  assert.match(restored.recall('Quantum Metrologist', 1)[0].summary, /Calibration reading 14/);
});

test('buildAgentToolContext populates all 9 declared tools including custom shield thickness', () => {
  const baseDossier = {
    propulsion: 'Lentz soliton',
    spacesuit: 'MCP 29.6kPa',
    colony_payload: 'Seed ship',
    communications: '1550nm laser',
  };
  const shared = {
    warpFactor: 10,
    distanceLy: 4.24,
    spacecraftConfig: { crewCount: 6, seedShipMassKg: 42800, shieldThicknessCm: 28 },
    dossier: baseDossier,
    scienceGrounding: {
      arxivTitle: 'Hyperfast Positive Energy Warp Drives',
      arxivSummary: 'Positive-energy soliton warp bubble formulation.',
      arxivUrl: 'https://arxiv.org/abs/2006.07125',
      exoplanetName: 'Proxima Cen b',
      exoplanetDistPc: 1.3,
      exoplanetRadiusRe: 1.07,
      exoplanetTempK: 234,
      fetchedAt: '2026-01-01T00:00:00.000Z',
    },
    dailySpendUsd: 1.25,
    budgetUsd: 5.0,
    autopilot24x7: true,
    totalCyclesCompleted: 4,
    skippedCycleNumbers: [6, 7],
    telemetryHistory: [
      {
        timestamp: '2026-01-01T00:00:00.000Z',
        timeLabel: '00:00',
        warpFactor: 10,
        hawkingBubbleTempK: 21.4,
        exoticFuelMassKg: 0.42,
        simConfidencePct: 92,
      },
    ],
  };

  const plannerCtx = buildAgentToolContext({ role: 'Mission Planner', ...shared });
  assert.match(plannerCtx, /\[Tool:physics_solver\].*shield=28cm/);
  assert.match(plannerCtx, /\[Tool:science_grounding\].*Proxima Cen b/);
  assert.match(plannerCtx, /\[Tool:cycle_scheduler\].*pausedSlots=6,7/);

  const directorCtx = buildAgentToolContext({ role: 'Director', ...shared });
  assert.match(directorCtx, /\[Tool:dossier_lookup\]/);
  assert.match(directorCtx, /\[Tool:budget_guard\].*headroomUSD=\$3\.7500/);

  const criticCtx = buildAgentToolContext({ role: 'Red-Team Critic', ...shared });
  assert.match(criticCtx, /\[Tool:circuit_health\]/);
  assert.match(criticCtx, /\[Tool:envelope_optimizer\]/);

  const metrologistCtx = buildAgentToolContext({ role: 'Quantum Metrologist', ...shared });
  assert.match(metrologistCtx, /\[Tool:telemetry_history\].*samples=1/);

  const cadCtx = buildAgentToolContext({ role: 'Naval CAD', ...shared });
  assert.match(cadCtx, /\[Tool:spacecraft_sizing\].*shield=28cm/);
});

test('resetProviderCircuits resets tripped circuits and buildFleetDeployReport attaches recentMemories', async () => {
  providerResilience.recordFailure('OpenAI', 'rate limit');
  providerResilience.recordFailure('OpenAI', 'rate limit');
  providerResilience.recordFailure('OpenAI', 'rate limit');
  assert.equal(providerResilience.getSnapshot('OpenAI').state, 'open');

  resetProviderCircuits('OpenAI');
  assert.equal(providerResilience.getSnapshot('OpenAI').state, 'closed');

  agentMemory.clear('Materials Scientist');
  agentMemory.record('Materials Scientist', 'HfC 28cm armor verified', 'local-echo');
  const report = await buildFleetDeployReport(STRATEGY_AGENT_PRESETS.balanced);
  const entry = report.agents.find((a) => a.role === 'Materials Scientist');
  assert.ok(entry);
  assert.equal(entry.memoryDepth, 1);
  assert.equal(entry.recentMemories?.[0]?.summary, 'HfC 28cm armor verified');
  agentMemory.clear();
});

test('warpPhysics computes exact km, miles, km/h, mph and 5-phase trajectory waypoints', () => {
  const oneC = computeClientTelemetry(1, 1);
  assert.ok(Math.abs(oneC.apparentSpeedKph - 1_079_252_848.8) < 1);
  assert.ok(Math.abs(oneC.apparentSpeedMph - 670_616_629.38) < 1);
  assert.ok(Math.abs(oneC.distanceKm - 9_460_730_472_580.8) < 100);
  assert.ok(Math.abs(oneC.distanceMiles - 5_878_625_373_183.6) < 100);
  assert.ok(oneC.bowShockFluxWm2 > 0);
  assert.ok(oneC.ismProtonEnergyKev > 0);

  assert.ok(Math.abs(kmToLightYears(oneC.distanceKm) - 1) < 1e-6);
  assert.ok(Math.abs(milesToLightYears(oneC.distanceMiles) - 1) < 1e-6);

  const profile = computeTrajectoryProfile(10, 4.24, 24);
  assert.equal(profile.length, 5);
  assert.equal(profile[0].phaseCode, 'DEP-01');
  assert.equal(profile[4].phaseCode, 'ORB-05');
  assert.equal(profile[4].distanceRemainingKm, 0);
  assert.ok(profile[2].velocityKph > profile[0].velocityKph);
  assert.ok(profile[2].velocityMph > profile[0].velocityMph);
});

test('buildAgentToolContext includes metric and imperial distances/speeds and campaign cost', () => {
  const shared = {
    warpFactor: 10,
    distanceLy: 4.24,
    spacecraftConfig: { crewCount: 6, seedShipMassKg: 42800, shieldThicknessCm: 16 },
    dossier: {
      propulsion: 'Toroid coils active',
      spacesuit: 'MCP 29.6 kPa',
      colony_payload: 'ISRU 42.8t',
      communications: '1550nm PPM',
    },
    scienceGrounding: null,
    dailySpendUsd: 0.5,
    budgetUsd: 5,
    autopilot24x7: true,
    totalCyclesCompleted: 2,
    skippedCycleNumbers: [],
    telemetryHistory: [],
  };
  const physicistCtx = buildAgentToolContext({ role: 'Propulsion Physicist', ...shared });
  assert.match(physicistCtx, /10\.79B km\/h/);
  assert.match(physicistCtx, /6\.71B mph/);
  assert.match(physicistCtx, /40\.11T km/);
  assert.match(physicistCtx, /24\.93T mi/);
  assert.match(physicistCtx, /ismProton=.*keV bowFlux=.*W\/m2/);

  const navalCtx = buildAgentToolContext({ role: 'Naval CAD', ...shared });
  assert.match(navalCtx, /magStandoff=.*T/);
  assert.match(navalCtx, /campaignUSD=\$[\d.]+M/);
});

test('computeThermalCostHeatmap produces 49 cells and rises or holds with thicker shields', () => {
  const cells = computeThermalCostHeatmap(4.24, {
    crewCount: 6,
    seedShipMassKg: 42800,
    shieldThicknessCm: 12,
  });
  assert.equal(cells.length, 49);

  const warp25Thin = cells.find((c) => c.warpFactor === 25 && c.shieldThicknessCm === 4);
  const warp25Thick = cells.find((c) => c.warpFactor === 25 && c.shieldThicknessCm === 40);
  assert.ok(warp25Thin && warp25Thick);
  assert.ok(warp25Thick.simConfidencePct >= warp25Thin.simConfidencePct);
  assert.ok(warp25Thick.launchCampaignCostUsdM > warp25Thin.launchCampaignCostUsdM);
});

test('computeMultiLegRoutePlan accumulates km, miles, launches, USD/NZD cost, and optical relay hop', () => {
  const waypoints = STAR_SYSTEMS.slice(0, 3);
  const plan = computeMultiLegRoutePlan(
    waypoints,
    10,
    { crewCount: 6, seedShipMassKg: 42800, shieldThicknessCm: 16 },
  );
  assert.equal(plan.legs.length, 3);
  const expectedLy = plan.legs.reduce((acc, l) => acc + l.legDistanceLy, 0);
  assert.ok(Math.abs(plan.totalDistanceLy - expectedLy) < 0.05);
  assert.ok(plan.totalDistanceKm > 0);
  assert.ok(plan.totalDistanceMiles > 0);
  assert.ok(plan.totalLaunches >= 3);
  assert.ok(plan.totalCostUsdM > 0);
  assert.ok(plan.totalCostNzdM > plan.totalCostUsdM);
  assert.ok(plan.maxOpticalRelayHopYears > 0);
});

test('streamSingleModel streams progressive chunks from mock-reasoner at $0 cost', async () => {
  const chunks: string[] = [];
  const res = await streamSingleModel(
    'mock-reasoner',
    'Verify Lentz positive-energy bubble stability and thermal shield margin.',
    'Respond cleanly with structured verdict JSON.',
    (delta) => {
      chunks.push(delta);
    },
  );
  assert.equal(res.modelId, 'mock-reasoner');
  assert.equal(res.costUsd, 0);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(''), res.text);
  const parsed = JSON.parse(res.text) as { approved?: boolean; verdict?: string };
  assert.equal(typeof parsed.approved, 'boolean');
});

test('isAllowedPublicWebhookUrl permits public HTTPS hooks and blocks loopback, private, and metadata hosts', () => {
  assert.equal(
    isAllowedPublicWebhookUrl('https://discord.com/api/webhooks/123456/abcdef'),
    true,
  );
  assert.equal(
    isAllowedPublicWebhookUrl('https://hooks.slack.com/services/T000/B000/XXXX'),
    true,
  );
  assert.equal(isAllowedPublicWebhookUrl('http://127.0.0.1:8787/hook'), false);
  assert.equal(isAllowedPublicWebhookUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedPublicWebhookUrl('http://10.0.0.5:8080/webhook'), false);
  assert.equal(isAllowedPublicWebhookUrl('http://localhost:3000/api'), false);
  assert.equal(isAllowedPublicWebhookUrl('ftp://bad.host/hook'), false);
});

