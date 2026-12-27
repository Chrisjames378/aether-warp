import { CRYOSLEEP_RESEARCH_WORKSTREAMS, createCryosleepResearchBrief } from '../shared/cryosleepResearchFramework';

const maturityLabel = {
  'established-adjacent-science': 'Adjacent science',
  'early-research': 'Early research',
  'unsolved-human-application': 'Unsolved for humans',
} as const;

export function CryosleepResearchPanel() {
  const brief = createCryosleepResearchBrief();
  return <details className="rounded-lg border border-violet-800/70 p-3">
    <summary className="cursor-pointer text-[11px] font-semibold text-violet-200">07 · Cryosleep research programme</summary>
    <p className="mt-2 text-[9px] leading-relaxed text-slate-400">Evidence map for AI research agents. It separates adjacent science from unresolved human applications; it is not a medical design or treatment protocol.</p>
    <p className="mt-2 text-[9px] text-slate-300">{brief.aspirationalTarget}</p>
    <p className="mt-1 text-[9px] text-cyan-200">{brief.successMetric}</p>
    <div className="mt-3 space-y-2">
      {CRYOSLEEP_RESEARCH_WORKSTREAMS.map((item) => <div key={item.id} className="rounded border border-slate-800 bg-slate-950/60 p-2">
        <div className="flex flex-wrap items-center justify-between gap-1"><p className="text-[10px] font-semibold text-slate-200">{item.title}</p><span className="text-[8px] text-violet-200">{maturityLabel[item.maturity]}</span></div>
        <p className="mt-1 text-[9px] text-slate-400">{item.coreQuestion}</p>
      </div>)}
    </div>
    <div className="mt-3 rounded border border-amber-900/60 bg-amber-950/20 p-2">
      <p className="text-[10px] font-semibold text-amber-200">Human cryosleep: not demonstrated</p>
      <p className="mt-1 text-[9px] text-slate-400">{brief.decisionRule}</p>
    </div>
  </details>;
}
