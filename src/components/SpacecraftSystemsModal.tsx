import { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  MultiLegRoutePlan,
  SpacecraftEngineeringConfig,
  SpaceWeatherSnapshot,
  StarSystem,
  USD_TO_NZD,
} from '../shared/warpTypes';
import {
  computeClientTelemetry,
  computeMultiLegRoutePlan,
  computeSpacecraftEngineering,
  computeThermalCostHeatmap,
  computeTrajectoryProfile,
  formatAstronomicalDistance,
  formatScaledMagnitude,
  formatTransitDuration,
  formatWarpVelocityUnit,
  HEATMAP_SHIELD_COLS,
  HEATMAP_WARP_ROWS,
} from '../utils/warpPhysics';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CloudSun,
  Cpu,
  Download,
  Flame,
  Globe,
  Layers,
  Navigation,
  Plus,
  Radio,
  Route,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

interface SpacecraftSystemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  warpSpeed: number;
  currentStar: StarSystem;
  allStars: StarSystem[];
  config: SpacecraftEngineeringConfig;
  spaceWeather?: SpaceWeatherSnapshot | null;
  routePlan?: MultiLegRoutePlan | null;
  onChangeConfig: (next: SpacecraftEngineeringConfig) => void;
  onSelectStar: (starId: string) => void;
  onApplyWarpAndShield?: (warpFactor: number, shieldCm: number) => void;
  onSaveRoutePlan?: (starIds: string[]) => Promise<void>;
  onOptimizeEnvelope?: () => Promise<void>;
}

type HeatmapMetric = 'sim' | 'temp' | 'flux' | 'cost';

export function SpacecraftSystemsModal({
  isOpen,
  onClose,
  warpSpeed,
  currentStar,
  allStars,
  config,
  spaceWeather,
  routePlan,
  onChangeConfig,
  onSelectStar,
  onApplyWarpAndShield,
  onSaveRoutePlan,
  onOptimizeEnvelope,
}: SpacecraftSystemsModalProps) {
  const [tab, setTab] = useState<'sizing' | 'trajectory' | 'matrix' | 'heatmap' | 'route'>(
    'sizing',
  );
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>('sim');
  const [routeIds, setRouteIds] = useState<string[]>(() =>
    routePlan?.legs?.length
      ? routePlan.legs.map((l) => l.toStarId)
      : allStars.slice(0, 3).map((s) => s.id),
  );
  const [addWaypointId, setAddWaypointId] = useState<string>(allStars[0]?.id ?? 'proxima-b');
  const [savingRoute, setSavingRoute] = useState(false);
  const currentTelemetry = useMemo(
    () => computeClientTelemetry(warpSpeed, currentStar.distanceLy, config.shieldThicknessCm),
    [warpSpeed, currentStar.distanceLy, config.shieldThicknessCm],
  );
  const metrics = useMemo(
    () =>
      computeSpacecraftEngineering(warpSpeed, currentStar.distanceLy, config),
    [warpSpeed, currentStar.distanceLy, config],
  );
  const trajectory = useMemo(
    () => computeTrajectoryProfile(warpSpeed, currentStar.distanceLy, config.shieldThicknessCm),
    [warpSpeed, currentStar.distanceLy, config.shieldThicknessCm],
  );

  const matrixRows = useMemo(
    () =>
      allStars.map((star) => ({
        star,
        telemetry: computeClientTelemetry(warpSpeed, star.distanceLy, config.shieldThicknessCm),
        engineering: computeSpacecraftEngineering(warpSpeed, star.distanceLy, config),
        transit: formatTransitDuration(star.distanceLy, warpSpeed),
      })),
    [allStars, warpSpeed, config],
  );

  const heatmapCells = useMemo(
    () => computeThermalCostHeatmap(currentStar.distanceLy, config),
    [currentStar.distanceLy, config],
  );

  const selectedRouteStars = useMemo(() => {
    const out: StarSystem[] = [];
    for (const id of routeIds) {
      const m = allStars.find((s) => s.id === id);
      if (m) out.push(m);
    }
    return out.length > 0 ? out : [currentStar];
  }, [routeIds, allStars, currentStar]);

  const liveRoutePreview = useMemo(
    () => computeMultiLegRoutePlan(selectedRouteStars, warpSpeed, config),
    [selectedRouteStars, warpSpeed, config],
  );

  if (!isOpen) return null;

  const getHeatmapCellStyle = (value: number, metric: HeatmapMetric): string => {
    if (metric === 'sim') {
      if (value >= 95) return 'bg-emerald-500/25 border-emerald-500/50 text-emerald-200';
      if (value >= 80) return 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200';
      if (value >= 60) return 'bg-amber-500/20 border-amber-500/40 text-amber-200';
      return 'bg-rose-500/25 border-rose-500/50 text-rose-200';
    }
    if (metric === 'temp') {
      if (value <= 30) return 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200';
      if (value <= 75) return 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200';
      if (value <= 140) return 'bg-amber-500/20 border-amber-500/40 text-amber-200';
      return 'bg-rose-500/25 border-rose-500/50 text-rose-200';
    }
    if (metric === 'flux') {
      if (value <= 150) return 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200';
      if (value <= 650) return 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200';
      if (value <= 1800) return 'bg-amber-500/20 border-amber-500/40 text-amber-200';
      return 'bg-rose-500/25 border-rose-500/50 text-rose-200';
    }
    if (value <= 60) return 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200';
    if (value <= 110) return 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200';
    if (value <= 160) return 'bg-amber-500/20 border-amber-500/40 text-amber-200';
    return 'bg-rose-500/25 border-rose-500/50 text-rose-200';
  };

  const handleExportHeatmapCsv = () => {
    const header = [
      'warpFactorC',
      'shieldThicknessCm',
      'simConfidencePct',
      'hawkingTempK',
      'bowShockKwM2',
      'launchCampaignCostUsdM',
      'realWorldFeasibilityPct',
    ].join(',');
    const rows = heatmapCells.map((c) =>
      [
        c.warpFactor,
        c.shieldThicknessCm,
        c.simConfidencePct,
        c.hawkingTempK.toFixed(1),
        c.bowShockKwM2.toFixed(1),
        c.launchCampaignCostUsdM.toFixed(1),
        c.realWorldFeasibilityPct.toFixed(1),
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AETHER-WARP_Stress_Heatmap_${currentStar.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportRouteCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'legIndex',
      'from',
      'to',
      'legDistanceLy',
      'legDistanceKm',
      'legDistanceMiles',
      'transitDuration',
      'exoticFuelKg',
      'pb11BurnKg',
      'opticalRelayYears',
      'launches',
      'costUsdM',
    ].join(',');
    const rows = liveRoutePreview.legs.map((l) =>
      [
        l.legIndex,
        esc(l.fromName),
        esc(l.toName),
        l.legDistanceLy,
        Math.round(l.legDistanceKm),
        Math.round(l.legDistanceMiles),
        esc(l.transitDuration),
        l.exoticFuelMassKg,
        l.fusionFuelBurnKg,
        l.opticalRelayLatencyYears,
        l.heavyLiftLaunches,
        l.legCostUsdM.toFixed(1),
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AETHER-WARP_MultiLeg_Route_${warpSpeed.toFixed(1)}c.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveRoute = async () => {
    if (!onSaveRoutePlan || savingRoute || routeIds.length === 0) return;
    setSavingRoute(true);
    try {
      await onSaveRoutePlan(routeIds);
    } finally {
      setSavingRoute(false);
    }
  };

  const handleExportMatrixCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'targetSystem',
      'distanceLy',
      'distanceKm',
      'distanceMiles',
      'spectralClass',
      'warpFactor',
      'speedKph',
      'speedMph',
      'transitDuration',
      'photonDelayYears',
      'opticalLinkKbps',
      'exoticFuelMassKg',
      'fusionPowerGw',
      'radiatorAreaM2',
      'totalLaunchMassTons',
      'heavyLiftFlights150t',
      'launchCampaignCostUsdM',
      'magneticStandoffTesla',
      'simConfidencePct',
      'realWorldFeasibilityPct',
    ].join(',');
    const lines = matrixRows.map(({ star, telemetry, engineering, transit }) =>
      [
        esc(star.shortName),
        star.distanceLy,
        Math.round(telemetry.distanceKm),
        Math.round(telemetry.distanceMiles),
        esc(star.spectralClass),
        warpSpeed.toFixed(1),
        Math.round(telemetry.apparentSpeedKph),
        Math.round(telemetry.apparentSpeedMph),
        esc(transit),
        star.distanceLy.toFixed(2),
        engineering.opticalLinkKbps,
        Math.round(telemetry.exoticFuelMassKg),
        engineering.fusionPowerGw.toFixed(2),
        engineering.radiatorAreaM2,
        engineering.totalLaunchMassTons,
        engineering.heavyLiftLaunches,
        engineering.launchCampaignCostUsdM.toFixed(1),
        engineering.magneticStandoffTesla.toFixed(1),
        telemetry.viability.simConfidencePct,
        telemetry.viability.realWorldFeasibilityPct.toFixed(1),
      ].join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AETHER-WARP_MultiStar_Trade_Matrix_${warpSpeed.toFixed(1)}c.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-display font-bold text-slate-100">
                Spacecraft Power, Mass Budget &amp; Readiness Envelope
              </h2>
              <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                {currentStar.shortName} · {currentStar.distanceLy.toLocaleString()} ly ({formatAstronomicalDistance(currentTelemetry.distanceKm, 'km')} · {formatAstronomicalDistance(currentTelemetry.distanceMiles, 'mi')}) · {warpSpeed.toFixed(1)}c ({formatWarpVelocityUnit(currentTelemetry.apparentSpeedKph, 'kph')} · {formatWarpVelocityUnit(currentTelemetry.apparentSpeedMph, 'mph')})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close spacecraft systems lab"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-800 bg-[#070b17] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('sizing')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === 'sizing'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Sizing &amp; 6-Axis Radar</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('trajectory')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === 'trajectory'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Trajectory &amp; Economics</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('matrix')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === 'matrix'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Trade Matrix ({allStars.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('heatmap')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === 'heatmap'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>1c–50c Heatmap</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('route')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === 'route'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              <span>Multi-Leg Route</span>
            </button>
          </div>

          {tab === 'matrix' && (
            <button
              type="button"
              onClick={handleExportMatrixCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Matrix (.csv)</span>
            </button>
          )}
          {tab === 'heatmap' && (
            <button
              type="button"
              onClick={handleExportHeatmapCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Heatmap (.csv)</span>
            </button>
          )}
          {tab === 'route' && (
            <button
              type="button"
              onClick={handleExportRouteCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Route (.csv)</span>
            </button>
          )}
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {tab === 'sizing' && (
            <>
              {spaceWeather && (
                <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CloudSun className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="font-semibold text-slate-200">
                      NOAA SWPC Departure Corridor ({spaceWeather.sourceStatus})
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {spaceWeather.shieldAdvisory}
                    </span>
                  </div>
                  {spaceWeather.sourceStatus === 'LIVE' && (
                    <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
                      {spaceWeather.solarWindKmS ?? 'n/a'} km/s · {spaceWeather.geomagneticScale} ·{' '}
                      {spaceWeather.protonFluxPfu ?? 'n/a'} pfu
                    </span>
                  )}
                </div>
              )}
              {/* Interactive Spacecraft Sizing Controls + 6-Axis Readiness Radar */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 p-4 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  Orbital Assembly Sizing Parameters
                </h3>
                <p className="text-xs text-slate-400">
                  Adjust crew complement, ISRU payload mass, and BNNT/HfC shielding thickness to compute Stefan-Boltzmann radiator area and heavy-lift launch count.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Crew Complement (0 = Robotic)</span>
                    <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                      {config.crewCount} crew
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={config.crewCount}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        crewCount: Number(e.target.value),
                      })
                    }
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">ISRU Seed-Ship Payload Mass</span>
                    <span className="font-mono font-semibold text-amber-300 tabular-nums">
                      {(config.seedShipMassKg / 1000).toFixed(1)} t ({config.seedShipMassKg.toLocaleString()} kg)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10000}
                    max={80000}
                    step={1400}
                    value={config.seedShipMassKg}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        seedShipMassKg: Number(e.target.value),
                      })
                    }
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">BNNT / HfC Forward Shield Thickness</span>
                    <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                      {config.shieldThicknessCm} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={40}
                    step={1}
                    value={config.shieldThicknessCm}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        shieldThicknessCm: Number(e.target.value),
                      })
                    }
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px]">
                    1550nm Optical Link Downlink
                  </span>
                  <span className="text-cyan-300 font-semibold tabular-nums flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" />
                    {metrics.opticalLinkKbps >= 1000
                      ? `${(metrics.opticalLinkKbps / 1000).toFixed(2)} Mbps`
                      : `${metrics.opticalLinkKbps} kbps`}
                  </span>
                </div>
                {onOptimizeEnvelope && (
                  <button
                    type="button"
                    onClick={() => void onOptimizeEnvelope()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-mono text-emerald-300 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Solve 100% Sim Integrity</span>
                  </button>
                )}
              </div>
            </div>

            {/* 6-Axis Radar Envelope */}
            <div className="lg:col-span-6 p-4 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  6-Axis Subsystem Calibration Envelope
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  0 – 100 Margin
                </span>
              </div>

              <div className="w-full h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={metrics.radarProfile}>
                    <PolarGrid stroke="#1e293b" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: '#64748b', fontSize: 9 }}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0c1220',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Radar
                      name="System Margin (%)"
                      dataKey="score"
                      stroke="#22d3ee"
                      strokeWidth={2}
                      fill="#06b6d4"
                      fillOpacity={0.22}
                      isAnimationActive={false}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Power, Thermal Radiator & LEO Heavy-Lift Assembly Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400">
                p-B11 Fusion Output
              </div>
              <div className="text-xl font-mono font-bold text-cyan-300 mt-1 tabular-nums">
                {metrics.fusionPowerGw.toFixed(2)} GW
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                {metrics.wasteHeatGw.toFixed(2)} GW waste heat
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400">
                Radiator Area (1150 K)
              </div>
              <div className="text-xl font-mono font-bold text-amber-300 mt-1 tabular-nums">
                {metrics.radiatorAreaM2.toLocaleString()} m²
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                Stefan-Boltzmann ε = 0.90
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400">
                Total Launch Mass
              </div>
              <div className="text-xl font-mono font-bold text-slate-100 mt-1 tabular-nums">
                {metrics.totalLaunchMassTons.toLocaleString()} t
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                {metrics.totalDryMassKg.toLocaleString()} kg dry
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400">
                LEO Orbital Launches
              </div>
              <div className="text-xl font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                {metrics.heavyLiftLaunches} flights
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                @ 150 t Starship heavy-lift
              </div>
            </div>
          </div>

          {/* Mass Allocation Table */}
          <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Spacecraft Mass Allocation Breakdown
              </span>
              <span className="font-mono text-slate-400 tabular-nums">
                142m Titanium-Carbon Spine
              </span>
            </div>
            <div className="divide-y divide-slate-800 text-xs font-mono">
              {[
                {
                  label: 'Primary Hull, Twin 28T REBCO Toroids & Radiators',
                  massKg: metrics.hullAndCoilsKg,
                },
                {
                  label: `Forward Parabolic Shield & BNNT Liner (${config.shieldThicknessCm} cm)`,
                  massKg: metrics.shieldMassKg,
                },
                {
                  label: `Centrifugal Habitat Ring & ECLSS (${config.crewCount} Crew)`,
                  massKg: metrics.crewAndHabitatKg,
                },
                {
                  label: 'Autonomous Von Neumann ISRU Seed-Ship Payload',
                  massKg: metrics.seedShipMassKg,
                },
              ].map((row) => {
                const pct = ((row.massKg / metrics.totalDryMassKg) * 100).toFixed(1);
                return (
                  <div
                    key={row.label}
                    className="px-4 py-2.5 flex items-center justify-between gap-4"
                  >
                    <span className="text-slate-300 font-sans flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      {row.label}
                    </span>
                    <span className="text-slate-100 tabular-nums shrink-0">
                      {row.massKg.toLocaleString()} kg{' '}
                      <span className="text-slate-500">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
            </>
          )}

          {tab === 'trajectory' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[11px] font-mono text-slate-400">
                    LEO Launch Campaign
                  </div>
                  <div className="text-xl font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                    ${metrics.launchCampaignCostUsdM.toFixed(1)}M USD
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    ${(metrics.launchCampaignCostUsdM * USD_TO_NZD).toFixed(1)}M NZD ({metrics.heavyLiftLaunches} flights)
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[11px] font-mono text-slate-400">
                    p-B11 Fusion Propellant
                  </div>
                  <div className="text-xl font-mono font-bold text-cyan-300 mt-1 tabular-nums">
                    {metrics.fusionFuelBurnKg.toLocaleString()} kg
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {metrics.fusionPowerGw.toFixed(2)} GW continuous burn
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[11px] font-mono text-slate-400">
                    Magnetic Bow Standoff
                  </div>
                  <div className="text-xl font-mono font-bold text-amber-300 mt-1 tabular-nums">
                    {metrics.magneticStandoffTesla.toFixed(1)} T
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    ISM Flux {formatScaledMagnitude(currentTelemetry.bowShockFluxWm2 / 1000)} kW/m²
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[11px] font-mono text-slate-400">
                    Optical Signal Round-Trip
                  </div>
                  <div className="text-xl font-mono font-bold text-slate-100 mt-1 tabular-nums">
                    {currentTelemetry.opticalSignalRoundTripYears >= 1000
                      ? `${Math.round(currentTelemetry.opticalSignalRoundTripYears).toLocaleString()} yr`
                      : `${currentTelemetry.opticalSignalRoundTripYears.toFixed(2)} yr`}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    Earth &harr; {currentStar.shortName} photon RTT
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-x-auto">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    5-Phase Mission Trajectory Profile ({currentStar.shortName} @ {warpSpeed.toFixed(1)}c)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatWarpVelocityUnit(currentTelemetry.apparentSpeedKph, 'kph')} · {formatWarpVelocityUnit(currentTelemetry.apparentSpeedMph, 'mph')}
                  </span>
                </div>
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#060913] text-[11px] text-slate-400 whitespace-nowrap">
                      <th className="py-2.5 px-3">Phase</th>
                      <th className="py-2.5 px-3">Velocity (c)</th>
                      <th className="py-2.5 px-3">Velocity (km/h · mph)</th>
                      <th className="py-2.5 px-3">Remaining (km · mi)</th>
                      <th className="py-2.5 px-3">Elapsed</th>
                      <th className="py-2.5 px-3">Bow Temp / Flux</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {trajectory.map((wp) => (
                      <tr key={wp.phaseCode} className="hover:bg-slate-900/50 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="text-cyan-300 font-semibold">{wp.phaseCode}</span>
                          <span className="block font-sans text-[11px] text-slate-400">
                            {wp.label} ({wp.progressPct}%)
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-cyan-200 font-semibold whitespace-nowrap">
                          {wp.velocityC.toFixed(2)}c
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 whitespace-nowrap">
                          {formatWarpVelocityUnit(wp.velocityKph, 'kph')}
                          <span className="block text-[10px] text-slate-400">
                            {formatWarpVelocityUnit(wp.velocityMph, 'mph')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                          {formatAstronomicalDistance(wp.distanceRemainingKm, 'km')}
                          <span className="block text-[10px] text-slate-500">
                            {formatAstronomicalDistance(wp.distanceRemainingMiles, 'mi')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-amber-300 whitespace-nowrap">
                          {wp.elapsedYears >= 1000
                            ? `${Math.round(wp.elapsedYears).toLocaleString()} yr`
                            : `${wp.elapsedYears.toFixed(2)} yr`}
                        </td>
                        <td className="py-2.5 px-3 text-sky-300 whitespace-nowrap">
                          {wp.hawkingTempK.toFixed(1)} K
                          <span className="block text-[10px] text-slate-500">
                            {formatScaledMagnitude(wp.bowShockFluxWm2 / 1000)} kW/m²
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'matrix' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-300">
                  Comparing all {allStars.length} catalog &amp; NASA TAP exoplanet targets at{' '}
                  <strong className="font-mono text-cyan-300">{warpSpeed.toFixed(1)}c</strong>{' '}
                  ({formatWarpVelocityUnit(currentTelemetry.apparentSpeedKph, 'kph')} · {formatWarpVelocityUnit(currentTelemetry.apparentSpeedMph, 'mph')})
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  p-B11 Fusion: {metrics.fusionPowerGw.toFixed(2)} GW · Campaign: ${metrics.launchCampaignCostUsdM.toFixed(1)}M
                </span>
              </div>

              <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#060913] text-[11px] text-slate-400 whitespace-nowrap">
                      <th className="py-2.5 px-3">Target System</th>
                      <th className="py-2.5 px-3">Distance (ly · km · mi)</th>
                      <th className="py-2.5 px-3">Transit</th>
                      <th className="py-2.5 px-3">1550nm Link</th>
                      <th className="py-2.5 px-3">Fuel Eq.</th>
                      <th className="py-2.5 px-3">Flights / $M</th>
                      <th className="py-2.5 px-3">Sim / TRL</th>
                      <th className="py-2.5 px-3 text-right">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {matrixRows.map(({ star, telemetry, engineering, transit }) => {
                      const active = star.id === currentStar.id;
                      return (
                        <tr
                          key={star.id}
                          className={
                            active
                              ? 'bg-cyan-500/10'
                              : 'hover:bg-slate-900/50 transition-colors'
                          }
                        >
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-100 whitespace-nowrap">
                            {star.shortName}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                            {star.distanceLy.toLocaleString()} ly
                            <span className="block text-[10px] text-slate-500">
                              {formatAstronomicalDistance(telemetry.distanceKm, 'km')} · {formatAstronomicalDistance(telemetry.distanceMiles, 'mi')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-amber-300 whitespace-nowrap">
                            {transit}
                          </td>
                          <td className="py-2.5 px-3 text-cyan-300 whitespace-nowrap">
                            {engineering.opticalLinkKbps >= 1000
                              ? `${(engineering.opticalLinkKbps / 1000).toFixed(2)} Mbps`
                              : `${engineering.opticalLinkKbps} kbps`}
                          </td>
                          <td className="py-2.5 px-3 text-slate-200 whitespace-nowrap">
                            {Math.round(telemetry.exoticFuelMassKg).toLocaleString()} kg
                          </td>
                          <td className="py-2.5 px-3 text-emerald-300 whitespace-nowrap">
                            {engineering.heavyLiftLaunches} · ${engineering.launchCampaignCostUsdM.toFixed(0)}M
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="text-emerald-400">
                              {telemetry.viability.simConfidencePct}%
                            </span>
                            <span className="text-slate-600"> / </span>
                            <span className="text-amber-300">
                              {telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={active}
                              onClick={() => {
                                onSelectStar(star.id);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded bg-[#060913] hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/40 text-[11px] text-cyan-300 disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{active ? 'Active' : 'Lock'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'heatmap' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-100">
                    1c – 50c Velocity &times; Shield Thickness Stress Envelope
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Click any cell to lock that exact warp velocity and forward HfC/BNNT shield thickness on the live spacecraft.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-[#060913] p-1 rounded-lg border border-slate-800 text-[11px] font-mono">
                  {(
                    [
                      { id: 'sim', label: 'Sim %' },
                      { id: 'temp', label: 'Temp K' },
                      { id: 'flux', label: 'Flux kW/m²' },
                      { id: 'cost', label: 'Cost $M' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setHeatmapMetric(m.id)}
                      className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                        heatmapMetric === m.id
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Discrete Scale Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>
                  Active Envelope: <strong className="text-cyan-300">{warpSpeed.toFixed(1)}c</strong> &times;{' '}
                  <strong className="text-emerald-300">{config.shieldThicknessCm} cm HfC</strong>
                </span>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-500/60" />
                    Nominal
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-cyan-500/35 border border-cyan-500/50" />
                    Moderate
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-amber-500/35 border border-amber-500/50" />
                    Stressed
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-rose-500/40 border border-rose-500/60" />
                    Critical
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-3 overflow-x-auto">
                <div className="min-w-[640px] space-y-1.5 font-mono text-xs tabular-nums">
                  <div className="grid grid-cols-8 gap-1.5 text-[11px] text-slate-400 pb-1 border-b border-slate-800">
                    <div className="px-2 py-1">Warp \ Shield</div>
                    {HEATMAP_SHIELD_COLS.map((cm) => (
                      <div key={cm} className="text-center py-1 text-slate-300 font-semibold">
                        {cm} cm
                      </div>
                    ))}
                  </div>

                  {HEATMAP_WARP_ROWS.map((warpRow) => (
                    <div key={warpRow} className="grid grid-cols-8 gap-1.5 items-stretch">
                      <div className="px-2 py-2.5 rounded bg-[#060913] border border-slate-800 text-cyan-300 font-semibold flex items-center">
                        {warpRow}c
                      </div>
                      {HEATMAP_SHIELD_COLS.map((shieldCol) => {
                        const cell = heatmapCells.find(
                          (c) =>
                            c.warpFactor === warpRow &&
                            c.shieldThicknessCm === shieldCol,
                        );
                        if (!cell) return null;
                        const val =
                          heatmapMetric === 'sim'
                            ? cell.simConfidencePct
                            : heatmapMetric === 'temp'
                              ? cell.hawkingTempK
                              : heatmapMetric === 'flux'
                                ? cell.bowShockKwM2
                                : cell.launchCampaignCostUsdM;
                        const label =
                          heatmapMetric === 'sim'
                            ? `${cell.simConfidencePct}%`
                            : heatmapMetric === 'temp'
                              ? `${cell.hawkingTempK.toFixed(0)}K`
                              : heatmapMetric === 'flux'
                                ? `${Math.round(cell.bowShockKwM2)}`
                                : `$${cell.launchCampaignCostUsdM.toFixed(0)}M`;
                        const isSelected =
                          Math.abs(warpSpeed - warpRow) < 0.5 &&
                          Math.abs(config.shieldThicknessCm - shieldCol) <= 2;

                        return (
                          <button
                            key={`${warpRow}-${shieldCol}`}
                            type="button"
                            onClick={() => onApplyWarpAndShield?.(warpRow, shieldCol)}
                            title={`${warpRow}c × ${shieldCol}cm · Sim ${cell.simConfidencePct}% · ${cell.hawkingTempK.toFixed(1)}K · ${cell.bowShockKwM2} kW/m² · $${cell.launchCampaignCostUsdM.toFixed(1)}M`}
                            className={`py-2 px-1 rounded border text-center transition-all hover:scale-[1.03] cursor-pointer ${getHeatmapCellStyle(val, heatmapMetric)} ${
                              isSelected ? 'ring-2 ring-cyan-300 ring-offset-1 ring-offset-[#0b1120]' : ''
                            }`}
                          >
                            <div className="font-bold text-xs">{label}</div>
                            <div className="text-[9px] opacity-80">
                              TRL {cell.realWorldFeasibilityPct.toFixed(1)}%
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'route' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-display font-semibold text-slate-100">
                      Multi-Leg Interstellar Star-Hopping &amp; Optical Relay Planner
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Chain target systems sequentially at {warpSpeed.toFixed(1)}c to size total p-B11 propellant burn, 1550 nm relay latency, and LEO heavy-lift flights.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRouteIds(allStars.slice(0, 3).map((s) => s.id))}
                      className="px-3 py-1.5 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-amber-300 whitespace-nowrap"
                    >
                      Grand Tour Preset
                    </button>
                    {onSaveRoutePlan && (
                      <button
                        type="button"
                        disabled={savingRoute || routeIds.length === 0}
                        onClick={() => void handleSaveRoute()}
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingRoute ? 'Locking...' : 'Lock Route on Server'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Add Waypoint Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={addWaypointId}
                    onChange={(e) => setAddWaypointId(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {allStars.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={routeIds.length >= 10}
                    onClick={() =>
                      setRouteIds((prev) =>
                        prev.length < 10 ? [...prev, addWaypointId] : prev,
                      )
                    }
                    className="px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-mono text-emerald-300 flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Append Stop</span>
                  </button>
                </div>

                {/* Ordered Waypoint Pills Row */}
                <div className="space-y-1.5">
                  {selectedRouteStars.map((st, idx) => (
                    <div
                      key={`${st.id}-${idx}`}
                      className="px-3 py-2 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between gap-2 text-xs font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-cyan-400 font-semibold">LEG {idx + 1}</span>
                        <span className="text-slate-200 font-sans font-medium truncate">
                          {st.shortName}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          ({st.distanceLy.toLocaleString()} ly from Earth)
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setRouteIds((prev) => {
                              if (idx === 0) return prev;
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          aria-label="Move leg up"
                          className="p-1 rounded bg-[#0b1120] border border-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === selectedRouteStars.length - 1}
                          onClick={() =>
                            setRouteIds((prev) => {
                              if (idx >= prev.length - 1) return prev;
                              const next = [...prev];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })
                          }
                          aria-label="Move leg down"
                          className="p-1 rounded bg-[#0b1120] border border-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={selectedRouteStars.length <= 1}
                          onClick={() =>
                            setRouteIds((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove leg"
                          className="p-1 rounded bg-[#0b1120] border border-slate-700 text-rose-400 hover:text-rose-300 disabled:opacity-30"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Route Totals Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Total Corridor</div>
                  <div className="text-base font-mono font-bold text-cyan-300 mt-1 tabular-nums">
                    {liveRoutePreview.totalDistanceLy.toLocaleString()} ly
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {formatAstronomicalDistance(liveRoutePreview.totalDistanceKm, 'km')} ·{' '}
                    {formatAstronomicalDistance(liveRoutePreview.totalDistanceMiles, 'mi')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Cumulative Transit</div>
                  <div className="text-base font-mono font-bold text-amber-300 mt-1 tabular-nums">
                    {liveRoutePreview.totalTransitLabel}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    Max 1550nm Relay Hop: {liveRoutePreview.maxOpticalRelayHopYears.toFixed(1)} yr
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Cumulative Fuel &amp; Burn</div>
                  <div className="text-base font-mono font-bold text-slate-100 mt-1 tabular-nums">
                    {liveRoutePreview.totalExoticFuelKg.toLocaleString()} kg eq
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {liveRoutePreview.totalFusionBurnKg.toLocaleString()} kg p-B11 burn
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0b1120] border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Campaign Budget</div>
                  <div className="text-base font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                    ${liveRoutePreview.totalCostUsdM.toFixed(1)}M USD
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    ${liveRoutePreview.totalCostNzdM.toFixed(1)}M NZD ({liveRoutePreview.totalLaunches} flights)
                  </div>
                </div>
              </div>

              {/* Leg Breakdown Table */}
              <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#060913] text-[11px] text-slate-400 whitespace-nowrap">
                      <th className="py-2.5 px-3">Leg</th>
                      <th className="py-2.5 px-3">Corridor</th>
                      <th className="py-2.5 px-3">Distance (ly · km · mi)</th>
                      <th className="py-2.5 px-3">Transit</th>
                      <th className="py-2.5 px-3">1550nm Hop</th>
                      <th className="py-2.5 px-3">Flights / $M</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {liveRoutePreview.legs.map((leg) => (
                      <tr key={leg.legIndex} className="hover:bg-slate-900/50">
                        <td className="py-2.5 px-3 text-cyan-300 font-semibold">
                          #{leg.legIndex}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-200 whitespace-nowrap">
                          {leg.fromName} &rarr; <strong>{leg.toName}</strong>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                          {leg.legDistanceLy.toLocaleString()} ly
                          <span className="block text-[10px] text-slate-500">
                            {formatAstronomicalDistance(leg.legDistanceKm, 'km')} ·{' '}
                            {formatAstronomicalDistance(leg.legDistanceMiles, 'mi')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-amber-300 whitespace-nowrap">
                          {leg.transitDuration}
                        </td>
                        <td className="py-2.5 px-3 text-sky-300 whitespace-nowrap">
                          {leg.opticalRelayLatencyYears.toFixed(1)} yr
                        </td>
                        <td className="py-2.5 px-3 text-emerald-300 whitespace-nowrap">
                          {leg.heavyLiftLaunches} · ${leg.legCostUsdM.toFixed(1)}M
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
