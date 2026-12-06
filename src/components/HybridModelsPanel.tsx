import { useEffect, useState } from 'react';
import {
  AGENT_ROLES,
  AgentLogEntry,
  AgentRole,
  AutoRouteResult,
  HybridConsensusResult,
  HybridModelDescriptor,
  HybridModelId,
  HybridStrategy,
  SystemReadinessReport,
  TaskComplexityTier,
  USD_TO_NZD,
} from '../shared/warpTypes';
import {
  CheckCircle2,
  Cpu,
  GitBranch,
  Play,
  RefreshCw,
  Route,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { AgentEfficiencyChart } from './AgentEfficiencyChart';

interface HybridModelsPanelProps {
  models: HybridModelDescriptor[];
  routingStrategy: HybridStrategy;
  agentModelMap: Record<AgentRole, HybridModelId>;
  agentLogs: AgentLogEntry[];
  initialRoutingHistory: AutoRouteResult[];
  readinessReport: SystemReadinessReport | null;
  probingStack: boolean;
  onRunLiveProbe: () => Promise<void>;
  onUpdateRouting: (
    strategy: HybridStrategy,
    customMap?: Record<AgentRole, HybridModelId>,
  ) => Promise<void>;
  onToast: (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose',
  ) => void;
}

const AUTO_ROUTE_PRESETS: Array<{
  label: string;
  tierHint: string;
  prompt: string;
}> = [
  {
    label: 'Simple Summary',
    tierHint: 'GPT-4o Mini',
    prompt:
      'Summarize our current target star system distance and estimated transit time in one crisp sentence.',
  },
  {
    label: 'Coding Solver',
    tierHint: 'o3-mini',
    prompt:
      'Write a clean TypeScript RK4 numerical integrator function that computes the Alcubierre-Lentz shift vector gradient along a radial grid from 0m to 100m.',
  },
  {
    label: 'Deep Proof',
    tierHint: 'GPT-4o',
    prompt:
      'Provide a rigorous first-principles relativistic causality and thermal ablation architecture analysis for superluminal bow-shock mitigation during bubble collapse.',
  },
  {
    label: 'Standard Analysis',
    tierHint: 'GPT-4.1 Mini',
    prompt:
      'Compare the internal Hawking bubble temperature and exotic fuel mass requirements at 10c versus 25c for our habitat ring shielding.',
  },
];

const CONSENSUS_PRESETS = [
  'Evaluate Lentz positive-energy soliton stability and thermal bow-shock flux at current warp velocity.',
  'Audit the 29.6 kPa MCP exo-suit radiation liner against cosmic-ray spallation at target star system.',
  'Optimize deceleration gamma-burst offset and ISRU seed-ship landing mass margins.',
];

const TIER_LABELS: Record<TaskComplexityTier, { label: string; color: string }> = {
  simple: { label: 'Simple Task', color: 'text-emerald-400' },
  standard: { label: 'Standard Synthesis', color: 'text-cyan-400' },
  complex_coding: { label: 'Complex Coding / STEM', color: 'text-amber-300' },
  deep_reasoning: { label: 'Deep Architecture / Proof', color: 'text-rose-400' },
};

export function HybridModelsPanel({
  models,
  routingStrategy,
  agentModelMap,
  agentLogs,
  initialRoutingHistory,
  readinessReport,
  probingStack,
  onRunLiveProbe,
  onUpdateRouting,
  onToast,
}: HybridModelsPanelProps) {
  const [subView, setSubView] = useState<'autoroute' | 'consensus' | 'matrix'>(
    'autoroute',
  );

  // Auto-Route state
  const [autoPrompt, setAutoPrompt] = useState(AUTO_ROUTE_PRESETS[1].prompt);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [autoResult, setAutoResult] = useState<AutoRouteResult | null>(
    initialRoutingHistory[initialRoutingHistory.length - 1] ?? null,
  );
  const [history, setHistory] = useState<AutoRouteResult[]>(initialRoutingHistory);

  useEffect(() => {
    if (initialRoutingHistory.length > 0) {
      setHistory(initialRoutingHistory);
      setAutoResult(
        (prev) => prev ?? initialRoutingHistory[initialRoutingHistory.length - 1],
      );
    }
  }, [initialRoutingHistory]);

  // Consensus Lab state
  const [mode, setMode] = useState<'dual-consensus' | 'single'>('dual-consensus');
  const [primaryModel, setPrimaryModel] =
    useState<HybridModelId>('openai-gpt-4o-mini');
  const [verifierModel, setVerifierModel] =
    useState<HybridModelId>('openai-gpt-4o');
  const [consensusPrompt, setConsensusPrompt] = useState(CONSENSUS_PRESETS[0]);
  const [consensusRunning, setConsensusRunning] = useState(false);
  const [consensusError, setConsensusError] = useState<string | null>(null);
  const [consensusResult, setConsensusResult] =
    useState<HybridConsensusResult | null>(null);
  const [savingMatrix, setSavingMatrix] = useState(false);

  const handleRunAutoRoute = async () => {
    if (!autoPrompt.trim() || autoRunning) return;
    setAutoRunning(true);
    setAutoError(null);

    try {
      const res = await fetch('/api/hybrid-models/auto-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: autoPrompt.trim(),
          strategy: routingStrategy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Auto-route failed (${res.status})`);
      }
      const typed = data as AutoRouteResult;
      setAutoResult(typed);
      setHistory((prev) => [...prev.slice(-19), typed]);
      onToast(
        'Request Intelligently Routed',
        `${TIER_LABELS[typed.routing.complexityTier].label} -> ${typed.execution.modelId} (${typed.execution.latencyMs}ms)`,
        'emerald',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-route failed.';
      setAutoError(msg);
      onToast('Hybrid Router Error', msg, 'rose');
    } finally {
      setAutoRunning(false);
    }
  };

  const handleRunHybridQuery = async () => {
    if (!consensusPrompt.trim() || consensusRunning) return;
    setConsensusRunning(true);
    setConsensusError(null);

    try {
      const res = await fetch('/api/hybrid-models/consensus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: consensusPrompt.trim(),
          mode,
          primaryModel,
          verifierModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setConsensusResult(data as HybridConsensusResult);
      onToast(
        'Hybrid AI Analysis Complete',
        `${data.primary.modelId}${data.verifier ? ` + ${data.verifier.modelId}` : ''} · $${Number(data.totalCostUsd).toFixed(4)} USD`,
        'emerald',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Hybrid query failed.';
      setConsensusError(msg);
      onToast('Hybrid Model Error', msg, 'rose');
    } finally {
      setConsensusRunning(false);
    }
  };

  const handleApplyStrategyPreset = async (strategy: HybridStrategy) => {
    setSavingMatrix(true);
    try {
      await onUpdateRouting(strategy);
    } catch {
      // Error toast is already surfaced by onUpdateRouting
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleAgentModelChange = async (
    role: AgentRole,
    modelId: HybridModelId,
  ) => {
    setSavingMatrix(true);
    try {
      const updated = { ...agentModelMap, [role]: modelId };
      await onUpdateRouting('custom', updated);
    } catch {
      // Error toast is already surfaced by onUpdateRouting
    } finally {
      setSavingMatrix(false);
    }
  };

  const lightweightCount = history.filter(
    (h) =>
      h.execution.modelId === 'openai-gpt-4o-mini' ||
      h.execution.modelId === 'openai-gpt-4.1-mini' ||
      h.execution.modelId === 'gemini-3.1-flash-lite' ||
      h.execution.modelId === 'gemini-4-hydrogen-low' ||
      h.execution.modelId === 'groq-llama-3.3-70b' ||
      h.execution.modelId === 'anthropic-claude-haiku' ||
      h.execution.modelId === 'deepseek-chat' ||
      h.execution.modelId === 'ollama-local',
  ).length;
  const heavyCount = history.length - lightweightCount;

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* Sub-navigation */}
      <div className="flex items-center justify-between gap-1 bg-[#060913] p-1 rounded-lg border border-slate-800">
        <button
          type="button"
          onClick={() => setSubView('autoroute')}
          className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            subView === 'autoroute'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Route className="w-3.5 h-3.5" />
          <span>Auto-Route</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('consensus')}
          className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            subView === 'consensus'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Consensus</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('matrix')}
          className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            subView === 'matrix'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Agent Map</span>
        </button>
      </div>

      {/* Compact Live Stack Working Percentage Banner */}
      {readinessReport && (
        <div className="px-3 py-2 rounded-xl bg-[#060913] border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-300 font-medium">
                Live Stack Working
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  readinessReport.operationalPct === 100
                    ? 'text-emerald-400'
                    : readinessReport.operationalPct >= 75
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              >
                {readinessReport.operationalPct}% ({readinessReport.workingCount}/
                {readinessReport.totalCount})
              </span>
            </div>
            <button
              type="button"
              disabled={probingStack}
              onClick={() => void onRunLiveProbe()}
              className="px-2.5 py-1 rounded-md bg-[#0c1220] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-cyan-300 flex items-center gap-1 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${probingStack ? 'animate-spin' : ''}`}
              />
              <span>{probingStack ? 'Probing...' : 'Verify Live'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
            {readinessReport.checks.map((item) => (
              <div
                key={item.id}
                title={item.detail}
                className="flex items-center gap-1.5 truncate text-slate-400"
              >
                {item.working ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                )}
                <span className="truncate">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subView === 'autoroute' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">
                Intelligent Request Router
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Policy: {routingStrategy.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {AUTO_ROUTE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setAutoPrompt(preset.prompt)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0c1220] hover:bg-slate-800 border border-slate-800 text-left transition-colors"
                >
                  <div className="text-[11px] font-medium text-slate-200 truncate">
                    {preset.label}
                  </div>
                  <div className="text-[10px] font-mono text-cyan-400">
                    Target: {preset.tierHint}
                  </div>
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={autoPrompt}
              onChange={(e) => setAutoPrompt(e.target.value)}
              placeholder="Enter any simple question, coding challenge, or deep architectural prompt..."
              className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-400 resize-none"
            />

            <button
              type="button"
              disabled={autoRunning || !autoPrompt.trim()}
              onClick={handleRunAutoRoute}
              className="w-full py-2 px-4 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 text-emerald-200 border border-emerald-500/40 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {autoRunning
                  ? 'Classifying & Executing...'
                  : 'Classify & Route Request'}
              </span>
            </button>
          </div>

          {autoError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
              <p className="font-semibold text-rose-300">Routing Error</p>
              <p className="mt-1 font-mono text-[11px]">{autoError}</p>
            </div>
          )}

          {autoResult && (
            <div className="space-y-2.5">
              {/* Classifier Telemetry Card */}
              <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-400">
                    Classifier · {autoResult.routing.classifierModel} (0 out tok)
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    {autoResult.routing.classifierLatencyMs}ms
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      TIER_LABELS[autoResult.routing.complexityTier].color
                    }`}
                  >
                    {TIER_LABELS[autoResult.routing.complexityTier].label}
                  </span>
                  <span className="text-xs font-mono text-cyan-300 font-semibold">
                    &rarr; {autoResult.execution.modelId}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>
                    Conf: {(autoResult.routing.confidence * 100).toFixed(0)}%
                  </span>
                  <span>·</span>
                  <span>
                    Score: {(autoResult.routing.complexityScore * 100).toFixed(0)}/100
                  </span>
                  <span>·</span>
                  <span>
                    Code/Math: {autoResult.routing.requiresCodingOrMath ? 'Yes' : 'No'}
                  </span>
                </div>

                {/* Probability distribution bars */}
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {(
                    ['simple', 'standard', 'complex_coding', 'deep_reasoning'] as const
                  ).map((tierKey) => {
                    const prob = autoResult.routing.probabilities[tierKey] ?? 0;
                    return (
                      <div key={tierKey} className="space-y-1">
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-cyan-400"
                            style={{ width: `${Math.round(prob * 100)}%` }}
                          />
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate tabular-nums">
                          {tierKey.replace('_', ' ')} {Math.round(prob * 100)}%
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-400 leading-snug pt-0.5">
                  {autoResult.routing.rationale}
                </p>
              </div>

              {/* Execution Output Card */}
              <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span className="text-emerald-300 font-semibold">
                    {autoResult.execution.modelId}
                  </span>
                  <span>
                    {autoResult.execution.latencyMs}ms · {autoResult.execution.tokens}{' '}
                    tok
                  </span>
                </div>

                <pre className="text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words font-sans max-h-[220px] overflow-y-auto">
                  {autoResult.execution.output}
                </pre>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-400">
                    ${autoResult.execution.costUsd.toFixed(4)} USD / $
                    {autoResult.execution.costNzd.toFixed(4)} NZD
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {autoResult.estimatedSavingsPct}% cost saved vs GPT-4o
                  </span>
                </div>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Session Routing Split ({history.length} total)</span>
                <span className="tabular-nums">
                  Fast {lightweightCount} · Reasoning/Code {heavyCount}
                </span>
              </div>
              <div className="space-y-1 max-h-[110px] overflow-y-auto">
                {[...history]
                  .reverse()
                  .slice(0, 5)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="text-[11px] font-mono flex items-center justify-between gap-2 text-slate-400"
                    >
                      <span className="truncate text-slate-300">{item.prompt}</span>
                      <span className="shrink-0 text-cyan-400">
                        {item.execution.modelId}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <AgentEfficiencyChart agentLogs={agentLogs} />
        </div>
      )}

      {subView === 'consensus' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Execution Mode
              </span>
              <div className="flex items-center gap-1 bg-[#0c1220] p-0.5 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setMode('dual-consensus')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                    mode === 'dual-consensus'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Dual-Model Consensus
                </button>
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                    mode === 'single'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Single Model
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-mono text-slate-400 block mb-1">
                  Primary Synthesizer
                </label>
                <select
                  value={primaryModel}
                  onChange={(e) => setPrimaryModel(e.target.value as HybridModelId)}
                  className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-2.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} {m.available ? '(Ready)' : '(Fallback)'}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'dual-consensus' && (
                <div>
                  <label className="text-[11px] font-mono text-slate-400 block mb-1">
                    Verification Critic
                  </label>
                  <select
                    value={verifierModel}
                    onChange={(e) =>
                      setVerifierModel(e.target.value as HybridModelId)
                    }
                    className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-2.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} {m.available ? '(Ready)' : '(Fallback)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-mono text-slate-400">
                  Engineering Query
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  {CONSENSUS_PRESETS.map((sample, idx) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setConsensusPrompt(sample)}
                      className="text-cyan-400 hover:text-cyan-300 underline-offset-2 hover:underline font-mono"
                    >
                      Preset {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={consensusPrompt}
                onChange={(e) => setConsensusPrompt(e.target.value)}
                placeholder="Ask the Hybrid AI Council to analyze warp geometry, thermal limits, or payload mass..."
                className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 resize-none"
              />
            </div>

            <button
              type="button"
              disabled={consensusRunning || !consensusPrompt.trim()}
              onClick={handleRunHybridQuery}
              className="w-full py-2 px-4 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {consensusRunning
                  ? 'Running Hybrid Models...'
                  : mode === 'dual-consensus'
                    ? 'Run Dual-Model Consensus'
                    : 'Run Hybrid Query'}
              </span>
            </button>
          </div>

          {consensusError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
              <p className="font-semibold text-rose-300">Execution Error</p>
              <p className="mt-1 font-mono text-[11px]">{consensusError}</p>
            </div>
          )}

          {consensusResult && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span className="text-cyan-300 font-semibold">
                    Primary · {consensusResult.primary.modelId}
                  </span>
                  <span className="tabular-nums">
                    {consensusResult.primary.latencyMs}ms ·{' '}
                    {consensusResult.primary.tokens} tok · $
                    {consensusResult.primary.costUsd.toFixed(4)}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200">
                  {consensusResult.primary.output}
                </p>
              </div>

              {consensusResult.verifier && (
                <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span className="text-amber-300 font-semibold">
                      Verifier · {consensusResult.verifier.modelId}
                    </span>
                    <span className="tabular-nums">
                      {consensusResult.verifier.latencyMs}ms ·{' '}
                      {consensusResult.verifier.tokens} tok · $
                      {consensusResult.verifier.costUsd.toFixed(4)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">
                    {consensusResult.verifier.output}
                  </p>
                </div>
              )}

              <div className="px-3 py-2 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>Combined Run Cost</span>
                <span className="text-emerald-300 font-semibold">
                  ${consensusResult.totalCostUsd.toFixed(4)} USD / $
                  {(consensusResult.totalCostUsd * USD_TO_NZD).toFixed(4)} NZD
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {subView === 'matrix' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-200">
                Routing Preset
              </span>
              {savingMatrix && (
                <span className="text-[11px] font-mono text-cyan-400">
                  Updating...
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'eco', label: 'Eco Hybrid' },
                  { id: 'balanced', label: 'Balanced R&D' },
                  { id: 'rigor', label: 'Max Rigor' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={savingMatrix}
                  onClick={() => void handleApplyStrategyPreset(preset.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                    routingStrategy === preset.id
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-[#0c1220] text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {AGENT_ROLES.map((role) => (
              <div
                key={role}
                className="p-2.5 rounded-xl bg-[#060913] border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">
                    {role}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">
                    {models.find((m) => m.id === agentModelMap[role])
                      ?.thinkingDepth ?? 'Adaptive'}
                  </p>
                </div>
                <select
                  value={agentModelMap[role] ?? 'openai-gpt-4o-mini'}
                  disabled={savingMatrix}
                  onChange={(e) =>
                    void handleAgentModelChange(role, e.target.value as HybridModelId)
                  }
                  className="max-w-[195px] rounded-lg bg-[#0c1220] border border-slate-700 px-2 py-1.5 text-[11px] font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-300">
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>24/7 Hybrid Failover Fleet (8 Providers)</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-400">
                Auto-Failover Armed
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
              {(
                [
                  'OpenAI',
                  'OpenRouter',
                  'Groq',
                  'Anthropic',
                  'DeepSeek',
                  'Mistral',
                  'Google Gemini',
                  'Local Ollama',
                ] as const
              ).map((provider) => {
                const active = models.some(
                  (m) => m.provider === provider && m.available,
                );
                return (
                  <div
                    key={provider}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0c1220] border border-slate-800 flex items-center justify-between gap-1"
                  >
                    <span className="text-slate-300 truncate">{provider}</span>
                    <span
                      className={`shrink-0 ${
                        active ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {active ? '● Ready' : '○ Env Unset'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <AgentEfficiencyChart agentLogs={agentLogs} />
        </div>
      )}
    </div>
  );
}
