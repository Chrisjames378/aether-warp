import { Activity, BookOpen, Cloud, Globe2, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { SCIENCE_LEARNING_MODULES, SCIENCE_LEARNING_SOURCES } from '../shared/agentLearningCharter';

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
      <div className="mx-auto grid max-w-[1800px] grid-cols-2 gap-2 lg:grid-cols-3 2xl:grid-cols-7">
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

        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-sky-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400/10 text-sky-300">
            <Cloud className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Cloudflare AI Gateway</p>
            <p className="truncate text-xs font-semibold text-slate-100">Provisioned · routing off</p>
            <p className="truncate text-[10px] text-slate-400">Waiting for secure server credentials</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-amber-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Evidence boundary</p>
            <p className="truncate text-xs font-semibold text-slate-100">Review required</p>
            <p className="truncate text-[10px] text-slate-400">Simulation ≠ measured capability</p>
          </div>
        </div>


        <details className="group min-w-0 rounded-xl border border-violet-900/50 bg-slate-950/35 px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300">
              <BookOpen className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Science learning</span>
              <span className="block truncate text-xs font-semibold text-slate-100">7 learning modules</span>
              <span className="block truncate text-[10px] text-slate-400">NASA · cryobiology · engineering</span>
            </span>
          </summary>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto border-t border-slate-800 pt-2">
            {SCIENCE_LEARNING_MODULES.map((module) => (
              <div key={module.id}>
                <p className="text-[10px] font-semibold text-violet-200">{module.id} · {module.title}</p>
                <p className="text-[9px] leading-relaxed text-slate-400">{module.learningObjectives[0]}</p>
              </div>
            ))}
            <div className="border-t border-slate-800 pt-2">
              <p className="mb-1 text-[9px] font-mono uppercase tracking-wider text-slate-500">Reference library</p>
              {SCIENCE_LEARNING_SOURCES.map((source) => (
                <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer" className="block py-1 text-[9px] text-cyan-300 hover:text-cyan-100 underline-offset-2 hover:underline">
                  {source.organisation}: {source.title}
                </a>
              ))}
            </div>
          </div>
        </details>

        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-emerald-900/50 bg-slate-950/35 px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <HeartHandshake className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500">Agent conduct</p>
            <p className="truncate text-xs font-semibold text-slate-100">Empathy · honesty · accountability</p>
            <p className="truncate text-[10px] text-slate-400">Respectful · transparent · no false claims</p>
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
