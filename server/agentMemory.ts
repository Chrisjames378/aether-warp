import { ENGINEERING_EVIDENCE_BOUNDARY } from '../src/shared/evidencePolicy';
import {
  AgentMemoryItem,
  AgentRole,
  AGENT_ROLES,
  MissionDossier,
  ScienceGroundingRecord,
  SpacecraftEngineeringConfig,
  SpaceWeatherSnapshot,
  TelemetryHistoryPoint,
} from '../src/shared/warpTypes';
import {
  computeClientTelemetry,
  computeOptimalWarpEnvelope,
  computeSpacecraftEngineering,
  formatAstronomicalDistance,
  formatWarpVelocityUnit,
} from '../src/utils/warpPhysics';
import { ALL_MANAGED_PROVIDERS } from './providerConfig';
import { providerResilience } from './resilience';

export type AgentMemoryEntry = AgentMemoryItem;

const MAX_MEMORY_PER_AGENT = 12;

export class AgentMemoryStore {
  private readonly store = new Map<AgentRole, AgentMemoryEntry[]>();

  record(role: AgentRole, summary: string, modelId: string): void {
    const existing = this.store.get(role) ?? [];
    const next: AgentMemoryEntry = {
      timestamp: new Date().toISOString(),
      summary: summary.trim().slice(0, 360),
      modelId,
    };
    const updated = [...existing, next].slice(-MAX_MEMORY_PER_AGENT);
    this.store.set(role, updated);
  }

  recall(role: AgentRole, limit = 3): AgentMemoryEntry[] {
    const entries = this.store.get(role) ?? [];
    return entries.slice(-Math.max(1, limit));
  }

  recallFormatted(role: AgentRole, limit = 2): string {
    const items = this.recall(role, limit);
    if (items.length === 0) return 'Prior memory: none (initial cycle).';
    return `Prior ${role} findings: ${items.map((i) => i.summary).join(' | ')}`;
  }

  depth(role: AgentRole): number {
    return (this.store.get(role) ?? []).length;
  }

  clear(role?: AgentRole): void {
    if (role) {
      this.store.delete(role);
    } else {
      this.store.clear();
    }
  }

  snapshotDepths(): Record<AgentRole, number> {
    const out = {} as Record<AgentRole, number>;
    for (const role of AGENT_ROLES) {
      out[role] = this.depth(role);
    }
    return out;
  }

  exportSnapshot(): Partial<Record<AgentRole, AgentMemoryEntry[]>> {
    const out: Partial<Record<AgentRole, AgentMemoryEntry[]>> = {};
    for (const role of AGENT_ROLES) {
      const entries = this.store.get(role);
      if (entries && entries.length > 0) {
        out[role] = entries.map((entry) => ({ ...entry }));
      }
    }
    return out;
  }

  importSnapshot(raw: unknown): void {
    this.store.clear();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const record = raw as Record<string, unknown>;
    for (const role of AGENT_ROLES) {
      const entries = record[role];
      if (!Array.isArray(entries)) continue;
      const valid = entries
        .filter(
          (item): item is AgentMemoryEntry =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as AgentMemoryEntry).summary === 'string',
        )
        .map((item) => ({
          timestamp: String(item.timestamp || new Date().toISOString()),
          summary: String(item.summary).trim().slice(0, 360),
          modelId: String(item.modelId || 'unknown'),
        }))
        .slice(-MAX_MEMORY_PER_AGENT);
      if (valid.length > 0) {
        this.store.set(role, valid);
      }
    }
  }
}

export const agentMemory = new AgentMemoryStore();

export const AGENT_TOOL_ALLOWLISTS: Record<AgentRole, string[]> = {
  'Mission Planner': ['physics_solver', 'science_grounding', 'cycle_scheduler'],
  Director: ['physics_solver', 'dossier_lookup', 'budget_guard'],
  'Propulsion Physicist': ['physics_solver', 'envelope_optimizer', 'science_grounding', 'space_weather'],
  'Red-Team Critic': ['physics_solver', 'circuit_health', 'envelope_optimizer'],
  'Naval CAD': ['spacecraft_sizing', 'physics_solver'],
  'Exo-Suit BioMed': ['spacecraft_sizing', 'science_grounding', 'space_weather'],
  'Astrophysics Nav': ['physics_solver', 'spacecraft_sizing', 'science_grounding', 'space_weather'],
  'Colony Robotics': ['spacecraft_sizing', 'dossier_lookup'],
  'Quantum Metrologist': ['physics_solver', 'telemetry_history'],
  'Materials Scientist': ['spacecraft_sizing', 'physics_solver', 'space_weather'],
  'Flight Ops Surgeon': ['spacecraft_sizing', 'physics_solver', 'space_weather'],
  'Interstellar Diplomat': ['science_grounding', 'dossier_lookup'],
  'Fleet Safety Officer': ['physics_solver', 'circuit_health', 'envelope_optimizer', 'space_weather'],
};

export const AGENT_SYSTEM_TEMPLATES: Record<AgentRole, string> = {
  'Mission Planner':
    'You are the AETHER-WARP Mission Planner. Decompose the cycle R&D objective into a crisp, prioritized 1-sentence execution sequence without markdown.',
  Director:
    'You are the AETHER-WARP Mission Director. Synthesize objectives cleanly into 1 authoritative engineering sentence without markdown.',
  'Propulsion Physicist':
    'You are the Propulsion Physicist. Validate Alcubierre-Lentz positive-energy soliton equations and energy margins in 1 crisp quantitative sentence without markdown.',
  'Red-Team Critic':
    'You are the Red-Team Critic. Audit telemetry and findings for relativistic causality, Hawking flux, or thermal failure modes in 1 adversarial sentence without markdown.',
  'Naval CAD':
    'You are the Naval CAD Structural Architect. Specify HfC bow-shock deflector, REBCO toroid, and radiator geometry updates in 1 sentence without markdown.',
  'Exo-Suit BioMed':
    'You are the Exo-Suit BioMed Lead. Specify 29.6 kPa MCP compression, BNNT radiation shielding, and habitat ECLSS protection in 1 sentence without markdown.',
  'Astrophysics Nav':
    'You are the Astrophysics Nav Lead. Specify terminal deceleration gamma-burst offset and 1550nm optical laser downlink parameters in 1 sentence without markdown.',
  'Colony Robotics':
    'You are the Colony Robotics Lead. Specify Von Neumann ISRU seed-ship fabrication and surface scout deployment margins in 1 sentence without markdown.',
  'Quantum Metrologist':
    'You are the Quantum Metrologist. Recommend atomic-clock, interferometer, and metric-gradient calibration bounds in 1 sentence without markdown.',
  'Materials Scientist':
    'You are the Materials Scientist. Specify HfC thermal tile, REBCO HTS tape, and BNNT hull layer substitutions against Hawking wall temperatures in 1 sentence without markdown.',
  'Flight Ops Surgeon':
    'You are the Flight Ops Surgeon. Specify crew radiation dosimetry, artificial-gravity ring RPM, and biomedical countermeasures in 1 sentence without markdown.',
  'Interstellar Diplomat':
    'You are the Interstellar Diplomat. Define passive optical beacon pre-contact framing and planetary protection quarantine protocol in 1 sentence without markdown.',
  'Fleet Safety Officer':
    'You are the Fleet Safety Officer. Return ONLY valid compact JSON with keys "approved" (boolean), "risk_level" ("LOW"|"MODERATE"|"HIGH"), and "note" (1 crisp sentence).',
};

export function buildAgentToolContext(params: {
  role: AgentRole;
  warpFactor: number;
  distanceLy: number;
  spacecraftConfig: SpacecraftEngineeringConfig;
  dossier: MissionDossier;
  scienceGrounding?: ScienceGroundingRecord | null;
  spaceWeather?: SpaceWeatherSnapshot | null;
  dailySpendUsd?: number;
  budgetUsd?: number;
  autopilot24x7?: boolean;
  totalCyclesCompleted?: number;
  skippedCycleNumbers?: number[];
  telemetryHistory?: TelemetryHistoryPoint[];
}): string {
  const allowed = AGENT_TOOL_ALLOWLISTS[params.role] ?? [];
  const telemetry = computeClientTelemetry(
    params.warpFactor,
    params.distanceLy,
    params.spacecraftConfig.shieldThicknessCm,
  );
  const parts: string[] = [];

  if (allowed.includes('physics_solver')) {
    const distKmLabel = formatAstronomicalDistance(telemetry.distanceKm, 'km');
    const distMiLabel = formatAstronomicalDistance(telemetry.distanceMiles, 'mi');
    const speedKphLabel = formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph');
    const speedMphLabel = formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph');
    parts.push(
      `[Tool:physics_solver] warp=${params.warpFactor.toFixed(1)}c (${speedKphLabel} / ${speedMphLabel}) dist=${params.distanceLy}ly (${distKmLabel} / ${distMiLabel}) shield=${params.spacecraftConfig.shieldThicknessCm}cm transit=${telemetry.transitYears}yr fuelEq=${telemetry.exoticFuelMassKg}kg hawking=${telemetry.hawkingBubbleTempK}K ismProton=${telemetry.ismProtonEnergyKev}keV bowFlux=${telemetry.bowShockFluxWm2}W/m2 simIntegrity=${telemetry.viability.simConfidencePct}% realTRL=${telemetry.viability.realWorldFeasibilityPct}%`,
    );
  }
  if (allowed.includes('spacecraft_sizing')) {
    const eng = computeSpacecraftEngineering(
      params.warpFactor,
      params.distanceLy,
      params.spacecraftConfig,
    );
    parts.push(
      `[Tool:spacecraft_sizing] fusion=${eng.fusionPowerGw}GW magStandoff=${eng.magneticStandoffTesla}T radArea=${eng.radiatorAreaM2}m2 shield=${params.spacecraftConfig.shieldThicknessCm}cm crew=${params.spacecraftConfig.crewCount} launchMass=${eng.totalLaunchMassTons}t flights=${eng.heavyLiftLaunches} campaignUSD=$${eng.launchCampaignCostUsdM}M optical=${eng.opticalLinkKbps}kbps`,
    );
  }
  if (allowed.includes('envelope_optimizer')) {
    const opt = computeOptimalWarpEnvelope(params.distanceLy, params.spacecraftConfig);
    parts.push(
      `[Tool:envelope_optimizer] optimalWarp=${opt.optimalWarpFactor}c optimalShield=${opt.optimalShieldThicknessCm}cm maxSimIntegrity=${opt.projectedSimConfidencePct}%`,
    );
  }
  if (allowed.includes('dossier_lookup')) {
    parts.push(
      `[Tool:dossier_lookup] propulsion="${params.dossier.propulsion.slice(0, 80)}" suit="${params.dossier.spacesuit.slice(0, 60)}"`,
    );
  }
  if (allowed.includes('science_grounding')) {
    const g = params.scienceGrounding;
    parts.push(
      g
        ? `[Tool:science_grounding] paper="${g.arxivTitle.slice(0, 80)}" exoplanet="${g.exoplanetName}" tempK=${g.exoplanetTempK ?? 'n/a'}`
        : '[Tool:science_grounding] paper="Alcubierre-Lentz positive-energy soliton baseline" exoplanet="Target pending TAP sync"',
    );
  }
  if (allowed.includes('cycle_scheduler')) {
    const skipped = params.skippedCycleNumbers?.length
      ? params.skippedCycleNumbers.join(',')
      : 'none';
    parts.push(
      `[Tool:cycle_scheduler] autopilot24x7=${params.autopilot24x7 ?? true} completed=${params.totalCyclesCompleted ?? 0} pausedSlots=${skipped}`,
    );
  }
  if (allowed.includes('budget_guard')) {
    const spend = params.dailySpendUsd ?? 0;
    const cap = params.budgetUsd ?? 5;
    const headroom = Math.max(0, cap - spend);
    parts.push(
      `[Tool:budget_guard] spendUSD=$${spend.toFixed(4)} capUSD=$${cap.toFixed(2)} headroomUSD=$${headroom.toFixed(4)}`,
    );
  }
  if (allowed.includes('circuit_health')) {
    const snapshots = providerResilience.listAllSnapshots(ALL_MANAGED_PROVIDERS);
    const open = snapshots.filter((s) => s.state !== 'closed').map((s) => `${s.provider}:${s.state}`);
    parts.push(
      `[Tool:circuit_health] tracked=${snapshots.length} degraded=${open.length > 0 ? open.join(',') : 'none'}`,
    );
  }
  if (allowed.includes('telemetry_history')) {
    const hist = params.telemetryHistory ?? [];
    if (hist.length > 0) {
      const latest = hist[hist.length - 1];
      const temps = hist.map((h) => h.hawkingBubbleTempK);
      const minT = Math.min(...temps);
      const maxT = Math.max(...temps);
      parts.push(
        `[Tool:telemetry_history] samples=${hist.length} latestWarp=${latest.warpFactor}c latestHawking=${latest.hawkingBubbleTempK}K rangeK=${minT.toFixed(1)}..${maxT.toFixed(1)}`,
      );
    } else {
      parts.push('[Tool:telemetry_history] samples=0 baseline_active=true');
    }
  }

  if (allowed.includes('space_weather')) {
    const sw = params.spaceWeather;
    if (sw && sw.sourceStatus === 'LIVE') {
      parts.push(
        `[Tool:space_weather] source="NOAA SWPC" solarWind=${sw.solarWindKmS ?? 'n/a'}km/s (${sw.solarWindKph?.toLocaleString() ?? 'n/a'}km/h / ${sw.solarWindMph?.toLocaleString() ?? 'n/a'}mph) kp=${sw.kpIndex ?? 'n/a'} scale="${sw.geomagneticScale}" protons=${sw.protonFluxPfu ?? 'n/a'}pfu`,
      );
    } else {
      parts.push('[Tool:space_weather] source="NOAA SWPC" status=pending_or_unavailable');
    }
  }

  return [ENGINEERING_EVIDENCE_BOUNDARY, ...parts].join('\n');
}
