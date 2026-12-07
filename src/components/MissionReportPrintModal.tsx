import {
  AGENT_ROLES,
  AgentLogEntry,
  AgentRole,
  HybridModelId,
  HybridStrategy,
  LiveFlightState,
  MissionDossier,
  MultiLegRoutePlan,
  ScienceGroundingRecord,
  SpacecraftEngineeringConfig,
  SpaceWeatherSnapshot,
  StarSystem,
  SystemReadinessReport,
  USD_TO_NZD,
  WarpTelemetry,
} from '../shared/warpTypes';
import {
  computeClientTelemetry,
  computeSpacecraftEngineering,
  formatAstronomicalDistance,
  formatScaledMagnitude,
  formatTransitDuration,
  formatWarpVelocityUnit,
} from '../utils/warpPhysics';
import { Download, FileText, Printer, X } from 'lucide-react';

interface MissionReportPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  generatedAtIso: string;
  missionProgress: number;
  missionPhase: string;
  warpSpeed: number;
  currentStar: StarSystem;
  telemetry: WarpTelemetry;
  dossier: MissionDossier;
  scienceGrounding: ScienceGroundingRecord | null;
  spaceWeather?: SpaceWeatherSnapshot | null;
  flightState?: LiveFlightState;
  routePlan?: MultiLegRoutePlan | null;
  spentUsd: number;
  budgetUsd: number;
  routingStrategy: HybridStrategy;
  agentModelMap: Record<AgentRole, HybridModelId>;
  agentLogs: AgentLogEntry[];
  readinessReport: SystemReadinessReport | null;
  autopilot24x7: boolean;
  totalCyclesCompleted: number;
  spacecraftConfig?: SpacecraftEngineeringConfig;
}

function formatArrivalDate(transitYears: number): string {
  const now = new Date();
  if (transitYears <= 2500) {
    const arrival = new Date(
      now.getTime() + transitYears * 365.25 * 24 * 60 * 60 * 1000,
    );
    if (!Number.isNaN(arrival.getTime())) {
      return arrival.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: transitYears < 2 ? 'numeric' : undefined,
      });
    }
  }
  return `Year ${Math.round(now.getUTCFullYear() + transitYears).toLocaleString()} CE`;
}

export function MissionReportPrintModal({
  isOpen,
  onClose,
  generatedAtIso,
  missionProgress,
  missionPhase,
  warpSpeed,
  currentStar,
  telemetry,
  dossier,
  scienceGrounding,
  spaceWeather,
  flightState,
  routePlan,
  spentUsd,
  budgetUsd,
  routingStrategy,
  agentModelMap,
  agentLogs,
  readinessReport,
  autopilot24x7,
  totalCyclesCompleted,
  spacecraftConfig,
}: MissionReportPrintModalProps) {
  if (!isOpen) return null;

  const resolvedConfig: SpacecraftEngineeringConfig = spacecraftConfig ?? {
    crewCount: 6,
    seedShipMassKg: 42800,
    shieldThicknessCm: 12,
  };
  const engineering = computeSpacecraftEngineering(
    warpSpeed,
    currentStar.distanceLy,
    resolvedConfig,
  );
  const totalTokens = agentLogs.reduce((acc, item) => acc + (item.tokens || 0), 0);
  const totalLoggedCostUsd = agentLogs.reduce(
    (acc, item) => acc + (item.costUsd || 0),
    0,
  );
  const transitLabel = formatTransitDuration(currentStar.distanceLy, warpSpeed);
  const arrivalDate = formatArrivalDate(telemetry.transitYears);
  const speedBenchmarks = [1, 5, 10, 25, 50];

  const handleDownloadMarkdown = () => {
    const md = `# AETHER-WARP Executive Mission Outcome Report
- **Generated (UTC):** ${generatedAtIso}
- **Target Star System:** ${currentStar.name} (${currentStar.spectralClass}, ${currentStar.habitabilityIndex})
- **Mission Progress:** ${missionProgress.toFixed(1)}% (${missionPhase})
- **Autonomous Cycles Completed:** ${totalCyclesCompleted} (24/7 Autopilot: ${autopilot24x7 ? 'ON' : 'OFF'})
- **Hybrid AI Strategy:** ${routingStrategy.toUpperCase()}

## 1. Physics & Feasibility Outcome (${warpSpeed.toFixed(1)}c)
- **Target Distance:** ${currentStar.distanceLy.toLocaleString()} ly · ${formatAstronomicalDistance(telemetry.distanceKm, 'km')} · ${formatAstronomicalDistance(telemetry.distanceMiles, 'mi')}
- **Cruise Apparent Speed:** ${warpSpeed.toFixed(1)}c (${formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph')} · ${formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph')})
- **Estimated Transit Duration:** ${transitLabel} (Projected Arrival: ${arrivalDate})
- **Exotic Fuel Mass Eq.:** ${Math.round(telemetry.exoticFuelMassKg).toLocaleString()} kg
- **Internal Bubble Hawking Temp:** ${telemetry.hawkingBubbleTempK.toFixed(1)} K (ISM Bow-Shock Flux: ${formatScaledMagnitude(telemetry.bowShockFluxWm2 / 1000)} kW/m²)
- **Deceleration Gamma-Burst Offset:** +${telemetry.gammaBurstOffsetAu.toFixed(1)} AU (${formatAstronomicalDistance(telemetry.gammaBurstOffsetKm, 'km')} · ${formatAstronomicalDistance(telemetry.gammaBurstOffsetMiles, 'mi')})
- **Model Simulation Integrity:** ${telemetry.viability.simConfidencePct}% (Energy ${telemetry.viability.energyMarginPct}% · Thermal ${telemetry.viability.thermalShieldPct}% · Metric ${telemetry.viability.metricStabilityPct}%)
- **Current Real-World TRL Feasibility:** ${telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
- **Spacecraft Engineering Budget:** ${engineering.fusionPowerGw.toFixed(2)} GW p-B11 fusion · ${engineering.radiatorAreaM2.toLocaleString()} m² radiator (1150K) · ${engineering.totalLaunchMassTons.toLocaleString()} t wet mass (${engineering.heavyLiftLaunches} x 150t heavy-lift flights · $${engineering.launchCampaignCostUsdM.toFixed(1)}M USD · ${engineering.magneticStandoffTesla.toFixed(1)} T magnetic bow standoff) · ${engineering.opticalLinkKbps >= 1000 ? `${(engineering.opticalLinkKbps / 1000).toFixed(2)} Mbps` : `${engineering.opticalLinkKbps} kbps`} 1550nm downlink
- **Bottleneck Assessment:** ${telemetry.viability.bottleneckNote}

## 2. Subsystem Engineering Outcomes
- **Propulsion (PROP-ALS-09):** ${dossier.propulsion}
- **Exo-Suit (BIO-MCP-04):** ${dossier.spacesuit}
- **Colony Seed Ship (COL-VNS-12):** ${dossier.colony_payload}
- **Deep-Space Comms (COM-QOP-07):** ${dossier.communications}

## 3. Hybrid AI Fleet Spend & Audit
- **Daily Spend:** $${spentUsd.toFixed(2)} USD / $${(spentUsd * USD_TO_NZD).toFixed(2)} NZD (Cap $${budgetUsd.toFixed(2)} USD)
- **Recent Session Audit:** ${agentLogs.length} agent logs · ${totalTokens.toLocaleString()} tokens · $${totalLoggedCostUsd.toFixed(4)} USD
${AGENT_ROLES.map((r) => `- **${r}:** ${agentModelMap[r]}`).join('\n')}

## 4. Scientific Grounding (arXiv, NASA & NOAA SWPC)
${
  scienceGrounding
    ? `- **arXiv Paper:** ${scienceGrounding.arxivTitle} (${scienceGrounding.arxivUrl})
- **Exoplanet Record:** ${scienceGrounding.exoplanetName} (${scienceGrounding.exoplanetDistPc ?? 'N/A'} pc · ${scienceGrounding.exoplanetRadiusRe ?? 'N/A'} R_earth · T_eq ${scienceGrounding.exoplanetTempK ?? 'N/A'} K)`
    : '- Awaiting live arXiv & NASA Exoplanet Archive TAP sync.'
}
${
  spaceWeather && spaceWeather.sourceStatus === 'LIVE'
    ? `- **NOAA SWPC Live Solar Wind:** ${spaceWeather.solarWindKmS ?? 'n/a'} km/s (${spaceWeather.solarWindKph?.toLocaleString() ?? 'n/a'} km/h · ${spaceWeather.solarWindMph?.toLocaleString() ?? 'n/a'} mph) · Kp ${spaceWeather.kpIndex ?? 'n/a'} (${spaceWeather.geomagneticScale}) · Protons ${spaceWeather.protonFluxPfu ?? 'n/a'} pfu`
    : `- **NOAA Space Weather:** ${spaceWeather?.shieldAdvisory ?? 'UNAVAILABLE (awaiting live NOAA SWPC feed).'}`
}

## 5. Live Flight Clock & Multi-Leg Corridor Summary
${
  flightState
    ? `- **Flight Status:** ${flightState.active ? 'IN FLIGHT' : 'PAUSED/STANDBY'} · Phase ${flightState.currentPhaseCode} (${flightState.progressPct.toFixed(2)}%) · Covered ${formatAstronomicalDistance(flightState.distanceCoveredKm, 'km')} (${formatAstronomicalDistance(flightState.distanceCoveredMiles, 'mi')}) · Fault: ${flightState.activeFault}`
    : '- Flight clock idle.'
}
${
  routePlan && routePlan.legs.length > 0
    ? `- **Locked Multi-Leg Route (${routePlan.legs.length} stops @ ${routePlan.warpFactor.toFixed(1)}c):** ${routePlan.totalDistanceLy.toLocaleString()} ly · ${formatAstronomicalDistance(routePlan.totalDistanceKm, 'km')} · ${formatAstronomicalDistance(routePlan.totalDistanceMiles, 'mi')} · ${routePlan.totalTransitLabel} · ${routePlan.totalLaunches} heavy-lift flights ($${routePlan.totalCostUsdM.toFixed(1)}M USD)`
    : '- Single-target direct corridor active.'
}
`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AETHER-WARP_Outcome_Report_${generatedAtIso.slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      id="aether-print-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 overflow-y-auto"
    >
      <div
        id="aether-print-shell"
        className="w-full max-w-4xl rounded-2xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto"
      >
        {/* Modal Action Toolbar (hidden in print / PDF) */}
        <div className="no-print px-6 py-3.5 border-b border-slate-800 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Mission Outcome Report (Printable PDF Preview)
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Click Print / Save PDF and select &ldquo;Save as PDF&rdquo; in your browser print dialog
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="px-3 py-1.5 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Export .md</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close printable report"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          id="aether-print-report"
          className="p-6 md:p-8 max-h-[80vh] overflow-y-auto space-y-6 bg-[#070b17] text-slate-100 print:bg-white print:text-slate-900"
        >
          {/* Document Header */}
          <div className="print-avoid-break border-b border-slate-800 print:border-slate-300 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 print:text-cyan-700">
                AETHER-WARP AUTONOMOUS INTERSTELLAR R&amp;D DOSSIER
              </p>
              <h1 className="text-xl font-display font-bold text-slate-100 print:text-slate-900 mt-1">
                Executive Mission Outcome Report
              </h1>
              <p className="text-xs font-mono text-slate-400 print:text-slate-600 mt-1">
                {missionPhase} · Cycle #{totalCyclesCompleted} · 24/7 Autopilot{' '}
                {autopilot24x7 ? 'ENABLED' : 'MANUAL'}
              </p>
            </div>
            <div className="text-left sm:text-right text-[11px] font-mono text-slate-400 print:text-slate-600 tabular-nums">
              <div>Generated UTC: {generatedAtIso.replace('T', ' ').slice(0, 19)}</div>
              <div>Target: {currentStar.name}</div>
              <div>
                Progress: <strong className="text-amber-300 print:text-slate-900">{missionProgress.toFixed(1)}%</strong>
              </div>
            </div>
          </div>

          {/* 1. Key Outcome Metrics */}
          <div className="print-avoid-break space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 print:text-slate-600 font-semibold">
              1. Warp Physics &amp; Feasibility Outcome
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Velocity (c · km/h · mph)
                </div>
                <div className="text-sm font-mono font-bold text-cyan-300 print:text-slate-900 mt-1 tabular-nums">
                  {warpSpeed.toFixed(1)}c · {transitLabel}
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600 tabular-nums">
                  {formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph')} · {formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph')} · ETA {arrivalDate}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Distance &amp; Fuel Mass Eq.
                </div>
                <div className="text-sm font-mono font-bold text-slate-100 print:text-slate-900 mt-1 tabular-nums">
                  {Math.round(telemetry.exoticFuelMassKg).toLocaleString()} kg
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600 tabular-nums">
                  {formatAstronomicalDistance(telemetry.distanceKm, 'km')} · {formatAstronomicalDistance(telemetry.distanceMiles, 'mi')}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Thermal &amp; Gamma Offset
                </div>
                <div className="text-sm font-mono font-bold text-amber-300 print:text-slate-900 mt-1 tabular-nums">
                  {telemetry.hawkingBubbleTempK.toFixed(1)} K
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600 tabular-nums">
                  +{telemetry.gammaBurstOffsetAu.toFixed(1)} AU ({formatAstronomicalDistance(telemetry.gammaBurstOffsetMiles, 'mi')})
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Viability / Real TRL
                </div>
                <div className="text-sm font-mono font-bold text-emerald-400 print:text-emerald-700 mt-1 tabular-nums">
                  Sim {telemetry.viability.simConfidencePct}% · TRL{' '}
                  {telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600">
                  E {telemetry.viability.energyMarginPct}% · T{' '}
                  {telemetry.viability.thermalShieldPct}% · M{' '}
                  {telemetry.viability.metricStabilityPct}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  p-B11 Fusion Power
                </div>
                <div className="text-sm font-mono font-bold text-cyan-300 print:text-slate-900 mt-1 tabular-nums">
                  {engineering.fusionPowerGw.toFixed(2)} GW
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600">
                  {engineering.wasteHeatGw.toFixed(2)} GW waste heat
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Radiator Area (1150K)
                </div>
                <div className="text-sm font-mono font-bold text-amber-300 print:text-slate-900 mt-1 tabular-nums">
                  {engineering.radiatorAreaM2.toLocaleString()} m²
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600">
                  Stefan-Boltzmann ε = 0.90
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Total Orbital Launch Mass
                </div>
                <div className="text-sm font-mono font-bold text-slate-100 print:text-slate-900 mt-1 tabular-nums">
                  {engineering.totalLaunchMassTons.toLocaleString()} t
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600 tabular-nums">
                  {engineering.heavyLiftLaunches} x 150t flights · ${engineering.launchCampaignCostUsdM.toFixed(1)}M USD
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300">
                <div className="text-[10px] font-mono text-slate-400 print:text-slate-600">
                  Crew &amp; 1550nm Optical Link
                </div>
                <div className="text-sm font-mono font-bold text-emerald-400 print:text-emerald-700 mt-1 tabular-nums">
                  {resolvedConfig.crewCount} Crew ·{' '}
                  {engineering.opticalLinkKbps >= 1000
                    ? `${(engineering.opticalLinkKbps / 1000).toFixed(2)} Mbps`
                    : `${engineering.opticalLinkKbps} kbps`}
                </div>
                <div className="text-[10px] font-mono text-slate-500 print:text-slate-600 tabular-nums">
                  {engineering.magneticStandoffTesla.toFixed(1)} T deflector · {engineering.fusionFuelBurnKg.toLocaleString()} kg p-B11
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-300 print:text-slate-700 bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 rounded-lg p-3">
              <strong className="font-mono">Bottleneck Verdict:</strong>{' '}
              {telemetry.viability.bottleneckNote}
            </p>
          </div>

          {/* 2. Speed Envelope Summary Table */}
          <div className="print-avoid-break space-y-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 print:text-slate-600 font-semibold">
              2. Projected Transit &amp; Fuel Matrix (1c – 50c for {currentStar.shortName})
            </h2>
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums border border-slate-800 print:border-slate-300">
              <thead>
                <tr className="bg-[#0b1120] print:bg-slate-100 border-b border-slate-800 print:border-slate-300 text-slate-400 print:text-slate-700">
                  <th className="py-2 px-3">Warp</th>
                  <th className="py-2 px-3">Speed (km/h · mph)</th>
                  <th className="py-2 px-3">Transit Duration</th>
                  <th className="py-2 px-3">Projected ETA</th>
                  <th className="py-2 px-3">Fuel Mass Eq.</th>
                  <th className="py-2 px-3">Temp / Sim %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 print:divide-slate-300">
                {speedBenchmarks.map((speed) => {
                  const row = computeClientTelemetry(speed, currentStar.distanceLy);
                  return (
                    <tr key={speed}>
                      <td className="py-1.5 px-3 font-semibold">{speed.toFixed(1)}c</td>
                      <td className="py-1.5 px-3">
                        {formatWarpVelocityUnit(row.apparentSpeedKph, 'kph')} · {formatWarpVelocityUnit(row.apparentSpeedMph, 'mph')}
                      </td>
                      <td className="py-1.5 px-3">
                        {formatTransitDuration(currentStar.distanceLy, speed)}
                      </td>
                      <td className="py-1.5 px-3">{formatArrivalDate(row.transitYears)}</td>
                      <td className="py-1.5 px-3">
                        {Math.round(row.exoticFuelMassKg).toLocaleString()} kg
                      </td>
                      <td className="py-1.5 px-3">
                        {row.hawkingBubbleTempK.toFixed(1)} K · {row.viability.simConfidencePct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 3. Subsystem Engineering Dossier */}
          <div className="print-avoid-break space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 print:text-slate-600 font-semibold">
              3. Subsystem Engineering Outcomes
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 print:text-slate-900">
                  PROP-ALS-09 · Alcubierre-Lentz Propulsion
                </div>
                <p className="text-slate-300 print:text-slate-700 leading-relaxed">
                  {dossier.propulsion}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1">
                <div className="font-mono font-semibold text-emerald-300 print:text-slate-900">
                  BIO-MCP-04 · Exo-Suit &amp; Radiation Liner
                </div>
                <p className="text-slate-300 print:text-slate-700 leading-relaxed">
                  {dossier.spacesuit}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1">
                <div className="font-mono font-semibold text-amber-300 print:text-slate-900">
                  COL-VNS-12 · Autonomous Seed-Ship Payload
                </div>
                <p className="text-slate-300 print:text-slate-700 leading-relaxed">
                  {dossier.colony_payload}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1">
                <div className="font-mono font-semibold text-sky-300 print:text-slate-900">
                  COM-QOP-07 · Deep-Space Optical &amp; Pulse Comms
                </div>
                <p className="text-slate-300 print:text-slate-700 leading-relaxed">
                  {dossier.communications}
                </p>
              </div>
            </div>
          </div>

          {/* 4. Scientific Grounding & Hybrid Fleet Summary */}
          <div className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-2 text-xs">
              <h3 className="font-mono font-semibold text-slate-200 print:text-slate-900">
                4. arXiv &amp; NASA Exoplanet Grounding
              </h3>
              {scienceGrounding ? (
                <>
                  <p className="font-semibold text-cyan-300 print:text-slate-900">
                    {scienceGrounding.arxivTitle}
                  </p>
                  <p className="text-slate-400 print:text-slate-700 leading-relaxed">
                    {scienceGrounding.arxivSummary}
                  </p>
                  <div className="font-mono text-[11px] text-slate-400 print:text-slate-700 pt-1 border-t border-slate-800 print:border-slate-300">
                    Exoplanet Target: {scienceGrounding.exoplanetName} ·{' '}
                    {scienceGrounding.exoplanetDistPc ?? 'N/A'} pc ·{' '}
                    {scienceGrounding.exoplanetRadiusRe ?? 'N/A'} R⊕ · T_eq{' '}
                    {scienceGrounding.exoplanetTempK ?? 'N/A'} K
                  </div>
                </>
              ) : (
                <p className="text-slate-400 print:text-slate-700 font-mono text-[11px]">
                  Awaiting live arXiv &amp; NASA Exoplanet Archive TAP sync.
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-2 text-xs">
              <h3 className="font-mono font-semibold text-slate-200 print:text-slate-900">
                5. 24/7 Hybrid AI Fleet &amp; System Readiness
              </h3>
              <div className="font-mono text-[11px] space-y-1 text-slate-300 print:text-slate-700 tabular-nums">
                <div>
                  Routing Policy: {routingStrategy.toUpperCase()} · Spend ${spentUsd.toFixed(2)} USD / $
                  {(spentUsd * USD_TO_NZD).toFixed(2)} NZD (Cap ${budgetUsd.toFixed(2)})
                </div>
                <div>
                  Audit Volume: {agentLogs.length} agent entries ·{' '}
                  {totalTokens.toLocaleString()} tokens · ${totalLoggedCostUsd.toFixed(4)} USD
                </div>
                {readinessReport && (
                  <div>
                    Stack Readiness: {readinessReport.operationalPct}% (
                    {readinessReport.workingCount}/{readinessReport.totalCount} verified subsystems)
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-mono pt-1 border-t border-slate-800 print:border-slate-300 text-slate-400 print:text-slate-700">
                {AGENT_ROLES.map((role) => (
                  <div key={role} className="truncate">
                    {role}: {agentModelMap[role]}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 5b. Live NOAA Space Weather, Flight Status & Multi-Leg Corridor */}
          {(spaceWeather || flightState || (routePlan && routePlan.legs.length > 0)) && (
            <div className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1.5">
                <h3 className="font-mono font-semibold text-slate-200 print:text-slate-900">
                  NOAA SWPC Space Weather &amp; Flight Clock
                </h3>
                <p className="text-[11px] font-mono text-sky-300 print:text-slate-800 tabular-nums">
                  {spaceWeather?.sourceStatus === 'LIVE'
                    ? `Solar Wind: ${spaceWeather.solarWindKmS ?? 'n/a'} km/s (${spaceWeather.solarWindKph?.toLocaleString() ?? 'n/a'} km/h · ${spaceWeather.solarWindMph?.toLocaleString() ?? 'n/a'} mph) · Kp ${spaceWeather.kpIndex ?? 'n/a'} (${spaceWeather.geomagneticScale}) · ${spaceWeather.protonFluxPfu ?? 'n/a'} pfu`
                    : `NOAA SWPC: ${spaceWeather?.sourceStatus ?? 'UNAVAILABLE'} — ${spaceWeather?.shieldAdvisory ?? 'Awaiting live NOAA data'}`}
                </p>
                {flightState && (
                  <p className="text-[11px] font-mono text-slate-300 print:text-slate-700 tabular-nums">
                    Flight {flightState.active ? 'RUNNING' : 'STANDBY'} ({flightState.currentPhaseCode}) · Covered{' '}
                    {formatAstronomicalDistance(flightState.distanceCoveredKm, 'km')} (
                    {formatAstronomicalDistance(flightState.distanceCoveredMiles, 'mi')}) · Fault:{' '}
                    {flightState.faultTitle ?? 'NONE'}
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300 space-y-1.5">
                <h3 className="font-mono font-semibold text-slate-200 print:text-slate-900">
                  Multi-Leg Route &amp; Stress Envelope
                </h3>
                {routePlan && routePlan.legs.length > 0 ? (
                  <p className="text-[11px] font-mono text-emerald-300 print:text-slate-800 tabular-nums">
                    {routePlan.legs.length} Legs ({routePlan.legs.map((l) => l.toName).join(' -> ')}) ·{' '}
                    {routePlan.totalDistanceLy.toLocaleString()} ly ({routePlan.totalTransitLabel}) ·{' '}
                    {routePlan.totalLaunches} flights · ${routePlan.totalCostUsdM.toFixed(1)}M USD
                  </p>
                ) : (
                  <p className="text-[11px] font-mono text-slate-400 print:text-slate-700">
                    Direct corridor locked: {currentStar.shortName} ({currentStar.distanceLy} ly).
                  </p>
                )}
                <p className="text-[10px] font-mono text-slate-400 print:text-slate-600 tabular-nums">
                  Shield {resolvedConfig.shieldThicknessCm} cm HfC Envelope: Sim 4cm=
                  {computeClientTelemetry(warpSpeed, currentStar.distanceLy, 4).viability.simConfidencePct}% · 12cm=
                  {computeClientTelemetry(warpSpeed, currentStar.distanceLy, 12).viability.simConfidencePct}% · 24cm=
                  {computeClientTelemetry(warpSpeed, currentStar.distanceLy, 24).viability.simConfidencePct}%
                </p>
              </div>
            </div>
          )}

          {/* 5. Latest Agent Outcomes */}
          {agentLogs.length > 0 && (
            <div className="print-avoid-break space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 print:text-slate-600 font-semibold">
                6. Recent Autonomous Cycle Outcomes
              </h2>
              <div className="space-y-1.5 text-xs">
                {[...agentLogs]
                  .slice(-6)
                  .reverse()
                  .map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg bg-[#0b1120] print:bg-slate-50 border border-slate-800 print:border-slate-300"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 print:text-slate-600 mb-0.5">
                        <span>
                          {log.agent}
                          {log.modelId ? ` · ${log.modelId}` : ''}
                        </span>
                        <span>
                          {log.timestamp} · {log.tokens} tok · ${Number(log.costUsd || 0).toFixed(4)}
                        </span>
                      </div>
                      <p className="text-slate-200 print:text-slate-800 leading-snug">
                        {log.message}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
