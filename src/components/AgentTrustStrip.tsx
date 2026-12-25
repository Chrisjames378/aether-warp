import { Activity, Cloud, Globe2, ShieldCheck, Sparkles } from 'lucide-react';

interface AgentTrustStripProps {
  agentCount: number;
  cycleActive: boolean;
}

/**
 * A compact, responsive status overview for the AI operations layer.
 * It deliberately distinguishes registered agents from live provider readiness.
 */
export function AgentTrustStrip({ agentCount, cycleActive }: AgentTrustStripProps) {
  return (
    <section
      aria-label="Aether Warp platform and agent status"
      className="no-print border-b border-cyan-950/70 bg-gradient-to-r from-[#07111f] via-[#0b1425] to-[#101225] px-4 py-3 lg:px-6"
    >
      <div className="mx-auto grid max-w-[1800px] grid-cols-2 gap-2 lg:grid-cols-5">
        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-cyan-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Specialist network</p>
            <p className="truncate text-xs font-semibold text-slate-100">{agentCount} registered roles</p>
            <p className="truncate text-[10px] text-slate-400">Task-routed · role-scoped tools</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-emerald-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <Activity className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Agent operations</p>
            <p className="truncate text-xs font-semibold text-slate-100">{cycleActive ? 'Cycle executing' : 'Awaiting dispatch'}</p>
            <p className="truncate text-[10px] text-slate-400">Bounded runs · human review gates</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-sky-900/50 bg-slate-950/35 px-3 py-2">\n          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400/10 text-sky-300">\n            <Cloud className="h-4 w-4" />\n          </span>\n          <div className="min-w-0">\n            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Cloudflare AI Gateway</p>\n            <p className="truncate text-xs font-semibold text-slate-100">Provisioned · routing off</p>\n            <p className="truncate text-[10px] text-slate-400">Waiting for secure server credentials</p>\n          </div>\n        </div>\n\n        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-amber-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Evidence boundary</p>
            <p className="truncate text-xs font-semibold text-slate-100">Review required</p>
            <p className="truncate text-[10px] text-slate-400">Simulation ≠ measured capability</p>
          </div>
        </div>

        <a
          href="https://aether-warp.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-violet-900/50 bg-slate-950/35 px-3 py-2 transition-colors hover:border-violet-500/60 hover:bg-violet-950/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          aria-label="Open the verified free Aether Warp Vercel domain"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300">
            <Globe2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Free project domain</p>
            <p className="truncate text-xs font-semibold text-slate-100 group-hover:text-violet-200">aether-warp.vercel.app</p>
            <p className="truncate text-[10px] text-slate-400">Verified · no domain purchase</p>
          </div>
        </a>
      </div>
    </section>
  );
}
