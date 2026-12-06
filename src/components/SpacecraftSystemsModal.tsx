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
  SpacecraftEngineeringConfig,
  StarSystem,
} from '../shared/warpTypes';
import {
  computeClientTelemetry,
  computeSpacecraftEngineering,
  formatTransitDuration,
} from '../utils/warpPhysics';
import { Check, Cpu, Download, Globe, Layers, Radio, Shield, X } from 'lucide-react';

interface SpacecraftSystemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  warpSpeed: number;
  currentStar: StarSystem;
  allStars: StarSystem[];
  config: SpacecraftEngineeringConfig;
  onChangeConfig: (next: SpacecraftEngineeringConfig) => void;
  onSelectStar: (starId: string) => void;
}

export function SpacecraftSystemsModal({
  isOpen,
  onClose,
  warpSpeed,
  currentStar,
  allStars,
  config,
  onChangeConfig,
  onSelectStar,
}: SpacecraftSystemsModalProps) {
  const [tab, setTab] = useState<'sizing' | 'matrix'>('sizing');
  const metrics = useMemo(
    () =>
      computeSpacecraftEngineering(warpSpeed, currentStar.distanceLy, config),
    [warpSpeed, currentStar.distanceLy, config],
  );

  const matrixRows = useMemo(
    () =>
      allStars.map((star) => ({
        star,
        telemetry: computeClientTelemetry(warpSpeed, star.distanceLy),
        engineering: computeSpacecraftEngineering(warpSpeed, star.distanceLy, config),
        transit: formatTransitDuration(star.distanceLy, warpSpeed),
      })),
    [allStars, warpSpeed, config],
  );

  if (!isOpen) return null;

  const handleExportMatrixCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'targetSystem',
      'distanceLy',
      'spectralClass',
      'warpFactor',
      'transitDuration',
      'photonDelayYears',
      'opticalLinkKbps',
      'exoticFuelMassKg',
      'fusionPowerGw',
      'radiatorAreaM2',
      'totalLaunchMassTons',
      'heavyLiftFlights150t',
      'simConfidencePct',
      'realWorldFeasibilityPct',
    ].join(',');
    const lines = matrixRows.map(({ star, telemetry, engineering, transit }) =>
      [
        esc(star.shortName),
        star.distanceLy,
        esc(star.spectralClass),
        warpSpeed.toFixed(1),
        esc(transit),
        star.distanceLy.toFixed(2),
        engineering.opticalLinkKbps,
        Math.round(telemetry.exoticFuelMassKg),
        engineering.fusionPowerGw.toFixed(2),
        engineering.radiatorAreaM2,
        engineering.totalLaunchMassTons,
        engineering.heavyLiftLaunches,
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
      <div className="w-full max-w-4xl rounded-xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-display font-bold text-slate-100">
                Spacecraft Power, Mass Budget &amp; Readiness Envelope
              </h2>
              <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                {currentStar.shortName} · {currentStar.distanceLy.toLocaleString()} ly · Cruise {warpSpeed.toFixed(1)}c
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('sizing')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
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
              onClick={() => setTab('matrix')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
                tab === 'matrix'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Multi-Star Trade Matrix ({allStars.length})</span>
            </button>
          </div>

          {tab === 'matrix' && (
            <button
              type="button"
              onClick={handleExportMatrixCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Matrix (.csv)</span>
            </button>
          )}
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {tab === 'sizing' && (
            <>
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
                    max={32}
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

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">1550nm Optical Link Downlink</span>
                <span className="text-cyan-300 font-semibold tabular-nums flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  {metrics.opticalLinkKbps >= 1000
                    ? `${(metrics.opticalLinkKbps / 1000).toFixed(2)} Mbps`
                    : `${metrics.opticalLinkKbps} kbps`}
                </span>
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

          {tab === 'matrix' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-300">
                  Comparing all {allStars.length} catalog &amp; NASA TAP exoplanet targets at{' '}
                  <strong className="font-mono text-cyan-300">{warpSpeed.toFixed(1)}c</strong>{' '}
                  ({config.crewCount} crew · {(config.seedShipMassKg / 1000).toFixed(1)}t ISRU ·{' '}
                  {config.shieldThicknessCm} cm shield)
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  p-B11 Fusion: {metrics.fusionPowerGw.toFixed(2)} GW · Radiator:{' '}
                  {metrics.radiatorAreaM2.toLocaleString()} m²
                </span>
              </div>

              <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#060913] text-[11px] text-slate-400">
                      <th className="py-2.5 px-3">Target System</th>
                      <th className="py-2.5 px-3">Distance</th>
                      <th className="py-2.5 px-3">Transit</th>
                      <th className="py-2.5 px-3">1-Way Signal</th>
                      <th className="py-2.5 px-3">1550nm Link</th>
                      <th className="py-2.5 px-3">Fuel Eq.</th>
                      <th className="py-2.5 px-3">150t Flights</th>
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
                          </td>
                          <td className="py-2.5 px-3 text-amber-300 whitespace-nowrap">
                            {transit}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                            {star.distanceLy >= 1000
                              ? `${Math.round(star.distanceLy).toLocaleString()} yr`
                              : `${star.distanceLy.toFixed(2)} yr`}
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
                            {engineering.heavyLiftLaunches}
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
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={active}
                              onClick={() => {
                                onSelectStar(star.id);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded bg-[#060913] hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/40 text-[11px] text-cyan-300 disabled:opacity-50 inline-flex items-center gap-1"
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
        </div>
      </div>
    </div>
  );
}
