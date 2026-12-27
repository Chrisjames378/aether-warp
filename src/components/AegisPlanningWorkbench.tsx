import { useMemo, useState } from 'react';
import { AEGIS_YARD_FLEET } from '../shared/aegisYardFleet';
import {
  createEngineeringPlan,
  DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
} from '../shared/engineeringPlanning';

interface AegisPlanningWorkbenchProps {
  isOpen: boolean;
  onClose: () => void;
}

const usd = (value: number | null) => value === null
  ? 'Not estimated'
  : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

export function AegisPlanningWorkbench({ isOpen, onClose }: AegisPlanningWorkbenchProps) {
  const [vesselId, setVesselId] = useState(AEGIS_YARD_FLEET[0]?.id ?? '');
  const [costPerKg, setCostPerKg] = useState('0');
  const [contingencyPct, setContingencyPct] = useState('20');
  const vessel = AEGIS_YARD_FLEET.find((item) => item.id === vesselId) ?? AEGIS_YARD_FLEET[0];
  const plan = useMemo(() => {
    if (!vessel) return null;
    try {
      return createEngineeringPlan(vessel, {
        ...DEFAULT_ENGINEERING_PLAN_ASSUMPTIONS,
        costPerKgUsd: Number(costPerKg),
        contingencyPct: Number(contingencyPct),
      });
    } catch {
      return null;
    }
  }, [vessel, costPerKg, contingencyPct]);

  if (!isOpen) return null;

  const exportPlan = () => {
    if (!plan) return;
    const rows = [
      ['Phase', 'Start month', 'Duration months', 'End month'],
      ...plan.phases.map((phase) => [phase.label, phase.startMonth, phase.durationMonths, phase.endMonth]),
    ];
    const csv = [
      `Vessel,${vessel?.designation ?? ''} ${vessel?.name ?? ''}`,
      `Evidence class,${plan.evidenceClass}`,
      `Total duration months,${plan.totalDurationMonths}`,
      `Base cost USD,${plan.baseCostUsd ?? 'not estimated'}`,
      `Contingency USD,${plan.contingencyUsd ?? 'not estimated'}`,
      `Total cost USD,${plan.totalCostUsd ?? 'not estimated'}`,
      'Risk assessment,unassessed',
      '',
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${vessel?.designation.toLowerCase() ?? 'vessel'}-4d-5d-planning.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="aegis-planning-title" className="my-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-700 bg-[#080e1b] shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0c1525] px-5 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">Aegis-Yard · shared engineering model</p>
            <h2 id="aegis-planning-title" className="mt-1 text-lg font-semibold text-slate-100">4D Schedule & 5D Cost Planner</h2>
            <p className="mt-1 text-xs text-slate-400">Scenario planning from the shared vessel record; no source data is overwritten.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">Close</button>
        </header>

        <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_250px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-slate-400">
                Vessel
                <select value={vesselId} onChange={(event) => setVesselId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100">
                  {AEGIS_YARD_FLEET.map((item) => <option key={item.id} value={item.id}>{item.designation} · {item.name}</option>)}
                </select>
              </label>
              <label className="block text-xs text-slate-400">
                Assumed cost per kg (USD; 0 = unset)
                <input type="number" min="0" step="100" value={costPerKg} onChange={(event) => setCostPerKg(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" />
              </label>
              <label className="block text-xs text-slate-400">
                Contingency (%)
                <input type="number" min="0" max="100" step="1" value={contingencyPct} onChange={(event) => setContingencyPct(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" />
              </label>
            </div>

            {!plan && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">Check the cost and contingency inputs. Cost per kg must be non-negative and contingency must be between 0 and 100.</p>}
            <div className="rounded-xl border border-slate-800 bg-[#0c1525] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{vessel?.designation} · {vessel?.name}</h3>
                  <p className="mt-1 text-[11px] text-slate-400">Evidence: {plan?.evidenceClass.toUpperCase()} · Mass: {plan?.massKg?.toLocaleString() ?? 'Unknown'} kg</p>
                </div>
                <button type="button" onClick={exportPlan} className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-200">Export CSV</button>
              </div>
              <div className="mt-4 space-y-3">
                {plan?.phases.map((phase, index) => (
                  <div key={phase.id} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-800 font-mono text-xs text-cyan-300">{index + 1}</span>
                    <div>
                      <p className="text-xs font-medium text-slate-200">{phase.label}</p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-cyan-500" style={{ width: `${(phase.durationMonths / plan.totalDurationMonths) * 100}%` }} />
                      </div>
                    </div>
                    <span className="text-right font-mono text-[10px] text-slate-400">M{phase.startMonth}–{phase.endMonth} · {phase.durationMonths} mo</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-[#0c1525] p-4">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">4D duration</p>
              <p className="mt-1 font-mono text-2xl text-slate-100">{plan?.totalDurationMonths ?? '—'} <span className="text-xs text-slate-400">months</span></p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0c1525] p-4">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">5D total estimate</p>
              <p className="mt-1 break-words font-mono text-xl text-cyan-200">{usd(plan?.totalCostUsd ?? null)}</p>
              <p className="mt-1 text-[10px] text-slate-500">Base: {usd(plan?.baseCostUsd ?? null)} · contingency: {usd(plan?.contingencyUsd ?? null)}</p>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">Risk: unassessed</p>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-100/80">No risk score is inferred from source maturity or hypothesis status. A separate evidence-backed review is required.</p>
            </div>
          </aside>
        </div>
        <footer className="border-t border-slate-800 px-5 py-3 text-[10px] leading-relaxed text-slate-500">
          Planning scenario only. Costs depend on the user-entered cost-per-kg assumption; schedule durations are planning defaults, not validated forecasts, supplier quotations, certification or flight-readiness evidence.
        </footer>
      </section>
    </div>
  );
}
