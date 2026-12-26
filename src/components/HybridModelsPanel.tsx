import { useEffect, useState } from 'react';
import {
  AGENT_ROLE_METADATA,
  AGENT_ROLES,
  AgentDispatchResult,
  AgentLogEntry,
  AgentRole,
  AutoRouteResult,
  CouncilRunResult,
  EnsembleRunResult,
  FleetDeployReport,
  HybridConsensusResult,
  HybridModelDescriptor,
  HybridModelId,
  HybridStrategy,
  ScheduledCycleSlot,
  SystemReadinessReport,
  TaskComplexityTier,
  USD_TO_NZD,
} from '../shared/warpTypes';
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  Cpu,
  GitBranch,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
  Zap,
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
  autopilot24x7: boolean;
  cycleActive?: boolean;
  activeCycleStage?: AgentRole | null;
  upcomingCycles: ScheduledCycleSlot[];
  nowMs: number;
  onToggleCyclePause: (cycleNumber: number, paused: boolean) => Promise<void>;
  onRunLiveProbe: () => Promise<void>;
  onUpdateRouting: (
    strategy: HybridStrategy,
    customMap?: Record<AgentRole, HybridModelId>,
  ) => Promise<void>;
  onAgentDispatched?: (result: AgentDispatchResult) => void;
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
    tierHint: 'GPT-6 Luna',
    prompt:
      'Summarize our current target star system distance and estimated transit time in one crisp sentence.',
  },
  {
    label: 'Coding Solver',
    tierHint: 'GPT-6.2 Sol',
    prompt:
      'Write a clean TypeScript RK4 numerical integrator function that computes the Alcubierre-Lentz shift vector gradient along a radial grid from 0m to 100m.',
  },
  {
    label: 'Deep Proof',
    tierHint: 'GPT-6.3 Astra',
    prompt:
      'Provide a rigorous first-principles relativistic causality and thermal ablation architecture analysis for superluminal bow-shock mitigation during bubble collapse.',
  },
  {
    label: 'Standard Analysis',
    tierHint: 'GPT-6.2 Sol',
    prompt:
      'Compare the internal Hawking bubble temperature and exotic fuel mass requirements at 10c versus 25c for our habitat ring shielding.',
  },
];

function modelAvailabilityLabel(model: HybridModelDescriptor): string {
  switch (model.availabilityState) {
    case 'model-verified':
      return '(Provider verified)';
    case 'configured-unverified':
      return '(Configured · not verified)';
    case 'credential-missing':
      return '(API key missing)';
    case 'credential-rejected':
      return '(API key rejected)';
    case 'model-unavailable':
      return '(Model unavailable)';
    case 'offline':
      return '(Offline diagnostic)';
    default:
      return model.available ? '(Configured)' : '(Fallback)';
  }
}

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

const DISPLAY_PROVIDERS = [
  'OpenAI',
  'xAI',
  'Cohere',
  'Together AI',
  'OpenRouter',
  'Groq',
  'Anthropic',
  'DeepSeek',
  'Mistral',
  'Google Gemini',
  'Local Ollama',
  'Local Diagnostic',
] as const;

function formatShortEta(etaSeconds: number | null): string {
  if (etaSeconds === null) return 'Manual';
  if (etaSeconds < 60) return `${etaSeconds}s`;
  const mins = Math.floor(etaSeconds / 60);
  const secs = etaSeconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function HybridModelsPanel({
  models,
  routingStrategy,
  agentModelMap,
  agentLogs,
  initialRoutingHistory,
  readinessReport,
  probingStack,
  autopilot24x7,
  cycleActive = false,
  activeCycleStage = null,
  upcomingCycles,
  nowMs,
  onToggleCyclePause,
  onRunLiveProbe,
  onUpdateRouting,
  onAgentDispatched,
  onToast,
}: HybridModelsPanelProps) {
  const [subView, setSubView] = useState<'autoroute' | 'consensus' | 'matrix' | 'fleet' | 'evaluation'>(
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
  const [togglingCycle, setTogglingCycle] = useState<number | null>(null);
  // Model evaluation API credentials remain in component memory only.
  const [evaluationToken, setEvaluationToken] = useState('');
  const [evaluationPayload, setEvaluationPayload] = useState(JSON.stringify({
    candidateModel: 'candidate-model-id',
    baselineModel: 'baseline-model-id',
    candidateSamples: [],
    baselineSamples: [],
    limits: { maxMeanCostUsd: 0.01, maxP95LatencyMs: 2000 },
  }, null, 2));
  const [evaluationHistory, setEvaluationHistory] = useState<{
    capacity: number; retained: number; dropped: number; records: Array<Record<string, unknown>>;
  } | null>(null);
  const [evaluationBusy, setEvaluationBusy] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [evaluationNotice, setEvaluationNotice] = useState<string | null>(null);
  const [telemetryToken, setTelemetryToken] = useState('');
  const [telemetryData, setTelemetryData] = useState<{
    capacity: number; retained: number; dropped: number;
    events: Array<{
      id: string; requestId?: string; occurredAt: string; modelId: string; provider: string;
      status: 'success' | 'error'; latencyMs: number; tokens: number | null;
      inputTokens: number | null; outputTokens: number | null;
      usageSource: string; estimatedCostUsd: number | null; costBasis: string | null;
      errorClass?: string;
    }>;
  } | null>(null);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [toolAuditToken, setToolAuditToken] = useState('');
  const [toolAuditData, setToolAuditData] = useState<{
    status: string; generatedAt: string; capacity: number; retained: number; dropped: number;
    events: Array<{ role: string; toolName: string; outcome: 'success' | 'denied' | 'error'; durationMs: number; occurredAt: string }>;
  } | null>(null);
  const [toolAuditBusy, setToolAuditBusy] = useState(false);
  const [toolAuditError, setToolAuditError] = useState<string | null>(null);

  const loadModelTelemetry = async () => {
    if (!telemetryToken || telemetryBusy) {
      setTelemetryError('Enter the server-side telemetry token first.');
      return;
    }
    setTelemetryBusy(true);
    setTelemetryError(null);
    try {
      const response = await fetch('/api/model-call-telemetry?limit=100', {
        headers: { Authorization: `Bearer ${telemetryToken}` },
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Telemetry request failed (${response.status})`);
      setTelemetryData(data);
    } catch (error) {
      setTelemetryError(error instanceof Error ? error.message : 'Unable to load model telemetry.');
    } finally {
      setTelemetryBusy(false);
    }
  };

  const loadNativeToolAudit = async () => {
    if (!toolAuditToken || toolAuditBusy) {
      setToolAuditError('Enter the server-side native-tool audit token first.');
      return;
    }
    setToolAuditBusy(true);
    setToolAuditError(null);
    try {
      const response = await fetch('/api/agents/tools/audit?limit=100', {
        headers: { Authorization: `Bearer ${toolAuditToken}` },
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Tool audit request failed (${response.status})`);
      setToolAuditData(data);
    } catch (error) {
      setToolAuditError(error instanceof Error ? error.message : 'Unable to load native-tool audit.');
    } finally {
      setToolAuditBusy(false);
    }
  };

  const loadEvaluationHistory = async () => {
    if (!evaluationToken) {
      setEvaluationError('Enter the server-side evaluation token first.');
      return;
    }
    setEvaluationBusy(true);
    setEvaluationError(null);
    setEvaluationNotice(null);
    try {
      const response = await fetch('/api/model-evaluations?limit=25', {
        headers: { Authorization: `Bearer ${evaluationToken}` },
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `History request failed (${response.status})`);
      setEvaluationHistory(data);
      setEvaluationNotice('Evaluation history loaded from this server process.');
    } catch (error) {
      setEvaluationError(error instanceof Error ? error.message : 'Unable to load evaluation history.');
    } finally {
      setEvaluationBusy(false);
    }
  };

  const submitModelEvaluation = async () => {
    if (!evaluationToken || evaluationBusy) {
      setEvaluationError('Enter the server-side evaluation token first.');
      return;
    }
    setEvaluationBusy(true);
    setEvaluationError(null);
    setEvaluationNotice(null);
    try {
      const payload = JSON.parse(evaluationPayload);
      const response = await fetch('/api/model-evaluations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${evaluationToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Evaluation submission failed (${response.status})`);
      setEvaluationNotice(data.note || 'Evaluation recorded. Human review is still required.');
      await loadEvaluationHistory();
    } catch (error) {
      setEvaluationError(error instanceof Error ? error.message : 'Invalid evaluation payload.');
    } finally {
      setEvaluationBusy(false);
    }
  };


  useEffect(() => {
    if (initialRoutingHistory.length > 0) {
      setHistory(initialRoutingHistory);
      setAutoResult(
        (prev) => prev ?? initialRoutingHistory[initialRoutingHistory.length - 1],
      );
    }
  }, [initialRoutingHistory]);

  // Consensus + Ensemble state
  const [mode, setMode] = useState<'dual-consensus' | 'single'>('dual-consensus');
  const [primaryModel, setPrimaryModel] =
    useState<HybridModelId>('openai-gpt-6.3-astra');
  const [verifierModel, setVerifierModel] =
    useState<HybridModelId>('gemini-4-carbon');
  const [ensembleRole, setEnsembleRole] = useState<AgentRole>('Propulsion Physicist');
  const [consensusPrompt, setConsensusPrompt] = useState(CONSENSUS_PRESETS[0]);
  const [consensusRunning, setConsensusRunning] = useState(false);
  const [consensusError, setConsensusError] = useState<string | null>(null);
  const [consensusResult, setConsensusResult] =
    useState<HybridConsensusResult | null>(null);
  const [ensembleResult, setEnsembleResult] =
    useState<EnsembleRunResult | null>(null);
  const [savingMatrix, setSavingMatrix] = useState(false);

  // 13-Agent Workbench Dispatch state
  const [selectedAgentRole, setSelectedAgentRole] = useState<AgentRole>('Propulsion Physicist');
  const [agentDirective, setAgentDirective] = useState(
    AGENT_ROLE_METADATA['Propulsion Physicist'].defaultPrompt,
  );
  const [dispatchingAgent, setDispatchingAgent] = useState(false);
  const [agentDispatchResult, setAgentDispatchResult] =
    useState<AgentDispatchResult | null>(null);
  const [agentDispatchError, setAgentDispatchError] = useState<string | null>(null);

  // Live SSE Token Streaming state (Auto-Route & 13-Agent Dispatch)
  const [streamingAuto, setStreamingAuto] = useState(false);
  const [streamingAutoText, setStreamingAutoText] = useState('');
  const [streamingAutoChunks, setStreamingAutoChunks] = useState(0);
  const [streamingAutoMeta, setStreamingAutoMeta] = useState<{
    complexityTier: TaskComplexityTier;
    modelId: HybridModelId;
    rationale: string;
  } | null>(null);

  const [streamingAgent, setStreamingAgent] = useState(false);
  const [streamingAgentText, setStreamingAgentText] = useState('');
  const [streamingAgentChunks, setStreamingAgentChunks] = useState(0);
  const [streamingAgentModel, setStreamingAgentModel] = useState<string | null>(null);

  const streamSseRequest = async (
    body: Record<string, unknown>,
    handlers: {
      onRouting?: (payload: Record<string, unknown>) => void;
      onChunk?: (text: string) => void;
      onDone?: (payload: Record<string, unknown>) => void;
    },
  ) => {
    const res = await fetch('/api/hybrid-models/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `SSE stream failed (${res.status})`);
    }
    if (!res.body) {
      throw new Error('Streaming response body unavailable in this browser.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');
        if (!frame) continue;

        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) continue;
        const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;

        if (eventName === 'error') {
          throw new Error(
            typeof parsed.error === 'string' ? parsed.error : 'SSE stream error',
          );
        } else if (eventName === 'routing') {
          handlers.onRouting?.(parsed);
        } else if (eventName === 'chunk' && typeof parsed.text === 'string') {
          handlers.onChunk?.(parsed.text);
        } else if (eventName === 'done') {
          handlers.onDone?.(parsed);
        }
      }
    }
  };

  // 4-Specialist Engineering Council state
  const [runningCouncil, setRunningCouncil] = useState(false);
  const [councilResult, setCouncilResult] = useState<CouncilRunResult | null>(null);
  const [councilError, setCouncilError] = useState<string | null>(null);

  // Fleet Deploy diagnostics
  const [fleetReport, setFleetReport] = useState<FleetDeployReport | null>(null);
  const [loadingFleet, setLoadingFleet] = useState(false);
  const [resettingCircuits, setResettingCircuits] = useState(false);

  const loadFleetReport = async () => {
    setLoadingFleet(true);
    try {
      const res = await fetch('/api/fleet/deploy');
      if (res.ok) {
        const data = (await res.json()) as FleetDeployReport;
        setFleetReport(data);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingFleet(false);
    }
  };

  useEffect(() => {
    if (subView === 'fleet' || subView === 'matrix') {
      void loadFleetReport();
    }
  }, [subView]);

  const handleSelectWorkbenchAgent = (role: AgentRole) => {
    setSelectedAgentRole(role);
    setAgentDirective(AGENT_ROLE_METADATA[role].defaultPrompt);
    setAgentDispatchError(null);
  };

  const handleDispatchSingleAgent = async () => {
    if (!agentDirective.trim() || dispatchingAgent) return;
    setDispatchingAgent(true);
    setAgentDispatchError(null);
    try {
      const res = await fetch('/api/agents/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedAgentRole,
          prompt: agentDirective.trim(),
          modelId: agentModelMap[selectedAgentRole],
          allowOfflineFallback: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Agent dispatch failed (${res.status})`);
      }
      const typed = data as AgentDispatchResult;
      setAgentDispatchResult(typed);
      onAgentDispatched?.(typed);
      void loadFleetReport();
      onToast(
        `${typed.role} Executed`,
        `${typed.modelId} · ${typed.latencyMs}ms · mem:${typed.memoryDepth}`,
        'emerald',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent dispatch failed.';
      setAgentDispatchError(msg);
      onToast('Specialist Dispatch Error', msg, 'rose');
    } finally {
      setDispatchingAgent(false);
    }
  };

  const handleStreamSingleAgent = async () => {
    if (!agentDirective.trim() || dispatchingAgent || streamingAgent) return;
    setStreamingAgent(true);
    setAgentDispatchError(null);
    setStreamingAgentText('');
    setStreamingAgentChunks(0);
    setStreamingAgentModel(agentModelMap[selectedAgentRole] ?? null);

    try {
      await streamSseRequest(
        {
          role: selectedAgentRole,
          prompt: agentDirective.trim(),
          modelId: agentModelMap[selectedAgentRole],
          allowOfflineFallback: true,
        },
        {
          onRouting: (payload) => {
            if (typeof payload.selectedModel === 'string') {
              setStreamingAgentModel(payload.selectedModel);
            }
          },
          onChunk: (text) => {
            setStreamingAgentText((prev) => prev + text);
            setStreamingAgentChunks((prev) => prev + 1);
          },
          onDone: (payload) => {
            const dispatch = payload.dispatch as AgentDispatchResult | undefined;
            if (dispatch) {
              setAgentDispatchResult(dispatch);
              onAgentDispatched?.(dispatch);
              void loadFleetReport();
              onToast(
                `${dispatch.role} Streamed`,
                `${dispatch.modelId} · ${dispatch.latencyMs}ms · mem:${dispatch.memoryDepth}`,
                'emerald',
              );
            }
          },
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Specialist SSE stream failed.';
      setAgentDispatchError(msg);
      onToast('Specialist Stream Error', msg, 'rose');
    } finally {
      setStreamingAgent(false);
    }
  };

  const handleRunCouncil = async () => {
    if (runningCouncil) return;
    setRunningCouncil(true);
    setCouncilError(null);
    try {
      const res = await fetch('/api/agents/council', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objective:
            agentDirective.trim() ||
            'Joint feasibility review across propulsion, HfC/BNNT shielding, astrogation, and fleet safety.',
          allowOfflineFallback: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Engineering council failed (${res.status})`);
      }
      const typed = data as CouncilRunResult;
      setCouncilResult(typed);
      for (const briefing of typed.briefings) {
        onAgentDispatched?.(briefing);
      }
      void loadFleetReport();
      onToast(
        typed.approved ? 'Engineering Council Approved' : 'Council Raised Caution',
        `${typed.briefings.length} specialists · $${typed.totalCostUsd.toFixed(4)} USD`,
        typed.approved ? 'emerald' : 'amber',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Council run failed.';
      setCouncilError(msg);
      onToast('Engineering Council Error', msg, 'rose');
    } finally {
      setRunningCouncil(false);
    }
  };

  const handleResetCircuits = async () => {
    if (resettingCircuits) return;
    setResettingCircuits(true);
    try {
      const res = await fetch('/api/fleet/reset-circuits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Reset failed (${res.status})`);
      }
      if (data.report) setFleetReport(data.report as FleetDeployReport);
      onToast(
        'Circuit Breakers Reset',
        'All provider failure counters and cooldown gates cleared.',
        'emerald',
      );
    } catch (err) {
      onToast(
        'Circuit Reset Error',
        err instanceof Error ? err.message : 'Unable to reset circuit breakers.',
        'rose',
      );
    } finally {
      setResettingCircuits(false);
    }
  };

  const handleToggleCycle = async (cycleNumber: number, paused: boolean) => {
    setTogglingCycle(cycleNumber);
    try {
      await onToggleCyclePause(cycleNumber, paused);
    } finally {
      setTogglingCycle(null);
    }
  };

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

  const handleStreamAutoRoute = async () => {
    if (!autoPrompt.trim() || autoRunning || streamingAuto) return;
    setStreamingAuto(true);
    setAutoError(null);
    setStreamingAutoText('');
    setStreamingAutoChunks(0);
    setStreamingAutoMeta(null);

    try {
      await streamSseRequest(
        {
          prompt: autoPrompt.trim(),
          strategy: routingStrategy,
        },
        {
          onRouting: (payload) => {
            const routing = payload.routing as
              | {
                  complexityTier: TaskComplexityTier;
                  selectedModel: HybridModelId;
                  rationale: string;
                }
              | undefined;
            if (routing) {
              setStreamingAutoMeta({
                complexityTier: routing.complexityTier,
                modelId: routing.selectedModel,
                rationale: routing.rationale,
              });
            }
          },
          onChunk: (text) => {
            setStreamingAutoText((prev) => prev + text);
            setStreamingAutoChunks((prev) => prev + 1);
          },
          onDone: (payload) => {
            const result = payload.result as AutoRouteResult | undefined;
            if (result) {
              setAutoResult(result);
              setHistory((prev) => [...prev.slice(-19), result]);
              onToast(
                'SSE Token Stream Complete',
                `${TIER_LABELS[result.routing.complexityTier].label} -> ${result.execution.modelId} (${result.execution.latencyMs}ms)`,
                'emerald',
              );
            }
          },
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Live SSE stream failed.';
      setAutoError(msg);
      onToast('SSE Stream Error', msg, 'rose');
    } finally {
      setStreamingAuto(false);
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
      setEnsembleResult(null);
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

  const handleRunEnsembleCheck = async () => {
    if (!consensusPrompt.trim() || consensusRunning) return;
    setConsensusRunning(true);
    setConsensusError(null);
    try {
      const res = await fetch('/api/fleet/ensemble', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: ensembleRole,
          prompt: consensusPrompt.trim(),
          primaryModel,
          verifierModel,
          divergenceTolerance: 0.35,
          allowOfflineFallback: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Ensemble check failed (${res.status})`);
      }
      const typed = data as EnsembleRunResult;
      setEnsembleResult(typed);
      onToast(
        typed.diverged ? 'Ensemble Diverged -> Verifier Selected' : 'Ensemble Consensus Reached',
        `${typed.role} · ${typed.winner === 'verifier' ? typed.verifier.modelId : typed.primary.modelId}`,
        typed.diverged ? 'amber' : 'emerald',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ensemble check failed.';
      setConsensusError(msg);
      onToast('Ensemble Error', msg, 'rose');
    } finally {
      setConsensusRunning(false);
    }
  };

  const handleApplyStrategyPreset = async (strategy: HybridStrategy) => {
    setSavingMatrix(true);
    try {
      await onUpdateRouting(strategy);
    } catch {
      // Handled by parent toast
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
      // Handled by parent toast
    } finally {
      setSavingMatrix(false);
    }
  };

  const lightweightCount = history.filter(
    (h) =>
      h.execution.modelId === 'openai-gpt-6-luna' ||
      h.execution.modelId === 'gemini-3.5-flash-lite' ||
      h.execution.modelId === 'groq-llama-3.3-70b' ||
      h.execution.modelId === 'anthropic-claude-haiku' ||
      h.execution.modelId === 'deepseek-chat' ||
      h.execution.modelId === 'ollama-local' ||
      h.execution.modelId === 'local-echo',
  ).length;
  const heavyCount = history.length - lightweightCount;

  const providerVerifiedCount = models.filter((model) => model.availabilityState === 'model-verified').length;
  const configuredUnverifiedCount = models.filter((model) => model.availabilityState === 'configured-unverified').length;
  const currentModels = models.filter((model) => model.lifecycle === 'current' && !model.offline);
  const featuredModels = (currentModels.length ? currentModels : models.filter((model) => !model.offline)).slice(0, 4);
  const assignedModelIds = new Set(Object.values(agentModelMap));
  const recentToolActivity = agentLogs
    .filter((entry) => Array.isArray(entry.nativeToolsExecuted) && entry.nativeToolsExecuted.length > 0)
    .slice(-6)
    .reverse();
  const executedToolCallCount = agentLogs.reduce(
    (total, entry) => total + (Array.isArray(entry.nativeToolsExecuted) ? entry.nativeToolsExecuted.length : 0),
    0,
  );
  const uniqueExecutedTools = new Set(
    agentLogs.flatMap((entry) => Array.isArray(entry.nativeToolsExecuted) ? entry.nativeToolsExecuted : []),
  );

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* AI Model Intelligence Overview */}
      <section className="rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-[#101b30] via-[#0b1120] to-[#080d18] p-3 sm:p-4 space-y-3 shadow-[0_12px_40px_rgba(8,145,178,0.08)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-cyan-300">
              <Cpu className="w-4 h-4" />
              <span className="text-[10px] font-mono uppercase tracking-[0.2em]">Aether Intelligence Layer</span>
            </div>
            <h2 className="mt-1 text-base sm:text-lg font-display font-semibold text-white">AI Model Command</h2>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-400">
              Task-aware model routing, specialist coverage and provider verification. Availability is not a quality score.
            </p>
          </div>
          <button
            type="button"
            disabled={probingStack}
            onClick={() => void onRunLiveProbe()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={"h-3.5 w-3.5 " + (probingStack ? 'animate-spin' : '')} />
            {probingStack ? 'Checking providers…' : 'Verify model access'}
          </button>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          <div className="rounded-xl border border-slate-800 bg-[#070d19]/80 p-2.5">
            <p className="text-[10px] text-slate-500">Registered models</p>
            <p className="mt-1 text-xl font-display font-semibold text-white tabular-nums">{models.length}</p>
            <p className="text-[10px] text-slate-500">Catalogue entries</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-2.5">
            <p className="text-[10px] text-slate-500">Provider verified</p>
            <p className="mt-1 text-xl font-display font-semibold text-emerald-300 tabular-nums">{providerVerifiedCount}</p>
            <p className="text-[10px] text-slate-500">Catalogue access checks · not inference</p>
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-950/10 p-2.5">
            <p className="text-[10px] text-slate-500">Configured, unverified</p>
            <p className="mt-1 text-xl font-display font-semibold text-amber-300 tabular-nums">{configuredUnverifiedCount}</p>
            <p className="text-[10px] text-slate-500">Key presence is not proof</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070d19]/80 p-2.5">
            <p className="text-[10px] text-slate-500">Specialist coverage</p>
            <p className="mt-1 text-xl font-display font-semibold text-cyan-300 tabular-nums">{AGENT_ROLES.length}</p>
            <p className="text-[10px] text-slate-500">{assignedModelIds.size} models assigned</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {featuredModels.map((model) => {
            const verified = model.availabilityState === 'model-verified';
            const configured = model.availabilityState === 'configured-unverified';
            const assignedCount = AGENT_ROLES.filter((role) => agentModelMap[role] === model.id).length;
            return (
              <div key={model.id} className="min-w-0 rounded-xl border border-slate-800/90 bg-[#070d19]/75 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-100">{model.label}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{model.provider} · {model.tier}</p>
                  </div>
                  <span className={"shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-mono " + (verified ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : configured ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-slate-700 bg-slate-800/60 text-slate-400')}>
                    {verified ? 'VERIFIED' : configured ? 'UNVERIFIED' : modelAvailabilityLabel(model).replace(/[()]/g, '')}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-[10px] leading-relaxed text-slate-400">{model.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-800/80 px-1.5 py-1 text-[9px] text-slate-300">{assignedCount} specialist{assignedCount === 1 ? '' : 's'}</span>
                  {model.contextWindowTokens ? <span className="rounded bg-slate-800/80 px-1.5 py-1 text-[9px] text-slate-400">{(model.contextWindowTokens / 1_000_000).toFixed(2)}M context</span> : null}
                  {(model.capabilities ?? []).slice(0, 3).map((capability) => (
                    <span key={capability} className="rounded bg-cyan-950/40 px-1.5 py-1 text-[9px] text-cyan-200/80">{capability.replace(/-/g, ' ')}</span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
          <p className="text-[10px] leading-relaxed text-slate-500">
            Model quality remains unscored until repeatable runs and human-reviewed labels exist. No synthetic accuracy ratings are shown.
          </p>
          <span className="text-[9px] font-mono text-slate-500">ROUTING: {routingStrategy.toUpperCase()}</span>
        </div>
      </section>

      {/* Read-only native tool execution summary; never displays arguments or tool results. */}
      <section className="rounded-xl border border-slate-800 bg-[#080e1a] p-3 space-y-2" aria-label="Native tool execution summary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-cyan-300" />
            <h3 className="text-[11px] font-semibold text-slate-200">Native Tool Activity</h3>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
            <span>{executedToolCallCount} logged calls</span>
            <span className="text-slate-700">·</span>
            <span>{uniqueExecutedTools.size} distinct tools</span>
          </div>
        </div>
        {recentToolActivity.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {recentToolActivity.map((entry) => (
              <div key={entry.id} className="min-w-0 rounded-lg border border-slate-800/80 bg-[#060913] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate font-medium text-cyan-200">{entry.agent}</span>
                  <span className="shrink-0 font-mono text-slate-500">
                    {Number.isFinite(Date.parse(entry.timestamp))
                      ? new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : 'Time unavailable'}
                  </span>
                </div>
                <p className="mt-1 break-words text-[10px] leading-relaxed text-slate-400">
                  {entry.nativeToolsExecuted?.join(' · ')}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[10px] leading-relaxed text-slate-500">
            No native tool calls are present in the current agent log window. Tool availability does not mean a tool was executed.
          </p>
        )}
        <p className="text-[9px] leading-relaxed text-slate-600">
          Summary uses agent execution logs only. Tool arguments and returned data are intentionally excluded; this is not a durable security audit log.
        </p>
      </section>

      {/* Sub-navigation */}
      <div role="group" aria-label="AI operations views" className="flex gap-1 overflow-x-auto bg-[#060913] p-1 rounded-lg border border-slate-800">
        <button
          type="button"
          onClick={() => setSubView('autoroute')}
          aria-pressed={subView === 'autoroute'}
          className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            subView === 'autoroute'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Route className="w-3 h-3 shrink-0" />
          <span>Auto-Route</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('consensus')}
          aria-pressed={subView === 'consensus'}
          className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            subView === 'consensus'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>Ensemble</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('matrix')}
          aria-pressed={subView === 'matrix'}
          className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            subView === 'matrix'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <GitBranch className="w-3 h-3 shrink-0" />
          <span>{AGENT_ROLES.length} Agents</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('evaluation')}
          aria-pressed={subView === 'evaluation'}
          className={`py-1.5 px-1 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            subView === 'evaluation'
              ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Activity className="w-3 h-3 shrink-0" />
          <span>Eval</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('fleet')}
          aria-pressed={subView === 'fleet'}
          className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            subView === 'fleet'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span>Fleet Health</span>
        </button>
      </div>

      {/* Live 13-Stage Autonomous Cycle Pipeline Strip when executing */}
      {cycleActive && (
        <div className="px-3 py-2 rounded-xl bg-cyan-950/25 border border-cyan-500/40 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-cyan-300 font-semibold">
              {AGENT_ROLES.length}-Stage Pipeline Active
            </span>
            <span className="text-slate-300">
              {activeCycleStage ?? 'Initializing'}
            </span>
          </div>
          <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1">
            {AGENT_ROLES.map((role, idx) => {
              const activeIdx = activeCycleStage ? AGENT_ROLES.indexOf(activeCycleStage) : 0;
              const done = idx < activeIdx;
              const current = idx === activeIdx;
              return (
                <div
                  key={role}
                  title={`${AGENT_ROLE_METADATA[role].code} · ${role}`}
                  className={`h-1.5 rounded-full transition-colors ${
                    current
                      ? 'bg-cyan-400 animate-pulse'
                      : done
                        ? 'bg-emerald-400'
                        : 'bg-slate-800'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Upcoming Autonomous Cycles Visual Timeline (selective per-slot pause/resume) */}
      {upcomingCycles.length > 0 && (
        <div className="px-3 py-2.5 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <CalendarClock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Upcoming Autonomous Cycle Timeline</span>
            </div>
            <span
              className={`text-[10px] font-mono ${
                autopilot24x7 ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {autopilot24x7 ? '24/7 ARMED' : '24/7 PAUSED'}
            </span>
          </div>

          <div className="relative pt-1">
            <div className="hidden sm:block absolute top-[22px] left-5 right-5 h-px bg-slate-800 pointer-events-none" />
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 relative">
              {upcomingCycles.map((slot) => {
                const liveEta =
                  autopilot24x7 && slot.scheduledAt
                    ? Math.max(0, Math.round((Date.parse(slot.scheduledAt) - nowMs) / 1000))
                    : slot.etaSeconds;
                const isBusy = togglingCycle === slot.cycleNumber;
                const isRunning = slot.status === 'running';
                return (
                  <div
                    key={slot.cycleNumber}
                    className={`rounded-lg border p-1.5 flex flex-col items-center gap-1 text-center transition-colors ${
                      slot.paused
                        ? 'bg-amber-950/20 border-amber-500/40'
                        : isRunning
                          ? 'bg-cyan-950/30 border-cyan-400/50'
                          : 'bg-[#0c1220] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-mono font-semibold tabular-nums">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          slot.paused
                            ? 'bg-amber-400'
                            : isRunning
                              ? 'bg-cyan-400 animate-pulse'
                              : autopilot24x7
                                ? 'bg-emerald-400'
                                : 'bg-slate-600'
                        }`}
                      />
                      <span className={slot.paused ? 'text-amber-300' : 'text-slate-200'}>
                        #{slot.cycleNumber}
                      </span>
                    </div>
                    <span className="text-[9px] font-mono text-slate-400 tabular-nums">
                      {slot.paused
                        ? 'Paused'
                        : isRunning
                          ? 'Running'
                          : formatShortEta(liveEta)}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy || isRunning}
                      onClick={() => void handleToggleCycle(slot.cycleNumber, !slot.paused)}
                      title={
                        slot.paused
                          ? `Resume cycle #${slot.cycleNumber}`
                          : `Pause cycle #${slot.cycleNumber} only`
                      }
                      className={`w-full py-0.5 px-1 rounded text-[9px] font-mono flex items-center justify-center gap-0.5 border disabled:opacity-50 transition-colors ${
                        slot.paused
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                          : 'bg-[#060913] hover:bg-slate-800 text-slate-400 hover:text-amber-300 border-slate-700'
                      }`}
                    >
                      {slot.paused ? (
                        <>
                          <Play className="w-2.5 h-2.5" />
                          <span>Resume</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-2.5 h-2.5" />
                          <span>Pause</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={autoRunning || streamingAuto || !autoPrompt.trim()}
                onClick={handleRunAutoRoute}
                className="py-2 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 text-emerald-200 border border-emerald-500/40 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {autoRunning
                    ? 'Routing...'
                    : 'Classify & Route'}
                </span>
              </button>

              <button
                type="button"
                disabled={autoRunning || streamingAuto || !autoPrompt.trim()}
                onClick={() => void handleStreamAutoRoute()}
                className="py-2 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {streamingAuto ? `Streaming (${streamingAutoChunks})...` : 'Stream Live (SSE)'}
                </span>
              </button>
            </div>
          </div>

          {autoError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
              <p className="font-semibold text-rose-300">Routing Error</p>
              <p className="mt-1 font-mono text-[11px]">{autoError}</p>
            </div>
          )}

          {streamingAuto && (
            <div className="p-3 rounded-xl bg-[#060913] border border-cyan-500/45 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-cyan-300 font-semibold">
                  SSE Stream ·{' '}
                  {streamingAutoMeta
                    ? `${TIER_LABELS[streamingAutoMeta.complexityTier].label} -> ${streamingAutoMeta.modelId}`
                    : 'Classifying intent...'}
                </span>
                <span className="text-slate-400 tabular-nums">
                  {streamingAutoChunks} chunks
                </span>
              </div>
              {streamingAutoMeta?.rationale && (
                <p className="text-[11px] text-slate-400 leading-snug">
                  {streamingAutoMeta.rationale}
                </p>
              )}
              <pre className="text-xs leading-relaxed text-slate-100 whitespace-pre-wrap break-words font-sans max-h-[200px] overflow-y-auto">
                {streamingAutoText || 'Connecting to live token stream...'}
              </pre>
            </div>
          )}

          {autoResult && (
            <div className="space-y-2.5">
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
                      {m.label} {modelAvailabilityLabel(m)}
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
                        {m.label} {modelAvailabilityLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Specialist Ensemble Role
              </label>
              <select
                value={ensembleRole}
                onChange={(e) => setEnsembleRole(e.target.value as AgentRole)}
                className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-400"
              >
                {AGENT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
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

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={consensusRunning || !consensusPrompt.trim()}
                onClick={handleRunHybridQuery}
                className="py-2 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {consensusRunning ? 'Running...' : 'Run Consensus'}
                </span>
              </button>

              <button
                type="button"
                disabled={consensusRunning || !consensusPrompt.trim()}
                onClick={handleRunEnsembleCheck}
                className="py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-50 text-amber-200 border border-amber-500/40 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Run Ensemble Gate</span>
              </button>
            </div>
          </div>

          {consensusError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
              <p className="font-semibold text-rose-300">Execution Error</p>
              <p className="mt-1 font-mono text-[11px]">{consensusError}</p>
            </div>
          )}

          {ensembleResult && (
            <div className="p-3 rounded-xl bg-[#060913] border border-amber-500/40 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-amber-300 font-semibold">
                  Ensemble Gate · {ensembleResult.role}
                </span>
                <span
                  className={
                    ensembleResult.diverged ? 'text-amber-400' : 'text-emerald-400'
                  }
                >
                  {ensembleResult.diverged
                    ? 'Diverged -> Verifier Wins'
                    : 'Aligned -> Primary Accepted'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">
                {ensembleResult.finalOutput}
              </p>
              <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                <span>
                  Primary: {ensembleResult.primary.modelId} · Verifier:{' '}
                  {ensembleResult.verifier.modelId}
                </span>
                <span>${ensembleResult.totalCostUsd.toFixed(4)} USD</span>
              </div>
              {ensembleResult.workflowBudget && (
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-950/20 px-2.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-cyan-300 uppercase tracking-wider">Workflow Budget</span>
                    <span className={ensembleResult.workflowBudget.exhausted ? 'text-amber-300' : 'text-emerald-300'}>
                      {ensembleResult.workflowBudget.exhausted ? 'Capacity exhausted' : 'Within limits'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                    <span>Committed: {ensembleResult.workflowBudget.committed.totalTokens.toLocaleString()} tokens</span>
                    <span>Remaining: {ensembleResult.workflowBudget.remaining.totalTokens.toLocaleString()} tokens</span>
                    <span>Tool calls: {ensembleResult.workflowBudget.committed.toolCalls} / {ensembleResult.workflowBudget.limits.maxToolCalls}</span>
                    <span>Cost: ${ensembleResult.workflowBudget.committed.costUsd.toFixed(4)} / ${ensembleResult.workflowBudget.limits.maxCostUsd.toFixed(4)}</span>
                  </div>
                  <p className="text-[9px] leading-relaxed text-slate-500">
                    Request-local usage estimate from provider reports; not a provider-enforced billing cap.
                  </p>
                </div>
              )}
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
                13-Agent Routing Preset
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

          {/* Direct Single-Specialist Agent Dispatch Workbench */}
          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-cyan-300">
                Direct Specialist Dispatch · {AGENT_ROLE_METADATA[selectedAgentRole].code}
              </span>
              <span className="text-[10px] font-mono text-slate-400 truncate">
                {selectedAgentRole}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
              <span>{AGENT_ROLE_METADATA[selectedAgentRole].specialty}</span>
              <span>·</span>
              <span className="text-emerald-300">
                Tools:{' '}
                {(
                  fleetReport?.agents.find((a) => a.role === selectedAgentRole)?.tools ??
                  []
                ).join(', ') || 'physics_solver'}
              </span>
            </div>

            <textarea
              rows={2}
              value={agentDirective}
              onChange={(e) => setAgentDirective(e.target.value)}
              placeholder={`Task ${selectedAgentRole} directly...`}
              className="w-full rounded-lg bg-[#0c1220] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 resize-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-mono text-slate-400 truncate">
                Model: {agentModelMap[selectedAgentRole]} · mem:
                {fleetReport?.agents.find((a) => a.role === selectedAgentRole)
                  ?.memoryDepth ?? 0}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={runningCouncil}
                  onClick={() => void handleRunCouncil()}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-300 border border-amber-500/40 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{runningCouncil ? 'Council...' : 'Run 4-Agent Council'}</span>
                </button>
                <button
                  type="button"
                  disabled={dispatchingAgent || streamingAgent || !agentDirective.trim()}
                  onClick={() => void handleStreamSingleAgent()}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-300 border border-emerald-500/40 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Zap className="w-3 h-3" />
                  <span>
                    {streamingAgent ? `Stream (${streamingAgentChunks})` : 'Stream Specialist'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={dispatchingAgent || streamingAgent || !agentDirective.trim()}
                  onClick={() => void handleDispatchSingleAgent()}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Send className="w-3 h-3" />
                  <span>{dispatchingAgent ? 'Dispatching...' : 'Run Specialist'}</span>
                </button>
              </div>
            </div>

            {agentDispatchError && (
              <p className="text-[11px] font-mono text-rose-300">{agentDispatchError}</p>
            )}
            {councilError && (
              <p className="text-[11px] font-mono text-rose-300">{councilError}</p>
            )}

            {streamingAgent && (
              <div className="p-2.5 rounded-lg bg-[#0c1220] border border-emerald-500/45 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-emerald-300 tabular-nums">
                  <span className="font-semibold">
                    Streaming {selectedAgentRole} · {streamingAgentModel || 'auto'}
                  </span>
                  <span>{streamingAgentChunks} chunks</span>
                </div>
                <p className="text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {streamingAgentText || 'Opening token stream...'}
                </p>
              </div>
            )}

            {agentDispatchResult && (
              <div className="p-2.5 rounded-lg bg-[#0c1220] border border-slate-800 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                  <span className="text-emerald-300 font-semibold">
                    {agentDispatchResult.role} · {agentDispatchResult.modelId}
                  </span>
                  <span>
                    {agentDispatchResult.latencyMs}ms · mem:{agentDispatchResult.memoryDepth}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {agentDispatchResult.output}
                </p>
                <div className="pt-1.5 border-t border-slate-800 space-y-1">
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    <span className="font-semibold text-slate-300">Tools permitted:</span>{' '}
                    {agentDispatchResult.toolsUsed?.length
                      ? agentDispatchResult.toolsUsed.join(' · ')
                      : 'None reported'}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    <span className="font-semibold text-emerald-300">Tools actually executed:</span>{' '}
                    {agentDispatchResult.nativeToolsExecuted?.length
                      ? agentDispatchResult.nativeToolsExecuted.join(' · ')
                      : 'None reported'}
                  </p>
                  <p className="text-[9px] text-slate-500">
                    Permission does not mean execution. This view reports returned dispatch metadata, not an independent safety certification.
                  </p>
                </div>
              </div>
            )}

            {councilResult && (
              <div className="p-2.5 rounded-lg bg-[#0c1220] border border-amber-500/35 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                  <span className={councilResult.approved ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                    Council Verdict: {councilResult.approved ? 'APPROVED' : 'HOLD / REVIEW'}
                  </span>
                  <span className="text-slate-400">
                    ${councilResult.totalCostUsd.toFixed(4)} USD / ${councilResult.totalCostNzd.toFixed(4)} NZD
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                  {councilResult.briefings.map((item) => (
                    <div key={item.role} className="p-2 rounded bg-[#060913] border border-slate-800 space-y-0.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span className="text-cyan-300 font-semibold">{item.role}</span>
                        <span>{item.modelId} · {item.latencyMs}ms</span>
                      </div>
                      <p className="text-[11px] text-slate-200 leading-snug">{item.output}</p>
                      {item.toolsUsed.length > 0 && (
                        <div className="pt-1 border-t border-slate-800 space-y-0.5">
                          <p className="text-[10px] text-slate-500 leading-relaxed">
                            <span className="text-slate-400 font-semibold">Tools available:</span>{' '}
                            {item.toolsUsed.join(' · ')}
                          </p>
                          <p className="text-[10px] text-slate-500 leading-relaxed">
                            <span className="text-emerald-400 font-semibold">Tools executed:</span>{' '}
                            {item.nativeToolsExecuted?.length
                              ? item.nativeToolsExecuted.join(' · ')
                              : 'None'}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {AGENT_ROLES.map((role) => {
              const meta = AGENT_ROLE_METADATA[role];
              const agentStatus = fleetReport?.agents.find((a) => a.role === role);
              const latestMemory =
                agentStatus?.recentMemories?.[agentStatus.recentMemories.length - 1];
              const isSelected = selectedAgentRole === role;
              return (
                <div
                  key={role}
                  className={`p-2.5 rounded-xl bg-[#060913] border space-y-1.5 transition-colors ${
                    isSelected ? 'border-cyan-500/50' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono text-[10px] text-cyan-400">
                          {meta.code}
                        </span>
                        <span className="font-medium text-slate-200 truncate">
                          {role}
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-slate-500 truncate">
                        {meta.specialty} · mem:{agentStatus?.memoryDepth ?? 0}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={agentModelMap[role] ?? 'openai-gpt-6.2-sol'}
                        disabled={savingMatrix}
                        onChange={(e) =>
                          void handleAgentModelChange(role, e.target.value as HybridModelId)
                        }
                        className="max-w-[155px] rounded-lg bg-[#0c1220] border border-slate-700 px-2 py-1 text-[11px] font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                      >
                        {models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleSelectWorkbenchAgent(role)}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-mono whitespace-nowrap ${
                          isSelected
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                            : 'bg-[#0c1220] text-slate-300 border-slate-700 hover:text-cyan-300'
                        }`}
                      >
                        Task
                      </button>
                    </div>
                  </div>
                  {latestMemory && (
                    <p className="text-[10px] text-slate-400 truncate">
                      Last memory ({latestMemory.modelId}): {latestMemory.summary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-300">
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>24/7 Hybrid Fleet ({models.length} Models)</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-400">
                Failover Armed
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
              {DISPLAY_PROVIDERS.map((provider) => {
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

      {subView === 'evaluation' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <section className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-violet-300" />
              <h3 className="text-xs font-semibold text-slate-100">Model Quality Evaluation</h3>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              Submit independently measured candidate and baseline samples. At least five samples per model are required. Safety failures block promotion; passing results are recommendations only and never change active routing.
            </p>
            <label className="block text-[10px] font-mono text-slate-400">
              Server evaluation token · kept in this panel's memory only
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={evaluationToken}
                onChange={(event) => setEvaluationToken(event.target.value)}
                placeholder="Paste MODEL_EVALUATION_TOKEN"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0c1220] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-violet-400"
              />
            </label>
            <label className="block text-[10px] font-mono text-slate-400">
              Evaluation payload · JSON
              <textarea
                value={evaluationPayload}
                onChange={(event) => setEvaluationPayload(event.target.value)}
                rows={12}
                spellCheck={false}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0c1220] px-2.5 py-2 text-[10px] font-mono text-slate-200 outline-none focus:border-violet-400"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={evaluationBusy || !evaluationToken}
                onClick={() => void submitModelEvaluation()}
                className="px-3 py-2 rounded-lg bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[11px] font-semibold disabled:opacity-40"
              >
                {evaluationBusy ? 'Working…' : 'Submit evaluation'}
              </button>
              <button
                type="button"
                disabled={evaluationBusy || !evaluationToken}
                onClick={() => void loadEvaluationHistory()}
                className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-[11px] disabled:opacity-40"
              >
                Load history
              </button>
              <button
                type="button"
                onClick={() => { setEvaluationToken(''); setEvaluationHistory(null); setEvaluationNotice(null); setEvaluationError(null); }}
                className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 text-[11px]"
              >
                Clear token
              </button>
            </div>
            {evaluationError && <p role="alert" className="text-[10px] text-rose-300">{evaluationError}</p>}
            {evaluationNotice && <p role="status" className="text-[10px] text-emerald-300">{evaluationNotice}</p>}
          </section>
          <section className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-300" />
              <h3 className="text-xs font-semibold text-slate-100">Live Model Operations Telemetry</h3>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              Read-only request history from standard and streaming model calls. Attempts sharing a request ID belong to the same fallback chain. Prompts and responses are never shown or stored here; usage provenance and estimated cost remain distinct.
            </p>
            <label className="block text-[10px] font-mono text-slate-400">
              Server telemetry token · panel memory only
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={telemetryToken}
                onChange={(event) => setTelemetryToken(event.target.value)}
                placeholder="Paste MODEL_CALL_TELEMETRY_TOKEN"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0c1220] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={telemetryBusy || !telemetryToken}
                onClick={() => void loadModelTelemetry()}
                className="px-3 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold disabled:opacity-40"
              >
                {telemetryBusy ? 'Loading…' : 'Refresh telemetry'}
              </button>
              <button
                type="button"
                onClick={() => { setTelemetryToken(''); setTelemetryData(null); setTelemetryError(null); }}
                className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 text-[11px]"
              >
                Clear token
              </button>
            </div>
            {telemetryError && <p role="alert" className="text-[10px] text-rose-300">{telemetryError}</p>}
            {telemetryData && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Retained</p><p className="text-sm font-mono text-cyan-200">{telemetryData.retained}/{telemetryData.capacity}</p></div>
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Dropped</p><p className="text-sm font-mono text-amber-200">{telemetryData.dropped}</p></div>
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Successes</p><p className="text-sm font-mono text-emerald-200">{telemetryData.events.filter((event) => event.status === 'success').length}</p></div>
                </div>
                {telemetryData.events.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No model calls recorded in this server process yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                    {telemetryData.events.slice().reverse().map((event) => (
                      <div key={event.id} className="p-2 rounded-lg bg-[#0c1220] border border-slate-800 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold text-slate-200 truncate">{event.modelId}</span>
                          <span className={`text-[9px] font-mono ${event.status === 'success' ? 'text-emerald-300' : 'text-rose-300'}`}>{event.status.toUpperCase()}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] font-mono text-slate-400">
                          <span>{event.provider}</span>
                          <span>{event.latencyMs} ms</span>
                          <span>{event.tokens ?? '—'} tokens ({event.usageSource})</span>
                          <span>In {event.inputTokens ?? '—'} / Out {event.outputTokens ?? '—'}</span>
                          <span>Est. ${event.estimatedCostUsd == null ? '—' : event.estimatedCostUsd.toFixed(5)} USD</span>
                        </div>
                        <p className="text-[9px] text-slate-600">{new Date(event.occurredAt).toLocaleString()} · {event.errorClass ? `Error class: ${event.errorClass}` : `Cost basis: ${event.costBasis ?? 'unavailable'}`}</p>
                        {event.requestId && <p className="text-[9px] font-mono text-cyan-500/80" title={`Full request ID: ${event.requestId}`}>Fallback request · {event.requestId.slice(0, 12)}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
          <section className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <h3 className="text-xs font-semibold text-slate-100">Native Agent Tool Audit</h3>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-400">
              Read-only metadata for role-scoped tool calls: allowed outcomes, denials and errors. Tool arguments and returned data are excluded. This audit is bounded to the current server process.
            </p>
            <label className="block text-[10px] font-mono text-slate-400">
              Server audit token · panel memory only
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={toolAuditToken}
                onChange={(event) => setToolAuditToken(event.target.value)}
                placeholder="Paste NATIVE_TOOL_AUDIT_TOKEN"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0c1220] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-400"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={toolAuditBusy || !toolAuditToken}
                onClick={() => void loadNativeToolAudit()}
                className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold disabled:opacity-40"
              >
                {toolAuditBusy ? 'Loading…' : 'Refresh tool audit'}
              </button>
              <button
                type="button"
                onClick={() => { setToolAuditToken(''); setToolAuditData(null); setToolAuditError(null); }}
                className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 text-[11px]"
              >
                Clear token
              </button>
            </div>
            {toolAuditError && <p role="alert" className="text-[10px] text-rose-300">{toolAuditError}</p>}
            {toolAuditData && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Retained</p><p className="text-sm font-mono text-emerald-200">{toolAuditData.retained}/{toolAuditData.capacity}</p></div>
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Dropped</p><p className="text-sm font-mono text-amber-200">{toolAuditData.dropped}</p></div>
                  <div className="rounded-lg bg-[#0c1220] p-2"><p className="text-[9px] text-slate-500">Denied</p><p className="text-sm font-mono text-rose-200">{toolAuditData.events.filter((event) => event.outcome === 'denied').length}</p></div>
                </div>
                {toolAuditData.events.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No native tool events retained in this server process yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                    {toolAuditData.events.slice().reverse().map((event, index) => (
                      <div key={`${event.occurredAt}-${event.role}-${event.toolName}-${index}`} className="p-2 rounded-lg bg-[#0c1220] border border-slate-800 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold text-slate-200 truncate">{event.role} · {event.toolName}</span>
                          <span className={`text-[9px] font-mono ${event.outcome === 'success' ? 'text-emerald-300' : event.outcome === 'denied' ? 'text-amber-300' : 'text-rose-300'}`}>{event.outcome.toUpperCase()}</span>
                        </div>
                        <p className="text-[9px] font-mono text-slate-500">{event.durationMs} ms · {new Date(event.occurredAt).toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
          {evaluationHistory && (
            <section className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>Process-local history</span>
                <span>{evaluationHistory.retained}/{evaluationHistory.capacity} retained · {evaluationHistory.dropped} dropped</span>
              </div>
              {evaluationHistory.records.length === 0 ? (
                <p className="text-[11px] text-slate-500">No evaluations recorded in this process.</p>
              ) : evaluationHistory.records.slice().reverse().map((record, index) => {
                const decision = record.decision as { status?: string; reason?: string; candidate?: { qualityScore?: number; meanLatencyMs?: number; meanCostUsd?: number } } | undefined;
                return (
                  <div key={String(record.id ?? index)} className="p-2 rounded-lg bg-[#0c1220] border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-200 truncate">{String(record.candidateModel ?? 'Candidate')} vs {String(record.baselineModel ?? 'Baseline')}</span>
                      <span className={`text-[9px] font-mono ${decision?.status === 'promotion-candidate' ? 'text-emerald-300' : decision?.status === 'blocked' ? 'text-rose-300' : 'text-amber-300'}`}>{decision?.status ?? 'unknown'}</span>
                    </div>
                    <p className="text-[9px] text-slate-500">{decision?.reason ?? 'No decision details.'}</p>
                    <p className="text-[9px] font-mono text-slate-400">Quality {decision?.candidate?.qualityScore ?? '—'} · {decision?.candidate?.meanLatencyMs ?? '—'} ms · ${decision?.candidate?.meanCostUsd ?? '—'}</p>
                  </div>
                );
              })}
            </section>
          )}
          <p className="text-[9px] leading-relaxed text-slate-600">
            History is memory-only and resets when the server process restarts. It is not a durable audit record. Configure the token on the server only; never put it in public client configuration or source control.
          </p>
        </div>
      )}

      {subView === 'fleet' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-semibold text-slate-200">
                  Fleet Deploy Diagnostics
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={resettingCircuits}
                  onClick={() => void handleResetCircuits()}
                  className="px-2.5 py-1 rounded bg-[#0c1220] hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-amber-300 flex items-center gap-1 disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{resettingCircuits ? 'Resetting...' : 'Reset Circuits'}</span>
                </button>
                <button
                  type="button"
                  disabled={loadingFleet}
                  onClick={() => void loadFleetReport()}
                  className="px-2.5 py-1 rounded bg-[#0c1220] hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingFleet ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {fleetReport ? (
              <>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono tabular-nums">
                  <div className="p-2 rounded-lg bg-[#0c1220] border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Models</div>
                    <div className="text-cyan-300 font-semibold">
                      {fleetReport.modelsReadyCount}/{fleetReport.modelsRegistered}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#0c1220] border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Agents</div>
                    <div className="text-emerald-300 font-semibold">
                      {fleetReport.agentsRegistered} Active
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#0c1220] border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Fleet Status</div>
                    <div
                      className={`font-semibold ${
                        fleetReport.status === 'READY'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {fleetReport.status}
                    </div>
                  </div>
                </div>

                {fleetReport.warnings.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-950/25 border border-amber-500/40 space-y-1">
                    {fleetReport.warnings.map((w) => (
                      <p key={w} className="text-[11px] font-mono text-amber-200">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono text-slate-400">
                    13-Role Memory Depth &amp; Tool Grants
                  </p>
                  <div className="space-y-1 max-h-[200px] overflow-y-auto">
                    {fleetReport.agents.map((a) => (
                      <div
                        key={a.role}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0c1220] border border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono"
                      >
                        <div className="min-w-0">
                          <span className="text-slate-200 font-semibold">{a.role}</span>
                          <span className="text-slate-500 ml-1.5">
                            · {a.tools.join(', ')}
                          </span>
                        </div>
                        <span className="shrink-0 text-cyan-300 tabular-nums">
                          mem:{a.memoryDepth}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono text-slate-400">
                    Circuit Breakers
                  </p>
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
                    {fleetReport.circuitBreakers.map((cb) => (
                      <div
                        key={cb.provider}
                        className="px-2 py-1 rounded bg-[#0c1220] border border-slate-800 flex items-center justify-between gap-1"
                      >
                        <span className="text-slate-300 truncate">{cb.provider}</span>
                        <span
                          className={
                            cb.state === 'closed'
                              ? 'text-emerald-400'
                              : cb.state === 'half-open'
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }
                        >
                          {cb.state.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs font-mono text-slate-400">
                Loading live fleet deploy diagnostics...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
