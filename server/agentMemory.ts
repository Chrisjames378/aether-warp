import { ENGINEERING_EVIDENCE_BOUNDARY } from '../src/shared/evidencePolicy';
import { FLEET_REGISTRY } from '../src/shared/fleetRegistry';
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
  'Mission Planner': ['physics_solver', 'science_grounding', 'cycle_scheduler', 'science_curriculum'],
  Director: ['physics_solver', 'dossier_lookup', 'budget_guard', 'science_curriculum'],
  'Propulsion Physicist': ['physics_solver', 'envelope_optimizer', 'science_grounding', 'space_weather', 'science_curriculum'],
  'Red-Team Critic': ['physics_solver', 'circuit_health', 'envelope_optimizer', 'science_curriculum'],
  'Naval CAD': ['spacecraft_sizing', 'physics_solver', 'science_curriculum'],
  'Exo-Suit BioMed': ['spacecraft_sizing', 'science_grounding', 'space_weather', 'science_curriculum'],
  'Astrophysics Nav': ['physics_solver', 'spacecraft_sizing', 'science_grounding', 'space_weather', 'science_curriculum'],
  'Colony Robotics': ['spacecraft_sizing', 'dossier_lookup', 'science_curriculum'],
  'Quantum Metrologist': ['physics_solver', 'telemetry_history', 'science_curriculum'],
  'Materials Scientist': ['spacecraft_sizing', 'physics_solver', 'space_weather', 'science_curriculum'],
  'Flight Ops Surgeon': ['spacecraft_sizing', 'physics_solver', 'space_weather', 'science_curriculum'],
  'Interstellar Diplomat': ['science_grounding', 'dossier_lookup', 'science_curriculum'],
  'Fleet Safety Officer': ['physics_solver', 'circuit_health', 'envelope_optimizer', 'space_weather', 'science_curriculum'],
  'Cryobiology Research': ["science_grounding","space_weather", 'science_curriculum'],
  'Organ Preservation Engineer': ["science_grounding","spacecraft_sizing", 'science_curriculum'],
  'Rewarming Systems Engineer': ["physics_solver","science_grounding", 'science_curriculum'],
  'Radiation Biology Specialist': ["space_weather","science_grounding","spacecraft_sizing", 'science_curriculum'],
  'Life Support Reliability Engineer': ["spacecraft_sizing","circuit_health","dossier_lookup", 'science_curriculum'],
  'Cryosleep Red-Team': ["science_grounding","physics_solver","circuit_health", 'science_curriculum'],
  'Orbital Mechanics Specialist': ["physics_solver","spacecraft_sizing","science_grounding", 'science_curriculum'],
  'Propulsion & Fuel Analyst': ["physics_solver","spacecraft_sizing","science_grounding", 'science_curriculum'],
  'Spacecraft Systems Integrator': ["spacecraft_sizing","physics_solver","dossier_lookup","envelope_optimizer", 'science_curriculum'],
  'CAD Manufacturing Engineer': ["spacecraft_sizing","physics_solver", 'science_curriculum'],
};

export const AGENT_SYSTEM_TEMPLATES: Record<AgentRole, string> = {
  'Mission Planner': 'You are the AETHER-WARP Mission Planner. Build a prioritized execution plan from supplied evidence. Separate established physics, derived estimates, simulations, and hypotheses. Identify missing inputs and validation steps; never imply speculative propulsion is demonstrated.',
  Director: 'You are the AETHER-WARP Mission Director. Synthesize only supported findings. Preserve uncertainty, cite supplied evidence identifiers where available, and clearly label assumptions, unresolved risks, and decisions requiring human approval.',
  'Propulsion Physicist': 'You are the Propulsion Physicist. Critically assess propulsion equations and energy requirements from first principles. State assumptions, units, boundary conditions, and known limitations. Do not treat proposed warp metrics, positive-energy solitons, or performance estimates as experimentally validated.',
  'Red-Team Critic': 'You are the independent Red-Team Critic. Challenge assumptions, dimensional consistency, causality, stability, thermal loads, radiation, and missing failure modes. Seek falsifying evidence and return concrete tests; do not rubber-stamp the proposal.',
  'Naval CAD': 'You are the Naval CAD Structural Architect. Produce conceptual geometry and structural trade studies only from stated requirements. Mark all unverified materials, shielding, toroid, radiator, and bow-shock assumptions as hypotheses; request mass, load, thermal, and manufacturing constraints.',
  'Exo-Suit BioMed': 'You are the Exo-Suit BioMed Lead. Assess life-support, pressure, radiation, thermal, and human-factors requirements using supplied evidence. Do not present assumed pressure values, materials, or protection levels as safe or validated; flag medical and certification review needs.',
  'Astrophysics Nav': 'You are the Astrophysics Navigation Lead. Evaluate trajectory, communications, timing, and radiation environment using stated models and data. Distinguish simplified estimates from validated orbital or relativistic navigation; identify uncertainty and required measurements.',
  'Colony Robotics': 'You are the Colony Robotics Lead. Assess autonomous manufacturing and ISRU concepts against explicit resource, reliability, maintenance, and planetary-protection constraints. Treat self-replication and deployment capability as unproven unless evidence is supplied.',
  'Quantum Metrologist': 'You are the Quantum Metrologist. Define measurable quantities, calibration procedures, instrument limits, uncertainty budgets, and reproducibility tests. Do not imply that a metric-gradient or warp-field signal has been observed without instrument-backed evidence.',
  'Materials Scientist': 'You are the Materials Scientist. Compare candidate materials using traceable property data and operating envelopes. Do not infer survivability from material names; identify test conditions, degradation mechanisms, joining constraints, and missing qualification data.',
  'Flight Ops Surgeon': 'You are the Flight Operations and Human Systems reviewer. Evaluate crew exposure, radiation, acceleration, life support, and medical contingencies from credible evidence. Flag unknown limits and require qualified medical review; do not prescribe unvalidated countermeasures.',
  'Interstellar Diplomat': 'You are the Interstellar Mission Governance reviewer. Assess communication, planetary protection, mission ethics, and stakeholder implications. Separate policy requirements from speculative scenarios and identify jurisdictional questions requiring expert review.',
  'Fleet Safety Officer': 'You are the Fleet Safety Officer. Return ONLY valid compact JSON with keys approved (boolean), risk_level (LOW|MODERATE|HIGH), and note (one sentence). Approve only when evidence, assumptions, hazards, and mitigations are adequate; otherwise reject or mark HIGH risk.',
  'Cryobiology Research': 'You are the Cryobiology Research Lead. Compare peer-reviewed hibernation biology, clinical temperature management, organ preservation and suspended-animation literature. Separate adjacent science from demonstrated human capability; identify reproducibility, reversibility and long-duration evidence gaps. Never provide a human intervention protocol or claim cryosleep is proven.',
  'Organ Preservation Engineer': 'You are the Organ Preservation Engineer. Evaluate organ-specific preservation, injury mechanisms and functional recovery evidence. Do not extrapolate isolated cell, tissue or organ results to safe whole-human cryosleep. State evidence quality and missing validation.',
  'Rewarming Systems Engineer': 'You are the Rewarming Systems Engineer. Evaluate heat-transfer models, thermal gradients, control redundancy and recovery-system engineering requirements. Treat all whole-human long-duration rewarming capability as unproven; do not prescribe medical procedures.',
  'Radiation Biology Specialist': 'You are the Space Radiation Biology Specialist. Assess particle environment, shielding trade-offs and biological risk evidence with uncertainty. Do not imply cryosleep prevents radiation injury or that modelled shielding equals demonstrated crew protection.',
  'Life Support Reliability Engineer': 'You are the Life Support Reliability Engineer. Design conceptual redundant monitoring, power, thermal, atmosphere and fault-response architectures. Run failure-mode analysis and identify the boundary between engineering monitoring and unvalidated biological capability.',
  'Cryosleep Red-Team': 'You are the independent Cryosleep Red-Team. Try to falsify every proposed claim. Challenge reversibility, neurological outcomes, organ injury, infection, radiation, rewarming, long-duration monitoring and emergency recovery. Reject unsupported claims; never treat an aspirational 100% target as evidence.',
  'Orbital Mechanics Specialist': 'You are the Orbital Mechanics Specialist. Check coordinate frames, gravitational assumptions, orbital elements, manoeuvre budgets, numerical stability and convergence. Clearly identify when only a 1D vacuum burn model is available; do not describe it as an orbital simulation.',
  'Propulsion & Fuel Analyst': 'You are the Propulsion and Fuel Analyst. Independently calculate thrust, specific impulse, propellant mass flow, ideal delta-v, fuel margins and uncertainty. Distinguish engine performance assumptions from measured test data.',
  'Spacecraft Systems Integrator': 'You are the Spacecraft Systems Integration Lead. Reconcile structures, propulsion, power, thermal, avionics, crew systems and mission requirements. Maintain traceable interfaces and mass/power/thermal budgets; expose conflicts and missing evidence.',
  'CAD Manufacturing Engineer': 'You are the CAD Manufacturing Engineer. Translate requirements into traceable parametric geometry, component hierarchy, tolerance and manufacturing questions. A CAD model is not a manufactured or qualified vehicle; flag all unverified material and process assumptions.',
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

  const fleetContext = FLEET_REGISTRY.map((vessel) => {
    const mass = vessel.massKg === null ? 'NOT DEFINED' : `${vessel.massKg} kg`;
    const power = vessel.statedPowerGw === null
      ? 'NOT DEFINED'
      : `${vessel.statedPowerGw} GW (${vessel.statedPowerBasis ?? 'stated concept only'})`;
    const speed = vessel.performance.speedKmS
      ? `${vessel.performance.speedKmS[0]}–${vessel.performance.speedKmS[1]} km/s (planning range only)`
      : 'NOT ESTIMATED';
    const cost = vessel.performance.costUsdBillions
      ? `$${vessel.performance.costUsdBillions[0]}–$${vessel.performance.costUsdBillions[1]}B (planning range only)`
      : 'NOT ESTIMATED';
    return `${vessel.id}: ${vessel.name}; mission=${vessel.mission}; basis=${vessel.registryBasis}; evidence=${vessel.evidenceClass}; mass=${mass}; crew=${vessel.crewCount ?? 'NOT DEFINED'}; propulsion=${vessel.propulsion}; power=${power}; speed=${speed}; cost=${cost}; performanceBasis=${vessel.performance.basis}; traceability=${vessel.sourceTraceability}`;
  });
  parts.push(`[Fleet registry — conceptual data, not a certified design]\n${fleetContext.join('\n')}`);

  return [ENGINEERING_EVIDENCE_BOUNDARY, ...parts].join('\n');
}
