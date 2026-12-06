import { useEffect, useState } from 'react';
import { Check, Clock, Fuel, Globe, X, Zap } from 'lucide-react';
import { StarSystem } from '../shared/warpTypes';
import { computeClientTelemetry, formatTransitDuration } from '../utils/warpPhysics';

interface TransitPredictionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentStar: StarSystem;
  currentWarpSpeed: number;
  onApplyWarpSpeed: (nextWarp: number) => void;
}

const SPEED_BENCHMARKS = [1, 2, 5, 10, 15, 20, 25, 35, 50];

function formatProjectedArrivalDate(transitYears: number): string {
  const baseDate = new Date();
  if (transitYears <= 2500) {
    const msToAdd = transitYears * 365.25 * 24 * 60 * 60 * 1000;
    const arrival = new Date(baseDate.getTime() + msToAdd);
    if (!Number.isNaN(arrival.getTime())) {
      return arrival.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: transitYears < 2 ? 'numeric' : undefined,
      });
    }
  }
  const targetYear = Math.round(baseDate.getUTCFullYear() + transitYears);
  return `Year ${targetYear.toLocaleString()} CE`;
}

export function TransitPredictionDialog({
  isOpen,
  onClose,
  currentStar,
  currentWarpSpeed,
  onApplyWarpSpeed,
}: TransitPredictionDialogProps) {
  const [previewWarp, setPreviewWarp] = useState(currentWarpSpeed);

  useEffect(() => {
    if (isOpen) {
      setPreviewWarp(currentWarpSpeed);
    }
  }, [isOpen, currentWarpSpeed]);

  if (!isOpen) return null;

  const currentTelemetry = computeClientTelemetry(
    currentWarpSpeed,
    currentStar.distanceLy,
  );
  const previewTelemetry = computeClientTelemetry(
    previewWarp,
    currentStar.distanceLy,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Interstellar Transit &amp; Fuel Prediction Breakdown
              </h2>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                {currentStar.name} · {currentStar.spectralClass} · Current Warp{' '}
                {currentWarpSpeed.toFixed(1)}c
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close transit prediction dialog"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto space-y-5">
          {/* Interactive Speed Simulator Bar */}
          <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-200">
                  Interactive Warp Speed Predictor (1c – 50c)
                </span>
                <p className="text-[11px] text-slate-400">
                  Drag to preview arrival date, exotic fuel penalty, and thermal survivability before committing.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-mono font-bold text-cyan-300 tabular-nums">
                  {previewWarp.toFixed(1)}c
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onApplyWarpSpeed(previewWarp);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply {previewWarp.toFixed(1)}c</span>
                </button>
              </div>
            </div>

            <input
              type="range"
              min={1}
              max={50}
              step={0.5}
              value={previewWarp}
              onChange={(e) => setPreviewWarp(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-amber-400" />
                  <span>Transit Duration</span>
                </div>
                <div className="text-sm font-mono font-bold text-amber-300 mt-1 tabular-nums">
                  {formatTransitDuration(currentStar.distanceLy, previewWarp)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-cyan-400" />
                  <span>Projected Arrival</span>
                </div>
                <div className="text-sm font-mono font-bold text-cyan-300 mt-1 tabular-nums">
                  {formatProjectedArrivalDate(previewTelemetry.transitYears)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Fuel className="w-3 h-3 text-sky-400" />
                  <span>Exotic Fuel Eq.</span>
                </div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-1 tabular-nums">
                  {Math.round(previewTelemetry.exoticFuelMassKg).toLocaleString()} kg
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800">
                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-emerald-400" />
                  <span>Sim Integrity</span>
                </div>
                <div className="text-sm font-mono font-bold text-emerald-300 mt-1 tabular-nums">
                  {previewTelemetry.viability.simConfidencePct}% ·{' '}
                  {previewTelemetry.hawkingBubbleTempK.toFixed(1)} K
                </div>
              </div>
            </div>
          </div>

          {/* 1c - 50c Benchmark Breakdown Table */}
          <div className="rounded-xl bg-[#0b1120] border border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Warp Profile Comparison (1c – 50c)
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Baseline: {currentWarpSpeed.toFixed(1)}c (
                {Math.round(currentTelemetry.exoticFuelMassKg).toLocaleString()} kg)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#060913] text-[11px] font-mono text-slate-400">
                    <th className="py-2.5 px-3">Speed</th>
                    <th className="py-2.5 px-3">Transit Time</th>
                    <th className="py-2.5 px-3">Arrival Date</th>
                    <th className="py-2.5 px-3">Fuel Mass Eq.</th>
                    <th className="py-2.5 px-3">Hawking Temp</th>
                    <th className="py-2.5 px-3">Viability</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono tabular-nums">
                  {SPEED_BENCHMARKS.map((speed) => {
                    const row = computeClientTelemetry(speed, currentStar.distanceLy);
                    const fuelDelta = Math.round(
                      row.exoticFuelMassKg - currentTelemetry.exoticFuelMassKg,
                    );
                    const isCurrent = Math.abs(speed - currentWarpSpeed) < 0.05;

                    return (
                      <tr
                        key={speed}
                        className={
                          isCurrent
                            ? 'bg-cyan-500/10'
                            : 'hover:bg-slate-900/50 transition-colors'
                        }
                      >
                        <td className="py-2.5 px-3 font-bold text-cyan-300">
                          {speed.toFixed(1)}c
                        </td>
                        <td className="py-2.5 px-3 text-amber-300">
                          {formatTransitDuration(currentStar.distanceLy, speed)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">
                          {formatProjectedArrivalDate(row.transitYears)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">
                          {Math.round(row.exoticFuelMassKg).toLocaleString()} kg{' '}
                          <span
                            className={`text-[10px] ${
                              fuelDelta > 0
                                ? 'text-rose-400'
                                : fuelDelta < 0
                                  ? 'text-emerald-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {fuelDelta === 0
                              ? '(current)'
                              : `(${fuelDelta > 0 ? '+' : ''}${fuelDelta.toLocaleString()})`}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-sky-300">
                          {row.hawkingBubbleTempK.toFixed(1)} K
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={
                              row.viability.simConfidencePct >= 75
                                ? 'text-emerald-400'
                                : row.viability.simConfidencePct >= 50
                                  ? 'text-amber-300'
                                  : 'text-rose-400'
                            }
                          >
                            {row.viability.simConfidencePct}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={isCurrent}
                            onClick={() => {
                              onApplyWarpSpeed(speed);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-[#060913] hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/40 text-[11px] text-cyan-300 disabled:opacity-40"
                          >
                            {isCurrent ? 'Active' : 'Select'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
