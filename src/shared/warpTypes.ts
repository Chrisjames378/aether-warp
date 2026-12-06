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
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-hydrogen-low'
  | 'gemini-4-hydrogen-medium'
  | 'gemini-4-hydrogen-high'
  | 'gemini-4-hydrogen-xhigh'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-4-argon'
  | 'ollama-local';

export type HybridProviderName =
  | 'Google Gemini'
  | 'OpenRouter'
  | 'Groq'
  | 'OpenAI'
  | 'Anthropic'
  | 'DeepSeek'
  | 'Mistral'
  | 'Local Ollama';

export type TaskComplexityTier =
  | 'simple'
  | 'standard'
  | 'complex_coding'
  | 'deep_reasoning';

export type AgentRole =
  | 'Director'
  | 'Propulsion Physicist'
  | 'Red-Team Critic'
  | 'Naval CAD'
  | 'Exo-Suit BioMed'
  | 'Astrophysics Nav'
  | 'Colony Robotics';

export const AGENT_ROLES: AgentRole[] = [
  'Director',
  'Propulsion Physicist',
  'Red-Team Critic',
  'Naval CAD',
  'Exo-Suit BioMed',
  'Astrophysics Nav',
  'Colony Robotics',
];

export interface HybridModelDescriptor {
  id: HybridModelId;
  label: string;
  provider: HybridProviderName;
  tier: 'eco' | 'fast' | 'reasoning' | 'deep-reasoning';
  thinkingDepth: string;
  costPer1kUsd: number;
  description: string;
  available: boolean;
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

export interface WarpTelemetry {
  warpFactorC: number;
  apparentSpeedMs: number;
  distanceLy: number;
  transitYears: number;
  transitMonths: number;
  exoticFuelMassKg: number;
  hawkingBubbleTempK: number;
  gammaBurstOffsetAu: number;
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

export interface SubscriptionRecord {
  status: 'ACTIVE' | 'PAUSED';
  planId: string;
  planName: string;
  updatedAt: string;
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

export interface IntegrationStatusItem {
  id: string;
  name: string;
  category: 'Science Feed' | 'Persistence' | 'Webhook' | 'Billing' | 'AI Fleet';
  configured: boolean;
  mode: string;
  detail: string;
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
  serverTimeUtc: string;
  cycleActive: boolean;
  dossier: MissionDossier;
  scienceGrounding: ScienceGroundingRecord | null;
  telemetry: WarpTelemetry;
  telemetryHistory: TelemetryHistoryPoint[];
  activeSubscriptions: Record<string, SubscriptionRecord>;
  outreachDispatches: OutreachDispatchRecord[];
  customStars?: StarSystem[];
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
  verifierSkippedReason?: string;
  consensusReview?: {
    status: 'review_required' | 'no_obvious_conflict_detected';
    lexicalOverlap: number;
    primaryNumbers: string[];
    verifierNumbers: string[];
    unmatchedNumbers: string[];
    contradictionSignals: string[];
    limitation: string;
  };
  totalCostUsd: number;
  totalCostNzd: number;
  timestamp: string;
}
