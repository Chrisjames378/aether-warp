import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  Layers,
  Pencil,
  Play,
  Plug,
  Printer,
  Radio,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import {
  AGENT_ROLES,
  AgentLogEntry,
  AgentRole,
  AutoRouteResult,
  HybridModelDescriptor,
  HybridModelId,
  HybridStrategy,
  MissionDossier,
  OutreachDispatchRecord,
  ScienceGroundingRecord,
  SpacecraftEngineeringConfig,
  STAR_SYSTEMS,
  StarSystem,
  SubscriptionRecord,
  SystemReadinessReport,
  TelemetryHistoryPoint,
  USD_TO_NZD,
} from './shared/warpTypes';
import {
  computeClientTelemetry,
  computeSpacecraftEngineering,
  formatTransitDuration,
} from './utils/warpPhysics';
import { CameraPreset, StarshipViewport } from './components/StarshipViewport';
import { HybridModelsPanel } from './components/HybridModelsPanel';
import { BillingModal } from './components/BillingModal';
import { WarpHistoryChart } from './components/WarpHistoryChart';
import { TransitPredictionDialog } from './components/TransitPredictionDialog';
import { MetricProfileChart } from './components/MetricProfileChart';
import { MissionReportPrintModal } from './components/MissionReportPrintModal';
import { IntegrationsHubModal } from './components/IntegrationsHubModal';
import { ShowcaseView } from './components/ShowcaseView';
import { SpacecraftSystemsModal } from './components/SpacecraftSystemsModal';
import { ScienceBrowserModal } from './components/ScienceBrowserModal';
import { ManualAndTermuxModal } from './components/ManualAndTermuxModal';
import { Analytics } from '@vercel/analytics/react';

const AGENT_COLORS: Record<string, string> = {
  Director: 'text-cyan-400',
  'Propulsion Physicist': 'text-sky-400',
  'Red-Team Critic': 'text-rose-400',
  'Naval CAD': 'text-amber-400',
  'Exo-Suit BioMed': 'text-emerald-400',
  'Astrophysics Nav': 'text-cyan-300',
  'Colony Robotics': 'text-orange-400',
};

const DEFAULT_AGENT_MAP: Record<AgentRole, HybridModelId> = {
  Director: 'openai-gpt-4o-mini',
  'Propulsion Physicist': 'openai-gpt-4o',
  'Red-Team Critic': 'openai-o3-mini',
  'Naval CAD': 'openai-gpt-4.1-mini',
  'Exo-Suit BioMed': 'openai-gpt-4o-mini',
  'Astrophysics Nav': 'openai-gpt-4o',
  'Colony Robotics': 'openai-gpt-4o-mini',
};

export default function App() {
  const [warpSpeed, setWarpSpeed] = useState(10);
  const [selectedStarId, setSelectedStarId] = useState('proxima-b');
  const [missionProgress, setMissionProgress] = useState(0);
  const [missionPhase, setMissionPhase] = useState(
    'Standby: Ready for Autonomous R&D Dispatch',
  );
  const [spentUsd, setSpentUsd] = useState(0);
  const [budgetUsd, setBudgetUsd] = useState(5.0);
  const [cycleActive, setCycleActive] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('full');
  const [routingStrategy, setRoutingStrategy] =
    useState<HybridStrategy>('balanced');
  const [agentModelMap, setAgentModelMap] =
    useState<Record<AgentRole, HybridModelId>>(DEFAULT_AGENT_MAP);
  const [hybridModels, setHybridModels] = useState<HybridModelDescriptor[]>([]);
  const [routingHistory, setRoutingHistory] = useState<AutoRouteResult[]>([]);
  const [activeSubscriptions, setActiveSubscriptions] = useState<
    Record<string, SubscriptionRecord>
  >({});
  const [dossier, setDossier] = useState<MissionDossier>({
    propulsion:
      'Alcubierre-Lentz positive-energy soliton geometry (T_00 > 0) driven by dual counter-rotating REBCO superconducting plasma toroids (28T) and 4.8 GW p-B11 fusion.',
    spacesuit:
      'Mechanical counter-pressure (MCP) electro-active elastomer bio-suit applying uniform 29.6 kPa compression with BNNT hydrogenated radiation liner.',
    colony_payload:
      '42,800 kg autonomous Von Neumann seed-ship with multi-axis electron-beam & regolith sintering fabricators plus 12 quadruped surface scouts.',
    communications:
      '1.5m aperture 1550 nm deep-space photon-counting PPM optical laser transceiver paired with modulated soliton collapse emergency gravitational beacons.',
  });

  const [rightTab, setRightTab] = useState<'feed' | 'hybrid' | 'dossier'>('hybrid');
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [readinessReport, setReadinessReport] =
    useState<SystemReadinessReport | null>(null);
  const [probingStack, setProbingStack] = useState(false);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryPoint[]>(
    [],
  );
  const [autopilot24x7, setAutopilot24x7] = useState(true);
  const [cycleIntervalSeconds, setCycleIntervalSeconds] = useState(120);
  const [nextCycleAt, setNextCycleAt] = useState<string | null>(null);
  const [totalCyclesCompleted, setTotalCyclesCompleted] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scienceGrounding, setScienceGrounding] =
    useState<ScienceGroundingRecord | null>(null);
  const [refreshingScience, setRefreshingScience] = useState(false);
  const [outreachDispatches, setOutreachDispatches] = useState<
    OutreachDispatchRecord[]
  >([]);
  const [viewMode, setViewMode] = useState<'console' | 'showcase'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('view') === 'showcase' ||
        window.location.pathname.endsWith('/showcase') ||
        window.location.pathname.endsWith('/advertise')
      ) {
        return 'showcase';
      }
    }
    return 'console';
  });
  const [customStars, setCustomStars] = useState<StarSystem[]>([]);
  const [spacecraftConfig, setSpacecraftConfig] = useState<SpacecraftEngineeringConfig>({
    crewCount: 6,
    seedShipMassKg: 42800,
    shieldThicknessCm: 12,
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTransitDialogOpen, setIsTransitDialogOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isIntegrationsOpen, setIsIntegrationsOpen] = useState(false);
  const [isSystemsLabOpen, setIsSystemsLabOpen] = useState(false);
  const [isScienceBrowserOpen, setIsScienceBrowserOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [manualInitialTab, setManualInitialTab] = useState<
    'quickstart' | 'physics' | 'agents' | 'termux'
  >('quickstart');
  const [feedSearch, setFeedSearch] = useState('');
  const [feedRoleFilter, setFeedRoleFilter] = useState<'ALL' | AgentRole>('ALL');
  const [confirmReset, setConfirmReset] = useState(false);
  const [resettingMission, setResettingMission] = useState(false);
  const [editingDossierKey, setEditingDossierKey] = useState<keyof MissionDossier | null>(null);
  const [draftDossierText, setDraftDossierText] = useState('');
  const [savingDossierKey, setSavingDossierKey] = useState<keyof MissionDossier | null>(null);
  const [auditingDossierKey, setAuditingDossierKey] = useState<keyof MissionDossier | null>(null);
  const [expandedDossier, setExpandedDossier] = useState<Record<string, boolean>>({
    propulsion: true,
    spacesuit: true,
    colony_payload: false,
    communications: false,
  });
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    tone: 'cyan' | 'emerald' | 'amber' | 'rose';
  } | null>(null);

  const logScrollRef = useRef<HTMLDivElement>(null);

  const showToast = (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose' = 'cyan',
  ) => {
    setToast({ title, subtitle, tone });
  };

  useEffect(() => {
    const ticker = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const applySnapshot = (s: Record<string, unknown>) => {
    const incomingCustomStars = Array.isArray(s.customStars)
      ? (s.customStars as StarSystem[])
      : null;
    if (incomingCustomStars) {
      setCustomStars(incomingCustomStars);
    }
    if (typeof s.progress === 'number') setMissionProgress(s.progress);
    if (typeof s.phase === 'string') setMissionPhase(s.phase);
    if (typeof s.warpFactor === 'number') setWarpSpeed(s.warpFactor);
    if (typeof s.dailySpendUsd === 'number') setSpentUsd(s.dailySpendUsd);
    if (typeof s.budgetUsd === 'number') setBudgetUsd(s.budgetUsd);
    if (typeof s.cycleActive === 'boolean') setCycleActive(s.cycleActive);
    if (typeof s.autopilot24x7 === 'boolean') setAutopilot24x7(s.autopilot24x7);
    if (typeof s.cycleIntervalSeconds === 'number') {
      setCycleIntervalSeconds(s.cycleIntervalSeconds);
    }
    if (typeof s.nextCycleAt === 'string' || s.nextCycleAt === null) {
      setNextCycleAt(s.nextCycleAt);
    }
    if (typeof s.totalCyclesCompleted === 'number') {
      setTotalCyclesCompleted(s.totalCyclesCompleted);
    }
    if (typeof s.routingStrategy === 'string') {
      setRoutingStrategy(s.routingStrategy as HybridStrategy);
    }
    if (s.agentModelMap && typeof s.agentModelMap === 'object') {
      setAgentModelMap(s.agentModelMap as Record<AgentRole, HybridModelId>);
    }
    if (s.dossier && typeof s.dossier === 'object') {
      setDossier(s.dossier as MissionDossier);
    }
    if ('scienceGrounding' in s) {
      setScienceGrounding((s.scienceGrounding as ScienceGroundingRecord) ?? null);
    }
    if (s.activeSubscriptions && typeof s.activeSubscriptions === 'object') {
      setActiveSubscriptions(
        s.activeSubscriptions as Record<string, SubscriptionRecord>,
      );
    }
    if (typeof s.targetSystem === 'string') {
      const pool = [...STAR_SYSTEMS, ...(incomingCustomStars ?? customStars)];
      const match = pool.find((st) => st.shortName === s.targetSystem);
      if (match) setSelectedStarId(match.id);
    }
    if (Array.isArray(s.telemetryHistory)) {
      setTelemetryHistory(s.telemetryHistory as TelemetryHistoryPoint[]);
    }
    if (Array.isArray(s.outreachDispatches)) {
      setOutreachDispatches(s.outreachDispatches as OutreachDispatchRecord[]);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/mission/status')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.state) applySnapshot(data.state);
        if (Array.isArray(data.logs)) setAgentLogs(data.logs);
      })
      .catch(() => {
        // Handled by WebSocket reconnect
      });

    fetch('/api/hybrid-models')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data.models)) setHybridModels(data.models);
        if (Array.isArray(data.routingHistory)) {
          setRoutingHistory(data.routingHistory);
        }
      })
      .catch(() => {});

    fetch('/api/system/readiness')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data && typeof data.operationalPct === 'number') {
          setReadinessReport(data as SystemReadinessReport);
        }
      })
      .catch(() => {});

    let ws: WebSocket | null = null;
    let reconnectTimer: number | undefined;

    const connectWs = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/telemetry`);
      ws.onopen = () => {
        if (active) setWsConnected(true);
      };
      ws.onmessage = (evt) => {
        if (!active) return;
        try {
          const payload = JSON.parse(evt.data);
          if (payload.state) applySnapshot(payload.state);
          if (payload.type === 'HEARTBEAT') {
            if (typeof payload.autopilot24x7 === 'boolean') {
              setAutopilot24x7(payload.autopilot24x7);
            }
            if (typeof payload.cycleIntervalSeconds === 'number') {
              setCycleIntervalSeconds(payload.cycleIntervalSeconds);
            }
            if (typeof payload.nextCycleAt === 'string' || payload.nextCycleAt === null) {
              setNextCycleAt(payload.nextCycleAt);
            }
            if (typeof payload.cycleActive === 'boolean') {
              setCycleActive(payload.cycleActive);
            }
            if (typeof payload.totalCyclesCompleted === 'number') {
              setTotalCyclesCompleted(payload.totalCyclesCompleted);
            }
          } else if (payload.type === 'INIT' && Array.isArray(payload.logs)) {
            setAgentLogs(payload.logs);
          } else if (payload.type === 'AGENT_LOG' && payload.log) {
            setAgentLogs((prev) => {
              if (prev.some((item) => item.id === payload.log.id)) return prev;
              return [...prev.slice(-60), payload.log];
            });
          }
        } catch {
          // Ignore malformed ws message
        }
      };
      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        reconnectTimer = window.setTimeout(connectWs, 3000);
      };
    };

    connectWs();

    return () => {
      active = false;
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  useEffect(() => {
    if (logScrollRef.current && rightTab === 'feed') {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
    }
  }, [agentLogs, rightTab]);

  const allStars = useMemo(() => [...STAR_SYSTEMS, ...customStars], [customStars]);

  const currentStar = useMemo(
    () => allStars.find((s) => s.id === selectedStarId) || allStars[0],
    [allStars, selectedStarId],
  );

  const telemetry = useMemo(
    () => computeClientTelemetry(warpSpeed, currentStar.distanceLy),
    [warpSpeed, currentStar.distanceLy],
  );

  const spacecraftMetrics = useMemo(
    () =>
      computeSpacecraftEngineering(
        warpSpeed,
        currentStar.distanceLy,
        spacecraftConfig,
      ),
    [warpSpeed, currentStar.distanceLy, spacecraftConfig],
  );

  const transitLabel = useMemo(
    () => formatTransitDuration(currentStar.distanceLy, warpSpeed),
    [currentStar.distanceLy, warpSpeed],
  );

  const filteredAgentLogs = useMemo(() => {
    const query = feedSearch.trim().toLowerCase();
    return agentLogs.filter((log) => {
      if (feedRoleFilter !== 'ALL' && log.agent !== feedRoleFilter) {
        return false;
      }
      if (!query) return true;
      return (
        log.message.toLowerCase().includes(query) ||
        log.agent.toLowerCase().includes(query) ||
        (log.modelId || '').toLowerCase().includes(query)
      );
    });
  }, [agentLogs, feedRoleFilter, feedSearch]);

  const syncParametersToServer = async (
    nextWarp: number,
    nextStarId: string,
    overrideStars?: StarSystem[],
  ) => {
    const pool = overrideStars ?? allStars;
    const star = pool.find((s) => s.id === nextStarId) || currentStar;
    try {
      const res = await fetch('/api/mission/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warpFactor: nextWarp,
          targetSystem: star.shortName,
          targetDistanceLy: star.distanceLy,
          isRunning: true,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          state?: { telemetryHistory?: TelemetryHistoryPoint[] };
        };
        if (Array.isArray(data.state?.telemetryHistory)) {
          setTelemetryHistory(data.state.telemetryHistory);
        }
      }
    } catch {
      // Optimistic local state continues seamlessly
    }
  };

  const handleTriggerCycle = async () => {
    showToast(
      'Agent Cycle Queued',
      `Dispatching hybrid AI models for ${currentStar.shortName} at ${warpSpeed.toFixed(1)}c`,
      'cyan',
    );
    try {
      const res = await fetch('/api/mission/trigger-cycle', { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        showToast('Cycle Dispatch Error', err.error || 'Failed to start cycle', 'rose');
      }
    } catch {
      showToast('Connection Error', 'Unable to reach telemetry server.', 'rose');
    }
  };

  const handleSyncNotion = async () => {
    try {
      const res = await fetch('/api/sync/notion', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Sync failed (${res.status})`);
      }
      showToast(
        'Dossier Exported',
        data.message || 'Mission dossier snapshot saved.',
        'emerald',
      );
    } catch (err) {
      showToast(
        'Sync Error',
        err instanceof Error ? err.message : 'Failed to reach sync endpoint.',
        'rose',
      );
    }
  };

  const handleTestWebhook = async (milestonePct = 50) => {
    try {
      const res = await fetch(`/api/webhook/test/${milestonePct}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Webhook failed (${res.status})`);
      }
      showToast(
        'Webhook Delivered',
        data.message || `Milestone ${milestonePct}% webhook delivered.`,
        'emerald',
      );
    } catch (err) {
      showToast(
        'Webhook Not Configured',
        err instanceof Error ? err.message : 'Unable to deliver webhook.',
        'amber',
      );
    }
  };

  const switchViewMode = (nextMode: 'console' | 'showcase') => {
    setViewMode(nextMode);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextMode === 'showcase') {
        url.searchParams.set('view', 'showcase');
      } else {
        url.searchParams.delete('view');
        url.searchParams.delete('ref');
      }
      window.history.replaceState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleRunLiveProbe = async () => {
    if (probingStack) return;
    setProbingStack(true);
    try {
      const res = await fetch('/api/system/probe', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Probe failed (${res.status})`);
      }
      const report = data as SystemReadinessReport;
      setReadinessReport(report);
      showToast(
        `Live Stack Check: ${report.operationalPct}% Working`,
        `${report.workingCount} of ${report.totalCount} verified subsystems operational.`,
        report.operationalPct === 100 ? 'emerald' : 'amber',
      );
    } catch (err) {
      showToast(
        'Probe Error',
        err instanceof Error ? err.message : 'Unable to run live stack check.',
        'rose',
      );
    } finally {
      setProbingStack(false);
    }
  };

  const handleUpdateRouting = async (
    strategy: HybridStrategy,
    customMap?: Record<AgentRole, HybridModelId>,
  ) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        routingStrategy: strategy,
        dailyBudgetUsd: budgetUsd,
        agentModelMap: customMap,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || `Failed to update routing (${res.status})`;
      showToast('Routing Update Error', msg, 'rose');
      throw new Error(msg);
    }
    if (data.state) applySnapshot(data.state);
    showToast(
      'Hybrid Router Updated',
      `Active strategy: ${strategy.toUpperCase()}`,
      'emerald',
    );
  };

  const handleSaveSettings = async (
    strategy: HybridStrategy,
    nextBudgetUsd: number,
    nextAutopilot: boolean,
    nextIntervalSec: number,
  ) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        routingStrategy: strategy,
        dailyBudgetUsd: nextBudgetUsd,
        autopilot24x7: nextAutopilot,
        cycleIntervalSeconds: nextIntervalSec,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || `Failed to save settings (${res.status})`;
      showToast('Settings Error', msg, 'rose');
      throw new Error(msg);
    }
    if (data.state) applySnapshot(data.state);
    showToast(
      'Settings Saved',
      `Routing: ${strategy.toUpperCase()} · 24/7 ${nextAutopilot ? 'ON' : 'PAUSED'} (${nextIntervalSec}s) · Cap $${nextBudgetUsd.toFixed(2)}`,
      'emerald',
    );
  };

  const handleToggleAutopilot = async () => {
    const nextState = !autopilot24x7;
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autopilot24x7: nextState }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Toggle failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      showToast(
        nextState ? '24/7 Autopilot Armed' : '24/7 Autopilot Paused',
        nextState
          ? `Cycles run automatically every ${cycleIntervalSeconds}s with multi-provider failover.`
          : 'Background cycle scheduler paused; manual dispatch stays ready.',
        nextState ? 'emerald' : 'amber',
      );
    } catch (err) {
      showToast(
        'Scheduler Error',
        err instanceof Error ? err.message : 'Unable to update 24/7 scheduler.',
        'rose',
      );
    }
  };

  const handleRefreshScience = async () => {
    if (refreshingScience) return;
    setRefreshingScience(true);
    try {
      const res = await fetch('/api/science/refresh', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Refresh failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      showToast(
        'Live Scientific Grounding Refreshed',
        'Synced latest arXiv warp paper & NASA Exoplanet Archive record.',
        'emerald',
      );
    } catch (err) {
      showToast(
        'Science Feed Error',
        err instanceof Error ? err.message : 'Unable to refresh arXiv/NASA.',
        'rose',
      );
    } finally {
      setRefreshingScience(false);
    }
  };

  const handleResetCampaign = async () => {
    if (resettingMission) return;
    setResettingMission(true);
    try {
      const res = await fetch('/api/mission/reset', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Reset failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      setAgentLogs([]);
      setRoutingHistory([]);
      setConfirmReset(false);
      showToast(
        'Mission Campaign Reset',
        'Progress, cycle count, daily spend, and agent feed cleared to zero baseline.',
        'emerald',
      );
    } catch (err) {
      showToast(
        'Reset Error',
        err instanceof Error ? err.message : 'Unable to reset mission state.',
        'rose',
      );
    } finally {
      setResettingMission(false);
    }
  };

  const handleExportLogsCsv = () => {
    if (filteredAgentLogs.length === 0) {
      showToast('No Logs to Export', 'Run an autonomous cycle first to capture logs.', 'amber');
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'timestamp',
      'agent',
      'modelId',
      'provider',
      'tokens',
      'costUsd',
      'latencyMs',
      'message',
    ].join(',');
    const rows = filteredAgentLogs.map((log) =>
      [
        esc(log.timestamp),
        esc(log.agent),
        esc(log.modelId || ''),
        esc(log.provider || ''),
        log.tokens ?? 0,
        Number(log.costUsd || 0).toFixed(6),
        log.latencyMs ?? 0,
        esc(log.message),
      ].join(','),
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AETHER-WARP_Agent_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(
      'CSV Exported',
      `Downloaded ${filteredAgentLogs.length} agent verification rows.`,
      'emerald',
    );
  };

  const handleSaveDossierEdit = async (key: keyof MissionDossier) => {
    const trimmed = draftDossierText.trim();
    if (!trimmed || savingDossierKey) return;
    setSavingDossierKey(key);
    try {
      const res = await fetch('/api/dossier/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, content: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Save failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      setEditingDossierKey(null);
      showToast('Dossier Updated', `Saved manual engineering revision for ${key}.`, 'emerald');
    } catch (err) {
      showToast(
        'Dossier Save Error',
        err instanceof Error ? err.message : 'Unable to save dossier revision.',
        'rose',
      );
    } finally {
      setSavingDossierKey(null);
    }
  };

  const handleAuditDossier = async (key: keyof MissionDossier) => {
    if (auditingDossierKey) return;
    setAuditingDossierKey(key);
    try {
      const res = await fetch('/api/dossier/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Audit failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      if (data.log) {
        const logEntry = data.log as AgentLogEntry;
        setAgentLogs((prev) => {
          if (prev.some((item) => item.id === logEntry.id)) return prev;
          return [...prev.slice(-60), logEntry];
        });
      }
      showToast(
        'AI Specialist Audit Complete',
        `Updated ${key} specification via OpenAI specialist model.`,
        'emerald',
      );
    } catch (err) {
      showToast(
        'Specialist Audit Error',
        err instanceof Error ? err.message : 'Configure OPENAI_API_KEY in Secrets to run AI audits.',
        'rose',
      );
    } finally {
      setAuditingDossierKey(null);
    }
  };

  const handleExportBlueprint = async () => {
    try {
      const res = await fetch('/api/mission/export');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Export failed (${res.status})`);
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `AETHER-WARP_Blueprint_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(
        'Blueprint Exported',
        'Downloaded portable mission configuration & dossier snapshot.',
        'emerald',
      );
    } catch (err) {
      showToast(
        'Export Error',
        err instanceof Error ? err.message : 'Unable to export mission blueprint.',
        'rose',
      );
    }
  };

  const handleImportBlueprint = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const res = await fetch('/api/mission/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Import failed (${res.status})`);
      }
      if (data.state) applySnapshot(data.state);
      showToast(
        'Blueprint Imported',
        'Restored mission target, custom stars, hybrid routing, and subsystem dossiers.',
        'emerald',
      );
    } catch (err) {
      showToast(
        'Import Error',
        err instanceof Error ? err.message : 'Invalid blueprint JSON file.',
        'rose',
      );
    }
  };

  const dossierSections: {
    id: keyof MissionDossier;
    title: string;
    subsystemCode: string;
    status: string;
    summary: string;
    specs: { label: string; value: string }[];
  }[] = [
    {
      id: 'propulsion',
      title: 'Spacecraft Propulsion — Alcubierre-Lentz Soliton Drive',
      subsystemCode: 'PROP-ALS-09',
      status: 'Nominal',
      summary: dossier.propulsion,
      specs: [
        { label: 'Metric Architecture', value: 'Lentz Positive-Energy Soliton' },
        { label: 'Field Coils', value: 'Dual REBCO Toroids (28 T)' },
        {
          label: 'Core Reactor',
          value: `p-B11 Fusion (${spacecraftMetrics.fusionPowerGw.toFixed(2)} GW)`,
        },
      ],
    },
    {
      id: 'spacesuit',
      title: 'Mechanical Counter-Pressure (MCP) Exo-Suit',
      subsystemCode: 'BIO-MCP-04',
      status: 'Nominal',
      summary: dossier.spacesuit,
      specs: [
        { label: 'Compression Matrix', value: 'NiTi + Dielectric Elastomer' },
        {
          label: 'Radiation Liner',
          value: `BNNT / HfC (${spacecraftConfig.shieldThicknessCm} cm hull shield)`,
        },
        {
          label: 'Crew ECLSS Complement',
          value: `${spacecraftConfig.crewCount} Crew · 14h Suit Autonomy`,
        },
      ],
    },
    {
      id: 'colony_payload',
      title: 'Robotic Seed Ship & ISRU Colony Payload',
      subsystemCode: 'COL-VNS-12',
      status: 'Validating',
      summary: dossier.colony_payload,
      specs: [
        {
          label: 'Payload Mass Budget',
          value: `${spacecraftConfig.seedShipMassKg.toLocaleString()} kg (${spacecraftMetrics.heavyLiftLaunches} flights)`,
        },
        { label: 'Fabrication Suite', value: 'E-Beam & Regolith Sintering' },
        { label: 'Surface Scouts', value: '12 Quadrupeds · 4 Drones' },
      ],
    },
    {
      id: 'communications',
      title: 'Deep-Space Laser & Warp-Pulse Comms',
      subsystemCode: 'COM-QOP-07',
      status: 'Nominal',
      summary: dossier.communications,
      specs: [
        { label: 'Optical Carrier', value: '1550 nm PPM Photon Laser' },
        {
          label: 'Downlink Throughput',
          value: `${
            spacecraftMetrics.opticalLinkKbps >= 1000
              ? `${(spacecraftMetrics.opticalLinkKbps / 1000).toFixed(2)} Mbps`
              : `${spacecraftMetrics.opticalLinkKbps} kbps`
          } @ ${currentStar.distanceLy.toFixed(2)} ly`,
        },
        { label: 'Emergency Beacon', value: 'Soliton Collapse Gravitational Pulse' },
      ],
    },
  ];

  const spentNzd = (spentUsd * USD_TO_NZD).toFixed(2);
  const budgetNzd = (budgetUsd * USD_TO_NZD).toFixed(2);
  const nowDate = new Date(nowMs);
  const utcClockLabel = nowDate.toISOString().slice(11, 19);
  const localClockLabel = nowDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const countdownSec =
    autopilot24x7 && nextCycleAt
      ? Math.max(0, Math.ceil((Date.parse(nextCycleAt) - nowMs) / 1000))
      : null;
  const countdownLabel =
    countdownSec !== null
      ? `${String(Math.floor(countdownSec / 60)).padStart(2, '0')}:${String(countdownSec % 60).padStart(2, '0')}`
      : 'OFF';

  const shareableShowcaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?view=showcase`
      : '/?view=showcase';

  if (viewMode === 'showcase') {
    return (
      <>
        {toast && (
          <div className="no-print fixed bottom-5 right-5 z-50 max-w-md">
            <div
              className={`px-4 py-3 rounded-xl bg-[#0c1220] border shadow-2xl flex items-start gap-3 ${
                toast.tone === 'emerald'
                  ? 'border-emerald-500/50'
                  : toast.tone === 'amber'
                    ? 'border-amber-500/50'
                    : toast.tone === 'rose'
                      ? 'border-rose-500/50'
                      : 'border-cyan-500/50'
              }`}
            >
              <div className="flex-1">
                <p className="text-xs font-semibold text-slate-100">{toast.title}</p>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {toast.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <ShowcaseView
          shareableUrl={shareableShowcaseUrl}
          sharedAppPublicUrl={shareableShowcaseUrl}
          currentStar={currentStar}
          warpSpeed={warpSpeed}
          missionProgress={missionProgress}
          totalCyclesCompleted={totalCyclesCompleted}
          telemetry={telemetry}
          dossier={dossier}
          scienceGrounding={scienceGrounding}
          readinessReport={readinessReport}
          outreachDispatches={outreachDispatches}
          onEnterConsole={() => switchViewMode('console')}
          onOpenPrintReport={() => setIsReportOpen(true)}
          onDispatchRecorded={(rec) =>
            setOutreachDispatches((prev) => [...prev.slice(-24), rec])
          }
          onToast={showToast}
        />

        <MissionReportPrintModal
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          generatedAtIso={nowDate.toISOString()}
          missionProgress={missionProgress}
          missionPhase={missionPhase}
          warpSpeed={warpSpeed}
          currentStar={currentStar}
          telemetry={telemetry}
          dossier={dossier}
          scienceGrounding={scienceGrounding}
          spentUsd={spentUsd}
          budgetUsd={budgetUsd}
          routingStrategy={routingStrategy}
          agentModelMap={agentModelMap}
          agentLogs={agentLogs}
          readinessReport={readinessReport}
          autopilot24x7={autopilot24x7}
          totalCyclesCompleted={totalCyclesCompleted}
          spacecraftConfig={spacecraftConfig}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`px-4 py-3 rounded-xl bg-[#0c1220] border shadow-2xl flex items-start gap-3 ${
              toast.tone === 'emerald'
                ? 'border-emerald-500/50'
                : toast.tone === 'amber'
                  ? 'border-amber-500/50'
                  : toast.tone === 'rose'
                    ? 'border-rose-500/50'
                    : 'border-cyan-500/50'
            }`}
          >
            <div className="flex-1">
              <p className="text-xs font-semibold text-slate-100">{toast.title}</p>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                {toast.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-500 hover:text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Telemetry Ribbon */}
      <header className="no-print border-b border-slate-800 bg-[#070b17] px-4 lg:px-6 py-3">
        <div className="max-w-[1800px] mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between xl:justify-start gap-3">
            <div className="flex items-center gap-2.5">
              <Rocket className="w-5 h-5 text-cyan-400 shrink-0" />
              <span className="text-base font-display font-bold tracking-wide text-slate-100 whitespace-nowrap">
                AETHER-WARP
              </span>
            </div>

            <div className="text-xs font-mono flex items-center gap-2 whitespace-nowrap">
              <span className={wsConnected ? 'text-emerald-400' : 'text-amber-400'}>
                {wsConnected ? '● Stream Live' : '▲ Reconnecting'}
              </span>
              <span className="text-slate-700">·</span>
              <span className="text-slate-300 flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 text-cyan-400" />
                <span>{utcClockLabel} UTC</span>
                <span className="text-slate-500 hidden sm:inline">
                  ({localClockLabel})
                </span>
              </span>
            </div>
          </div>

          <div className="flex-1 max-w-xl">
            <div className="flex items-center justify-between text-[11px] font-mono mb-1">
              <span className="text-slate-300 truncate pr-2">{missionPhase}</span>
              <span className="text-amber-300 shrink-0 font-semibold tabular-nums">
                {missionProgress.toFixed(1)}% · #{totalCyclesCompleted}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-amber-400 transition-all duration-300"
                style={{ width: `${missionProgress}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-[#0c1220] border border-slate-800 text-[11px] font-mono text-amber-200 flex items-center gap-1.5 tabular-nums whitespace-nowrap">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                ${spentUsd.toFixed(2)} USD / ${spentNzd} NZD
                <span className="text-slate-500">
                  {' '}
                  (Cap ${budgetUsd.toFixed(2)} / ${budgetNzd})
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleAutopilot()}
              title="Toggle 24/7 autonomous background cycles"
              className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold border flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                autopilot24x7
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#0c1220] hover:bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>
                {autopilot24x7 ? `24/7 ON · ${countdownLabel}` : '24/7 PAUSED'}
              </span>
            </button>

            <button
              type="button"
              disabled={cycleActive}
              onClick={handleTriggerCycle}
              className="px-3 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{cycleActive ? 'Cycle Running...' : 'Run Cycle'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsReportOpen(true)}
              className="px-3 py-2 rounded-lg bg-[#0c1220] hover:bg-slate-800 text-slate-100 border border-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-cyan-400" />
              <span>PDF Outcome</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setManualInitialTab('quickstart');
                setIsManualOpen(true);
              }}
              className="px-3 py-2 rounded-lg bg-[#0c1220] hover:bg-slate-800 text-slate-100 border border-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>Manual</span>
            </button>

            <button
              type="button"
              onClick={() => setIsIntegrationsOpen(true)}
              className="px-3 py-2 rounded-lg bg-[#0c1220] hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plug className="w-3.5 h-3.5 text-cyan-400" />
              <span>Integrations</span>
            </button>

            <button
              type="button"
              onClick={() => switchViewMode('showcase')}
              className="px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>NASA &amp; SpaceX Link</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-amber-400" />
              <span>Plans &amp; Hybrid AI</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Asymmetric Split Console */}
      <main className="no-print flex-1 max-w-[1800px] w-full mx-auto p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        {/* Left Parameter & Physics Column */}
        <section className="lg:col-span-4 xl:col-span-3 flex flex-col gap-4">
          <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  Warp Physics &amp; Target
                </h2>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Metric Solver
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400">
                  Warp Velocity Factor
                </label>
                <span className="text-base font-mono font-bold text-cyan-300 tabular-nums">
                  {warpSpeed.toFixed(1)}c
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                step={0.5}
                value={warpSpeed}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setWarpSpeed(val);
                  syncParametersToServer(val, selectedStarId);
                }}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                {[1, 10, 25, 50].map((presetSpeed) => (
                  <button
                    key={presetSpeed}
                    type="button"
                    onClick={() => {
                      setWarpSpeed(presetSpeed);
                      syncParametersToServer(presetSpeed, selectedStarId);
                    }}
                    className={`flex-1 py-1 rounded text-[11px] font-mono border transition-colors ${
                      Math.abs(warpSpeed - presetSpeed) < 0.05
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-semibold'
                        : 'bg-[#060913] text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {presetSpeed}c
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-slate-400">
                  Target Star System
                </label>
                <button
                  type="button"
                  onClick={() => setIsScienceBrowserOpen(true)}
                  className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                >
                  <Search className="w-3 h-3" />
                  <span>Query NASA TAP</span>
                </button>
              </div>
              <select
                value={selectedStarId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedStarId(id);
                  syncParametersToServer(warpSpeed, id);
                }}
                className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
              >
                {allStars.map((star) => (
                  <option key={star.id} value={star.id}>
                    {star.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-0.5">
                <span>{currentStar.spectralClass}</span>
                <span className="text-emerald-400">
                  {currentStar.habitabilityIndex}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 pt-1">
              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">Apparent Speed</p>
                  <p className="text-sm font-mono font-bold text-cyan-300 mt-0.5 tabular-nums">
                    {warpSpeed.toFixed(1)}c
                  </p>
                </div>
                <Zap className="w-4 h-4 text-cyan-400/70" />
              </div>

              <button
                type="button"
                onClick={() => setIsTransitDialogOpen(true)}
                className="w-full text-left p-3 rounded-lg bg-[#060913] border border-slate-800 hover:border-amber-400/60 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <span>Estimated Transit Time</span>
                    <span className="text-[10px] font-mono text-amber-400/80 group-hover:text-amber-300">
                      (Predict 1c–50c &rarr;)
                    </span>
                  </p>
                  <p className="text-sm font-mono font-bold text-amber-300 mt-0.5 tabular-nums">
                    {transitLabel}
                  </p>
                </div>
                <Globe className="w-4 h-4 text-amber-400/70 group-hover:text-amber-300 transition-colors shrink-0" />
              </button>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">
                    Exotic Fuel Mass Eq.
                  </p>
                  <p className="text-sm font-mono font-bold text-slate-100 mt-0.5 tabular-nums">
                    {Math.round(telemetry.exoticFuelMassKg).toLocaleString()} kg
                  </p>
                </div>
                <Cpu className="w-4 h-4 text-sky-400/70" />
              </div>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">
                    Internal Bubble Hawking Temp
                  </p>
                  <p className="text-sm font-mono font-bold text-sky-300 mt-0.5 tabular-nums">
                    {telemetry.hawkingBubbleTempK.toFixed(1)} K
                  </p>
                </div>
                <Activity className="w-4 h-4 text-sky-400/70" />
              </div>

              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 flex items-center justify-between sm:col-span-2 lg:col-span-1">
                <div>
                  <p className="text-[11px] text-slate-400">
                    Deceleration Gamma-Burst Offset
                  </p>
                  <p className="text-sm font-mono font-bold text-rose-300 mt-0.5 tabular-nums">
                    +{telemetry.gammaBurstOffsetAu.toFixed(1)} AU
                  </p>
                </div>
                <Radio className="w-4 h-4 text-rose-400/70" />
              </div>

              {/* Will It Actually Work? Feasibility Card */}
              <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-2.5 sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-[11px] font-semibold text-slate-200">
                      Will It Work? Feasibility
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-amber-300 tabular-nums font-semibold">
                    Real {telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                    <span className="text-slate-400">Model Sim Integrity</span>
                    <span
                      className={`font-bold tabular-nums ${
                        telemetry.viability.simConfidencePct >= 75
                          ? 'text-emerald-400'
                          : telemetry.viability.simConfidencePct >= 50
                            ? 'text-amber-300'
                            : 'text-rose-400'
                      }`}
                    >
                      {telemetry.viability.simConfidencePct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        telemetry.viability.simConfidencePct >= 75
                          ? 'bg-emerald-400'
                          : telemetry.viability.simConfidencePct >= 50
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                      }`}
                      style={{
                        width: `${telemetry.viability.simConfidencePct}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
                  <div className="px-2 py-1 rounded bg-[#0b1120] border border-slate-800/80">
                    <div className="text-slate-500">Energy</div>
                    <div className="text-cyan-300 font-semibold">
                      {telemetry.viability.energyMarginPct}%
                    </div>
                  </div>
                  <div className="px-2 py-1 rounded bg-[#0b1120] border border-slate-800/80">
                    <div className="text-slate-500">Thermal</div>
                    <div className="text-sky-300 font-semibold">
                      {telemetry.viability.thermalShieldPct}%
                    </div>
                  </div>
                  <div className="px-2 py-1 rounded bg-[#0b1120] border border-slate-800/80">
                    <div className="text-slate-500">Metric</div>
                    <div className="text-emerald-300 font-semibold">
                      {telemetry.viability.metricStabilityPct}%
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-snug">
                  {telemetry.viability.bottleneckNote}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsSystemsLabOpen(true)}
                className="w-full text-left p-3 rounded-lg bg-[#060913] border border-slate-800 hover:border-cyan-400/60 transition-colors space-y-1.5 group cursor-pointer sm:col-span-2 lg:col-span-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Spacecraft Power &amp; Mass Lab</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-400/80 group-hover:text-cyan-300">
                    Open Radar &rarr;
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>{spacecraftMetrics.fusionPowerGw.toFixed(2)} GW p-B11</span>
                  <span>{spacecraftMetrics.radiatorAreaM2.toLocaleString()} m²</span>
                  <span className="text-emerald-300">
                    {spacecraftMetrics.heavyLiftLaunches} flights
                  </span>
                </div>
              </button>

              <WarpHistoryChart
                history={
                  telemetryHistory.length > 0
                    ? telemetryHistory
                    : [
                        {
                          timestamp: new Date().toISOString(),
                          timeLabel: new Date().toISOString().slice(11, 19),
                          warpFactor: warpSpeed,
                          hawkingBubbleTempK: telemetry.hawkingBubbleTempK,
                          exoticFuelMassKg: telemetry.exoticFuelMassKg,
                          simConfidencePct: telemetry.viability.simConfidencePct,
                        },
                      ]
                }
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plug className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  Integrations &amp; Outreach Bridge
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {outreachDispatches.length} sent
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Sync Notion dossiers, fire Termux webhooks, or open the public pitch page for NASA &amp; SpaceX.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleTestWebhook(50)}
                className="py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Test Hook</span>
              </button>
              <button
                type="button"
                onClick={() => setIsIntegrationsOpen(true)}
                className="py-2 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plug className="w-3.5 h-3.5 text-cyan-400" />
                <span>All Links</span>
              </button>
            </div>
          </div>
        </section>

        {/* Center 3D Digital Twin Stage */}
        <section className="lg:col-span-8 xl:col-span-5 flex flex-col">
          <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-3.5 flex-1 flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  3D Alcubierre Starship Digital Twin
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Wall Grad {telemetry.wallGradientPeak.toFixed(4)}
              </span>
            </div>
            <div className="flex-1 flex min-h-[380px]">
              <StarshipViewport
                warpSpeed={warpSpeed}
                cameraPreset={cameraPreset}
                onSelectPreset={setCameraPreset}
              />
            </div>
            <MetricProfileChart
              profile={telemetry.radialProfile}
              warpSpeed={warpSpeed}
            />
          </div>
        </section>

        {/* Right Telemetry, Hybrid AI Models, & Dossier Console */}
        <section className="lg:col-span-12 xl:col-span-4 flex flex-col">
          <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-4 flex-1 flex flex-col min-h-[540px]">
            <div className="flex items-center gap-1.5 border-b border-slate-800 pb-3 mb-3">
              <button
                type="button"
                onClick={() => setRightTab('feed')}
                className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  rightTab === 'feed'
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                    : 'bg-[#060913] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Agent Feed</span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('hybrid')}
                className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  rightTab === 'hybrid'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                    : 'bg-[#060913] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Hybrid Models</span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('dossier')}
                className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  rightTab === 'dossier'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'bg-[#060913] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dossier</span>
              </button>
            </div>

            {rightTab === 'feed' && (
              <div className="flex-1 flex flex-col gap-2.5 min-h-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative flex-1 min-w-[140px]">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={feedSearch}
                      onChange={(e) => setFeedSearch(e.target.value)}
                      placeholder="Filter agent logs..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#060913] border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <select
                    value={feedRoleFilter}
                    onChange={(e) =>
                      setFeedRoleFilter(e.target.value as 'ALL' | AgentRole)
                    }
                    className="px-2 py-1.5 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-cyan-400"
                  >
                    <option value="ALL">All 7 Agents</option>
                    {AGENT_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleExportLogsCsv}
                    title="Download logs as CSV"
                    className="px-2.5 py-1.5 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-cyan-300 flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>CSV</span>
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      title="Reset mission progress and clear logs"
                      className="px-2.5 py-1.5 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-400 hover:text-rose-300 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={resettingMission}
                        onClick={() => void handleResetCampaign()}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[11px] font-mono text-rose-200"
                      >
                        {resettingMission ? 'Resetting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                <div
                  ref={logScrollRef}
                  className="flex-1 overflow-y-auto max-h-[480px] pr-1 space-y-2.5"
                >
                  {agentLogs.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#060913] border border-slate-800 text-center space-y-2">
                      <p className="text-xs font-mono text-slate-300">
                        No real-time AI cycle entries recorded yet.
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Click <span className="text-cyan-300">Run Cycle</span> above or await the 24/7 autonomous scheduler to stream live OpenAI agent verification logs.
                      </p>
                    </div>
                  ) : filteredAgentLogs.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#060913] border border-slate-800 text-center space-y-2">
                      <p className="text-xs font-mono text-slate-300">
                        No logs match the current filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedSearch('');
                          setFeedRoleFilter('ALL');
                        }}
                        className="text-[11px] font-mono text-cyan-400 hover:underline"
                      >
                        Clear filter
                      </button>
                    </div>
                  ) : (
                    filteredAgentLogs.map((log) => (
                      <div
                        key={log.id}
                        className={`p-3 rounded-xl bg-[#060913] border space-y-1.5 ${
                          log.error ? 'border-rose-500/40' : 'border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                          <span
                            className={`font-semibold ${
                              AGENT_COLORS[log.agent] || 'text-cyan-400'
                            }`}
                          >
                            {log.agent}
                            {log.modelId ? (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                · {log.modelId}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {log.tokens} tok · ${Number(log.costUsd || 0).toFixed(4)} ·{' '}
                            {log.timestamp}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {log.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {rightTab === 'hybrid' && (
              <HybridModelsPanel
                models={hybridModels}
                routingStrategy={routingStrategy}
                agentModelMap={agentModelMap}
                agentLogs={agentLogs}
                initialRoutingHistory={routingHistory}
                readinessReport={readinessReport}
                probingStack={probingStack}
                onRunLiveProbe={handleRunLiveProbe}
                onUpdateRouting={handleUpdateRouting}
                onToast={showToast}
              />
            )}

            {rightTab === 'dossier' && (
              <div className="flex-1 overflow-y-auto max-h-[560px] pr-1 space-y-2.5">
                {/* Live Scientific Grounding (arXiv + NASA) */}
                <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Live Scientific Grounding</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsScienceBrowserOpen(true)}
                        className="px-2 py-1 rounded bg-[#0c1220] hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-200 flex items-center gap-1"
                      >
                        <Search className="w-3 h-3 text-amber-300" />
                        <span>Explore</span>
                      </button>
                      <button
                        type="button"
                        disabled={refreshingScience}
                        onClick={() => void handleRefreshScience()}
                        className="px-2 py-1 rounded bg-[#0c1220] hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${refreshingScience ? 'animate-spin' : ''}`}
                        />
                        <span>{refreshingScience ? 'Syncing...' : 'Refresh'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsReportOpen(true)}
                        className="px-2 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-[10px] font-mono text-cyan-200 flex items-center gap-1"
                      >
                        <Printer className="w-3 h-3" />
                        <span>PDF Report</span>
                      </button>
                    </div>
                  </div>
                  {scienceGrounding ? (
                    <>
                      <p className="text-xs font-medium text-slate-200 leading-snug">
                        {scienceGrounding.arxivTitle}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {scienceGrounding.arxivSummary}
                      </p>
                      <div className="pt-1 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                        <span className="text-emerald-300">
                          NASA TAP: {scienceGrounding.exoplanetName} ·{' '}
                          {scienceGrounding.exoplanetDistPc ?? '—'} pc ·{' '}
                          {scienceGrounding.exoplanetTempK ?? '—'} K
                        </span>
                        <span className="truncate text-slate-500">
                          {scienceGrounding.arxivUrl}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] font-mono text-slate-400">
                      Syncing live arXiv &amp; NASA Exoplanet Archive TAP telemetry... Click Refresh if needed.
                    </p>
                  )}
                </div>

                {dossierSections.map((section) => {
                  const isOpen = !!expandedDossier[section.id];
                  return (
                    <div
                      key={section.id}
                      className="rounded-xl bg-[#060913] border border-slate-800 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDossier((prev) => ({
                            ...prev,
                            [section.id]: !prev[section.id],
                          }))
                        }
                        className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-900/60 transition-colors"
                      >
                        <div className="space-y-0.5 pr-2">
                          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                            <span className="text-cyan-400">
                              {section.subsystemCode}
                            </span>
                            <span>·</span>
                            <span
                              className={
                                section.status === 'Nominal'
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }
                            >
                              ● {section.status}
                            </span>
                          </div>
                          <h3 className="text-xs font-semibold text-slate-100">
                            {section.title}
                          </h3>
                        </div>
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-3 pb-3 pt-2 border-t border-slate-800 space-y-2.5">
                          {editingDossierKey === section.id ? (
                            <div className="space-y-2">
                              <textarea
                                rows={3}
                                value={draftDossierText}
                                onChange={(e) => setDraftDossierText(e.target.value)}
                                className="w-full rounded-lg bg-[#0b1120] border border-cyan-500/50 px-2.5 py-2 text-xs text-slate-100 focus:outline-none"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingDossierKey(null)}
                                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-300"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={savingDossierKey === section.id}
                                  onClick={() => void handleSaveDossierEdit(section.id)}
                                  className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[11px] font-mono text-emerald-300 flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>
                                    {savingDossierKey === section.id ? 'Saving...' : 'Save'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 leading-relaxed">
                              {section.summary}
                            </p>
                          )}

                          <div className="space-y-1.5">
                            {section.specs.map((spec) => (
                              <div
                                key={spec.label}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0b1120] border border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono"
                              >
                                <span className="text-slate-400">
                                  {spec.label}
                                </span>
                                <span className="text-cyan-300 text-right tabular-nums">
                                  {spec.value}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDossierKey(section.id);
                                setDraftDossierText(section.summary);
                              }}
                              className="px-2.5 py-1 rounded bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300 flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={auditingDossierKey === section.id}
                              onClick={() => void handleAuditDossier(section.id)}
                              className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[10px] font-mono text-amber-300 flex items-center gap-1 disabled:opacity-50"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>
                                {auditingDossierKey === section.id ? 'Auditing...' : 'AI Audit'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <div className="no-print">
        <BillingModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          routingStrategy={routingStrategy}
          budgetUsd={budgetUsd}
          autopilot24x7={autopilot24x7}
          cycleIntervalSeconds={cycleIntervalSeconds}
          models={hybridModels}
          activeSubscriptions={activeSubscriptions}
          onSaveSettings={handleSaveSettings}
        />
        <TransitPredictionDialog
          isOpen={isTransitDialogOpen}
          onClose={() => setIsTransitDialogOpen(false)}
          currentStar={currentStar}
          currentWarpSpeed={warpSpeed}
          onApplyWarpSpeed={(nextWarp) => {
            setWarpSpeed(nextWarp);
            syncParametersToServer(nextWarp, selectedStarId);
            showToast(
              'Warp Velocity Updated',
              `Applied ${nextWarp.toFixed(1)}c for ${currentStar.shortName}`,
              'cyan',
            );
          }}
        />
        <IntegrationsHubModal
          isOpen={isIntegrationsOpen}
          onClose={() => setIsIntegrationsOpen(false)}
          shareableShowcaseUrl={shareableShowcaseUrl}
          outreachDispatches={outreachDispatches}
          onSyncNotion={handleSyncNotion}
          onTestWebhook={handleTestWebhook}
          onRefreshScience={handleRefreshScience}
          onRunLiveProbe={handleRunLiveProbe}
          onOpenShowcase={() => switchViewMode('showcase')}
          onOpenTermuxGuide={() => {
            setManualInitialTab('termux');
            setIsManualOpen(true);
          }}
          onExportBlueprint={handleExportBlueprint}
          onImportBlueprint={handleImportBlueprint}
          onToast={showToast}
        />
        <SpacecraftSystemsModal
          isOpen={isSystemsLabOpen}
          onClose={() => setIsSystemsLabOpen(false)}
          warpSpeed={warpSpeed}
          currentStar={currentStar}
          allStars={allStars}
          config={spacecraftConfig}
          onChangeConfig={setSpacecraftConfig}
          onSelectStar={(starId) => {
            setSelectedStarId(starId);
            syncParametersToServer(warpSpeed, starId);
            const target = allStars.find((s) => s.id === starId);
            if (target) {
              showToast('Target Star Locked', target.name, 'emerald');
            }
          }}
        />
        <ScienceBrowserModal
          isOpen={isScienceBrowserOpen}
          onClose={() => setIsScienceBrowserOpen(false)}
          onStarSelected={(star) => {
            const nextCustom = customStars.some((c) => c.id === star.id)
              ? customStars
              : [...customStars, star];
            setCustomStars(nextCustom);
            setSelectedStarId(star.id);
            syncParametersToServer(warpSpeed, star.id, [...STAR_SYSTEMS, ...nextCustom]);
          }}
          onPaperPinned={(snapshotState) => applySnapshot(snapshotState)}
          onToast={showToast}
        />
        <ManualAndTermuxModal
          isOpen={isManualOpen}
          onClose={() => setIsManualOpen(false)}
          appBaseUrl={
            typeof window !== 'undefined' ? window.location.origin : ''
          }
          initialTab={manualInitialTab}
          onToast={showToast}
        />
      </div>

      <MissionReportPrintModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        generatedAtIso={nowDate.toISOString()}
        missionProgress={missionProgress}
        missionPhase={missionPhase}
        warpSpeed={warpSpeed}
        currentStar={currentStar}
        telemetry={telemetry}
        dossier={dossier}
        scienceGrounding={scienceGrounding}
        spentUsd={spentUsd}
        budgetUsd={budgetUsd}
        routingStrategy={routingStrategy}
        agentModelMap={agentModelMap}
        agentLogs={agentLogs}
        readinessReport={readinessReport}
        autopilot24x7={autopilot24x7}
        totalCyclesCompleted={totalCyclesCompleted}
        spacecraftConfig={spacecraftConfig}
      />
      <Analytics />
    </div>
  );
}
