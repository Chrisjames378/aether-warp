export const USD_TO_NZD = 1.84;

export interface StarSystem {
  id: string;
  name: string;
  shortName: string;
  distanceLy: number;
  spectralClass: string;
  habitabilityIndex: string;
  exoplanetQueryName: string;
}

export const STAR_SYSTEMS: StarSystem[] = [
  {
    id: 'proxima-b',
    name: 'Proxima Centauri b (4.24 ly)',
    shortName: 'Proxima Centauri b',
    distanceLy: 4.24,
    spectralClass: 'M5.5Ve Red Dwarf',
    habitabilityIndex: '0.87 ESI',
    exoplanetQueryName: 'Proxima Cen b',
  },
  {
    id: 'trappist-1e',
    name: 'TRAPPIST-1e (40.0 ly)',
    shortName: 'TRAPPIST-1e',
    distanceLy: 40.0,
    spectralClass: 'M8V Ultra-cool Dwarf',
    habitabilityIndex: '0.95 ESI',
    exoplanetQueryName: 'TRAPPIST-1 e',
  },
  {
    id: 'kepler-442b',
    name: 'Kepler-442b (1,206 ly)',
    shortName: 'Kepler-442b',
    distanceLy: 1206,
    spectralClass: 'K5V Orange Dwarf',
    habitabilityIndex: '0.84 ESI',
    exoplanetQueryName: 'Kepler-442 b',
  },
  {
    id: 'andromeda-m31',
    name: 'Andromeda Galaxy - M31 (2,537,000 ly)',
    shortName: 'Andromeda Galaxy - M31',
    distanceLy: 2537000,
    spectralClass: 'SA(s)b Spiral Core',
    habitabilityIndex: 'Extragalactic Survey',
    exoplanetQueryName: 'Proxima Cen b',
  },
];

export type HybridStrategy = 'eco' | 'balanced' | 'rigor' | 'custom';

export type HybridModelId =
  | 'openai-gpt-6.3-astra'
  | 'openai-gpt-6.2-sol'
  | 'openai-gpt-6.1-terra'
  | 'openai-gpt-6-luna'
  | 'openai-gpt-4o-mini'
  | 'openai-gpt-4.1-mini'
  | 'openai-gpt-4o'
  | 'openai-o3-mini'
  | 'openrouter-auto'
  | 'groq-llama-3.3-70b'
  | 'groq-deepseek-r1'
  | 'anthropic-claude-haiku'
  | 'anthropic-claude-sonnet'
  | 'deepseek-chat'
  | 'deepseek-reasoner'
  | 'mistral-large'
  | 'xai-grok-3-mini'
  | 'cohere-command-r-plus'
  | 'together-mixtral-8x22b'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.8-flash'
  | 'gemini-4-hydrogen-low'
  | 'gemini-4-hydrogen-medium'
  | 'gemini-4-hydrogen-high'
  | 'gemini-4-hydrogen-xhigh'
  | 'gemini-4-neon'
  | 'gemini-helium'
  | 'gemini-4-carbon'
  | 'gemini-4-argon'
  | 'ollama-local'
  | 'local-echo'
  | 'mock-reasoner';

export type HybridProviderName =
  | 'Google Gemini'
  | 'OpenRouter'
  | 'Groq'
  | 'OpenAI'
  | 'Anthropic'
  | 'DeepSeek'
  | 'Mistral'
  | 'xAI'
  | 'Cohere'
  | 'Together AI'
  | 'Local Ollama'
  | 'Local Diagnostic'
  | 'Offline Evaluator';

export type TaskComplexityTier =
  | 'simple'
  | 'standard'
  | 'complex_coding'
  | 'deep_reasoning';

export type AgentRole =
  | 'Mission Planner'
  | 'Director'
  | 'Propulsion Physicist'
  | 'Red-Team Critic'
  | 'Naval CAD'
  | 'Exo-Suit BioMed'
  | 'Astrophysics Nav'
  | 'Colony Robotics'
  | 'Quantum Metrologist'
  | 'Materials Scientist'
  | 'Flight Ops Surgeon'
  | 'Interstellar Diplomat'
  | 'Fleet Safety Officer'
  | 'Cryobiology Research'
  | 'Organ Preservation Engineer'
  | 'Rewarming Systems Engineer'
  | 'Radiation Biology Specialist'
  | 'Life Support Reliability Engineer'
  | 'Cryosleep Red-Team'
  | 'Orbital Mechanics Specialist'
  | 'Propulsion & Fuel Analyst'
  | 'Spacecraft Systems Integrator'
  | 'CAD Manufacturing Engineer';

export const AGENT_ROLES: AgentRole[] = [
  'Mission Planner',
  'Director',
  'Propulsion Physicist',
  'Red-Team Critic',
  'Naval CAD',
  'Exo-Suit BioMed',
  'Astrophysics Nav',
  'Colony Robotics',
  'Quantum Metrologist',
  'Materials Scientist',
  'Flight Ops Surgeon',
  'Interstellar Diplomat',
  'Fleet Safety Officer',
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
];

export const AGENT_ROLE_METADATA: Record<
  AgentRole,
  { code: string; specialty: string; defaultPrompt: string }
> = {
  'Mission Planner': {
    code: 'PLN-01',
    specialty: 'Cycle decomposition & priority sequencing',
    defaultPrompt:
      'Decompose current mission target parameters into a 3-point execution sequence.',
  },
  Director: {
    code: 'DIR-02',
    specialty: 'Cross-team synthesis & budget command',
    defaultPrompt:
      'Synthesize propulsion, thermal, and mass margins into a single operational directive.',
  },
  'Propulsion Physicist': {
    code: 'PHY-03',
    specialty: 'Alcubierre-Lentz PDEs & exotic fuel scaling',
    defaultPrompt:
      'Verify positive-energy soliton stability and 4.8 GW p-B11 fusion drive margin.',
  },
  'Red-Team Critic': {
    code: 'CRT-04',
    specialty: 'Relativistic causality & failure mode audits',
    defaultPrompt:
      'Identify the primary thermal, radiation, or causality failure risk at current warp velocity.',
  },
  'Naval CAD': {
    code: 'CAD-05',
    specialty: '142m titanium spine, toroids & radiators',
    defaultPrompt:
      'Check REBCO toroid stress and Stefan-Boltzmann radiator sizing against current warp load.',
  },
  'Exo-Suit BioMed': {
    code: 'BIO-06',
    specialty: '29.6 kPa MCP suits & BNNT shielding',
    defaultPrompt:
      'Assess GCR/spallation dose margins and MCP suit compression readiness for the target world.',
  },
  'Astrophysics Nav': {
    code: 'NAV-07',
    specialty: 'Terminal deceleration & 1550nm laser comms',
    defaultPrompt:
      'Validate deceleration gamma-burst offset and optical PPM downlink throughput.',
  },
  'Colony Robotics': {
    code: 'ROB-08',
    specialty: 'Von Neumann ISRU seed-ship & scouts',
    defaultPrompt:
      'Verify autonomous ISRU fabrication mass margins and quadruped surface scout readiness.',
  },
  'Quantum Metrologist': {
    code: 'QMT-09',
    specialty: 'Atomic clocks & metric-gradient interferometry',
    defaultPrompt:
      'Define interferometer phase-lock tolerances for peak soliton wall gradient monitoring.',
  },
  'Materials Scientist': {
    code: 'MAT-10',
    specialty: 'HfC nose tiles, REBCO HTS & BNNT composites',
    defaultPrompt:
      'Recommend forward shield thickness and HfC/BNNT composite substitution limits.',
  },
  'Flight Ops Surgeon': {
    code: 'MED-11',
    specialty: 'Crew dosimetry & 1.00g centrifuge health',
    defaultPrompt:
      'Prescribe crew biomedical countermeasures scaled to projected transit years.',
  },
  'Interstellar Diplomat': {
    code: 'DIP-12',
    specialty: 'Pre-contact beacons & COSPAR quarantine',
    defaultPrompt:
      'Specify passive optical beacon framing and planetary protection quarantine criteria.',
  },
  'Fleet Safety Officer': {
    code: 'SAF-13',
    specialty: 'Final go/no-go cycle safety verdict gate',
    defaultPrompt:
      'Evaluate cycle safety margins and return a JSON go/no-go verdict.',
  },
  'Cryobiology Research': {
    code: 'CRY-14',
    specialty: 'Comparative cryobiology evidence synthesis',
    defaultPrompt: 'Map peer-reviewed hibernation biology and preservation evidence; separate adjacent science from demonstrated human capability.',
  },
  'Organ Preservation Engineer': {
    code: 'ORG-15',
    specialty: 'Whole-organ preservation and injury mechanisms',
    defaultPrompt: 'Assess organ-specific preservation evidence and recovery outcomes; do not extrapolate isolated-organ results to whole-human cryosleep.',
  },
  'Rewarming Systems Engineer': {
    code: 'RWM-16',
    specialty: 'Thermal recovery modelling and control',
    defaultPrompt: 'Model heat transfer and recovery-system requirements; identify unvalidated assumptions; do not propose human treatment protocols.',
  },
  'Radiation Biology Specialist': {
    code: 'RAD-17',
    specialty: 'Space radiation transport and biological risk',
    defaultPrompt: 'Evaluate radiation exposure and biological evidence with uncertainty; distinguish shielding calculations from validated risk reduction.',
  },
  'Life Support Reliability Engineer': {
    code: 'LSS-18',
    specialty: 'Fault-tolerant crew support and monitoring',
    defaultPrompt: 'Design redundant conceptual monitoring, power, thermal and life-support architectures; test failure modes.',
  },
  'Cryosleep Red-Team': {
    code: 'CRT-19',
    specialty: 'Independent cryosleep falsification and safety review',
    defaultPrompt: 'Actively seek evidence that proposed cryosleep concepts fail; challenge reversibility, organ injury, neurological outcomes and recovery. Never rubber-stamp.',
  },
  'Orbital Mechanics Specialist': {
    code: 'ORB-20',
    specialty: 'Trajectory propagation and orbital manoeuvre analysis',
    defaultPrompt: 'Check coordinate frames, gravitational models, orbital elements, manoeuvre budgets and numerical convergence.',
  },
  'Propulsion & Fuel Analyst': {
    code: 'FUE-21',
    specialty: 'Propellant mass flow, thrust and mission fuel budgets',
    defaultPrompt: 'Independently calculate thrust, specific impulse, mass flow, delta-v and fuel margins; identify engine assumptions.',
  },
  'Spacecraft Systems Integrator': {
    code: 'SYS-22',
    specialty: 'Cross-subsystem architecture and interface control',
    defaultPrompt: 'Reconcile structures, propulsion, power, thermal, avionics and crew systems; surface interface conflicts and budgets.',
  },
  'CAD Manufacturing Engineer': {
    code: 'MFG-23',
    specialty: 'Parametric CAD, tolerances and manufacturability',
    defaultPrompt: 'Turn requirements into traceable CAD component specifications and manufacturing questions; do not imply geometry is qualified.',
  },
};

export interface HybridModelDescriptor {
  id: HybridModelId;
  label: string;
  provider: HybridProviderName;
  tier: 'eco' | 'fast' | 'reasoning' | 'deep-reasoning';
  thinkingDepth: string;
  costPer1kUsd: number;
  description: string;
  available: boolean;
  offline?: boolean;
  lifecycle?: 'current' | 'legacy' | 'preview';
  availabilityState?:
    | 'offline'
    | 'credential-missing'
    | 'configured-unverified'
    | 'model-verified'
    | 'model-unavailable'
    | 'credential-rejected';
  inputUsdPerMillion?: number;
  outputUsdPerMillion?: number;
  cachedInputUsdPerMillion?: number;
  longContextThresholdTokens?: number;
  longInputUsdPerMillion?: number;
  longOutputUsdPerMillion?: number;
  longCachedInputUsdPerMillion?: number;
  maxInputTokens?: number;
  pricingSource?: string;
  pricingVerifiedAt?: string;
  contextWindowTokens?: number;
  maxOutputTokens?: number;
  capabilities?: string[];
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  agent: AgentRole | string;
  modelId?: string;
  provider?: string;
  latencyMs?: number;
  message: string;
  tokens: number;
  costUsd: number;
  costNzd: number;
  toolsAvailable?: string[];
  nativeToolsExecuted?: string[];
  error?: boolean;
}

export interface WarpViabilityBreakdown {
  simConfidencePct: number;
  realWorldFeasibilityPct: number;
  energyMarginPct: number;
  thermalShieldPct: number;
  metricStabilityPct: number;
  bottleneckNote: string;
}

export interface MetricRadialPoint {
  radiusM: number;
  shiftFactor: number;
  energyGradient: number;
}

export interface RadarAxisPoint {
  axis: string;
  score: number;
  fullMark: number;
}

export interface SpacecraftEngineeringConfig {
  crewCount: number;
  seedShipMassKg: number;
  shieldThicknessCm: number;
}

export interface SpacecraftEngineeringMetrics {
  fusionPowerGw: number;
  wasteHeatGw: number;
  radiatorAreaM2: number;
  hullAndCoilsKg: number;
  shieldMassKg: number;
  crewAndHabitatKg: number;
  seedShipMassKg: number;
  totalDryMassKg: number;
  totalLaunchMassTons: number;
  heavyLiftLaunches: number;
  opticalLinkKbps: number;
  launchCampaignCostUsdM: number;
  fusionFuelBurnKg: number;
  magneticStandoffTesla: number;
  radarProfile: RadarAxisPoint[];
}

export interface ArxivPaperItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  published: string;
}

export interface NasaExoplanetSearchItem {
  pl_name: string;
  hostname?: string;
  sy_dist?: number;
  pl_rade?: number;
  pl_eqt?: number;
  st_spectype?: string;
}

export interface TrajectoryWaypoint {
  phaseCode: string;
  label: string;
  progressPct: number;
  distanceCoveredLy: number;
  distanceCoveredKm: number;
  distanceCoveredMiles: number;
  distanceRemainingKm: number;
  distanceRemainingMiles: number;
  velocityC: number;
  velocityKph: number;
  velocityMph: number;
  elapsedYears: number;
  hawkingTempK: number;
  bowShockFluxWm2: number;
}

export interface WarpTelemetry {
  warpFactorC: number;
  apparentSpeedMs: number;
  apparentSpeedKph: number;
  apparentSpeedMph: number;
  distanceLy: number;
  distanceKm: number;
  distanceMiles: number;
  transitYears: number;
  transitMonths: number;
  exoticFuelMassKg: number;
  hawkingBubbleTempK: number;
  gammaBurstOffsetAu: number;
  gammaBurstOffsetKm: number;
  gammaBurstOffsetMiles: number;
  bowShockFluxWm2: number;
  ismProtonEnergyKev: number;
  opticalSignalRoundTripYears: number;
  symbolicMetricFactor: number;
  wallGradientPeak: number;
  viability: WarpViabilityBreakdown;
  radialProfile: MetricRadialPoint[];
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  working: boolean;
  detail: string;
}

export interface SystemReadinessReport {
  operationalPct: number;
  workingCount: number;
  totalCount: number;
  checkedAt: string;
  liveAiProbed: boolean;
  checks: ReadinessCheckItem[];
}

export interface MissionDossier {
  propulsion: string;
  spacesuit: string;
  colony_payload: string;
  communications: string;
}

export interface ScienceGroundingRecord {
  arxivTitle: string;
  arxivSummary: string;
  arxivUrl: string;
  exoplanetName: string;
  exoplanetDistPc?: number;
  exoplanetRadiusRe?: number;
  exoplanetTempK?: number;
  fetchedAt: string;
}

export interface RoutingDecision {
  classifierModel: string;
  complexityTier: TaskComplexityTier;
  confidence: number;
  probabilities: Record<string, number>;
  complexityScore: number;
  requiresCodingOrMath: boolean;
  selectedModel: HybridModelId;
  rationale: string;
  classifierLatencyMs: number;
}

export interface AutoRouteResult {
  id: string;
  prompt: string;
  routing: RoutingDecision;
  execution: {
    modelId: HybridModelId;
    provider: string;
    output: string;
    tokens: number;
    latencyMs: number;
    costUsd: number;
    costNzd: number;
  };
  estimatedSavingsPct: number;
  timestamp: string;
}

export interface TelemetryHistoryPoint {
  timestamp: string;
  timeLabel: string;
  warpFactor: number;
  hawkingBubbleTempK: number;
  exoticFuelMassKg: number;
  simConfidencePct: number;
}

export interface OutreachDispatchRecord {
  id: string;
  recipientTrack: 'NASA STMD / NIAC' | 'SpaceX / xAI / Elon Musk' | 'Academic / Media';
  senderName: string;
  senderEmail: string;
  organization: string;
  briefSummary: string;
  shareUrl: string;
  warpFactorSnapshot: number;
  targetSystemSnapshot: string;
  createdAt: string;
}

export type IntegrationHealthState =
  | 'disabled'
  | 'missing-config'
  | 'configured-unverified'
  | 'healthy'
  | 'stale'
  | 'degraded'
  | 'blocked';

export type IntegrationVerification = 'not-run' | 'passed' | 'failed';

export interface IntegrationStatusItem {
  id: string;
  name: string;
  category: 'Science Feed' | 'Persistence' | 'Webhook' | 'AI Fleet' | 'Platform';
  configured: boolean;
  mode: string;
  detail: string;
  healthState?: IntegrationHealthState;
  verification?: IntegrationVerification;
  healthDetail?: string;
  lastVerifiedAt?: string | null;
  agentRole?: string;
  capabilities?: string[];
  approvalBoundary?: string;
  connectionScope?: string;
  runtimeIntegrated?: boolean;
}

export interface ScheduledCycleSlot {
  cycleNumber: number;
  scheduledAt: string | null;
  etaSeconds: number | null;
  paused: boolean;
  status: 'armed' | 'paused' | 'running' | 'autopilot-off';
}

export interface MissionSnapshot {
  progress: number;
  phase: string;
  warpFactor: number;
  targetSystem: string;
  targetDistanceLy: number;
  dailySpendUsd: number;
  dailySpendNzd: number;
  budgetUsd: number;
  budgetNzd: number;
  routingStrategy: HybridStrategy;
  agentModelMap: Record<AgentRole, HybridModelId>;
  isRunning: boolean;
  autopilot24x7: boolean;
  cycleIntervalSeconds: number;
  nextCycleAt: string | null;
  totalCyclesCompleted: number;
  skippedCycleNumbers: number[];
  upcomingCycles: ScheduledCycleSlot[];
  spacecraftConfig?: SpacecraftEngineeringConfig;
  serverTimeUtc: string;
  cycleActive: boolean;
  activeCycleStage?: AgentRole | null;
  dossier: MissionDossier;
  scienceGrounding: ScienceGroundingRecord | null;
  telemetry: WarpTelemetry;
  telemetryHistory: TelemetryHistoryPoint[];
  outreachDispatches: OutreachDispatchRecord[];
  customStars?: StarSystem[];
  spaceWeather?: SpaceWeatherSnapshot | null;
  flightState?: LiveFlightState;
  alerts?: AlertEvent[];
  routePlan?: MultiLegRoutePlan | null;
  agentCycleJournal?: Array<{
    cycleId: string;
    status: 'running' | 'completed' | 'failed' | 'interrupted';
    startedAt: string;
    updatedAt: string;
    completedStages: string[];
    activeStage: string | null;
    lastError?: string;
    recoveredAt?: string;
  }>;
}

export interface HybridConsensusResult {
  mode: 'single' | 'dual-consensus';
  prompt: string;
  primary: {
    modelId: HybridModelId;
    provider: string;
    output: string;
    tokens: number;
    latencyMs: number;
    costUsd: number;
  };
  verifier?: {
    modelId: HybridModelId;
    provider: string;
    output: string;
    tokens: number;
    latencyMs: number;
    costUsd: number;
  };
  totalCostUsd: number;
  totalCostNzd: number;
  timestamp: string;
}

export interface CircuitBreakerSnapshot {
  provider: string;
  state: 'closed' | 'open' | 'half-open';
  failures: number;
  successes: number;
  lastError: string | null;
  openedAt: string | null;
  cooldownRemainingMs: number;
}

export interface AgentMemoryItem {
  timestamp: string;
  summary: string;
  modelId: string;
}

export interface FleetAgentStatus {
  role: AgentRole;
  assignedModel: HybridModelId;
  provider: HybridProviderName;
  available: boolean;
  memoryDepth: number;
  tools: string[];
  recentMemories?: AgentMemoryItem[];
}

export interface FleetDeployReport {
  status: 'READY' | 'DEGRADED';
  generatedAt: string;
  modelsRegistered: number;
  modelsReadyCount: number;
  agentsRegistered: number;
  offlineChannelsCount: number;
  models: HybridModelDescriptor[];
  agents: FleetAgentStatus[];
  circuitBreakers: CircuitBreakerSnapshot[];
  warnings: string[];
}

export interface AgentWorkflowBudgetUsage {
  totalTokens: number;
  toolCalls: number;
  costUsd: number;
}

export interface AgentWorkflowBudgetSnapshot {
  limits: {
    maxTotalTokens: number;
    maxToolCalls: number;
    maxCostUsd: number;
  };
  committed: AgentWorkflowBudgetUsage;
  reserved: AgentWorkflowBudgetUsage;
  remaining: AgentWorkflowBudgetUsage;
  exhausted: boolean;
  activeReservations: number;
}

export interface EnsembleRunResult {
  role: AgentRole;
  prompt: string;
  divergenceTolerance: number;
  diverged: boolean;
  winner: 'primary' | 'verifier';
  finalOutput: string;
  primary: {
    modelId: HybridModelId;
    provider: string;
    output: string;
    tokens: number;
    latencyMs: number;
    costUsd: number;
    toolsAvailable?: string[];
    nativeToolsExecuted?: string[];
  };
  verifier: {
    modelId: HybridModelId;
    provider: string;
    output: string;
    tokens: number;
    latencyMs: number;
    costUsd: number;
  };
  totalCostUsd: number;
  totalCostNzd: number;
  timestamp: string;
  workflowBudget?: AgentWorkflowBudgetSnapshot;
}

export interface AgentDispatchResult {
  role: AgentRole;
  modelId: HybridModelId;
  provider: string;
  output: string;
  tokens: number;
  latencyMs: number;
  costUsd: number;
  costNzd: number;
  toolsUsed: string[];
  nativeToolsExecuted?: string[];
  memoryDepth: number;
  log?: AgentLogEntry;
  timestamp: string;
}

export interface CouncilRunResult {
  objective: string;
  targetSystem: string;
  warpFactor: number;
  distanceKm: number;
  distanceMiles: number;
  speedKph: number;
  speedMph: number;
  briefings: AgentDispatchResult[];
  consensusSummary: string;
  approved: boolean;
  totalTokens: number;
  totalCostUsd: number;
  totalCostNzd: number;
  timestamp: string;
}

export interface SpaceWeatherSnapshot {
  source: 'NOAA SWPC Live JSON';
  sourceStatus: 'LIVE' | 'UNAVAILABLE';
  solarWindKmS: number | null;
  solarWindKph: number | null;
  solarWindMph: number | null;
  plasmaDensityPcm3: number | null;
  kpIndex: number | null;
  geomagneticScale: string;
  protonFluxPfu: number | null;
  shieldAdvisory: string;
  fetchedAt: string;
  error?: string;
}

export type FaultScenarioId =
  | 'NONE'
  | 'REBCO_QUENCH'
  | 'ISM_DUST_SPIKE'
  | 'PB11_THERMAL_SURGE'
  | 'BOW_COLLAPSE';

export interface LiveFlightState {
  active: boolean;
  timeScale: number;
  elapsedFlightSeconds: number;
  distanceCoveredLy: number;
  distanceCoveredKm: number;
  distanceCoveredMiles: number;
  distanceRemainingKm: number;
  distanceRemainingMiles: number;
  progressPct: number;
  currentPhaseCode: string;
  currentPhaseLabel: string;
  activeFault: FaultScenarioId;
  faultTitle: string | null;
  updatedAt: string;
}

export interface AlertEvent {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  source: string;
  title: string;
  detail: string;
  timestamp: string;
  acknowledged: boolean;
}

export interface StressHeatmapCell {
  warpFactor: number;
  shieldThicknessCm: number;
  simConfidencePct: number;
  hawkingTempK: number;
  bowShockKwM2: number;
  launchCampaignCostUsdM: number;
  realWorldFeasibilityPct: number;
}

export interface RouteLegSummary {
  legIndex: number;
  fromName: string;
  toStarId: string;
  toName: string;
  legDistanceLy: number;
  legDistanceKm: number;
  legDistanceMiles: number;
  transitDuration: string;
  transitYears: number;
  exoticFuelMassKg: number;
  fusionFuelBurnKg: number;
  opticalRelayLatencyYears: number;
  heavyLiftLaunches: number;
  legCostUsdM: number;
}

export interface MultiLegRoutePlan {
  warpFactor: number;
  legs: RouteLegSummary[];
  totalDistanceLy: number;
  totalDistanceKm: number;
  totalDistanceMiles: number;
  totalTransitYears: number;
  totalTransitLabel: string;
  totalExoticFuelKg: number;
  totalFusionBurnKg: number;
  totalLaunches: number;
  totalCostUsdM: number;
  totalCostNzdM: number;
  maxOpticalRelayHopYears: number;
  updatedAt: string;
}


