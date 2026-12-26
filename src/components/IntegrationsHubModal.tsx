import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { IntegrationStatusItem, OutreachDispatchRecord } from '../shared/warpTypes';
import { AEGIS_YARD_INTEGRATION } from '../shared/aegisYardIntegration';

interface IntegrationsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  shareableShowcaseUrl: string;
  outreachDispatches: OutreachDispatchRecord[];
  onSyncNotion: () => Promise<void>;
  onTestWebhook: (milestone: number) => Promise<void>;
  onTestOutboundWebhook?: () => Promise<void>;
  onRefreshSpaceWeather?: () => Promise<void>;
  onRefreshScience: () => Promise<void>;
  onRunLiveProbe: () => Promise<void>;
  onOpenShowcase: () => void;
  onOpenTermuxGuide: () => void;
  onExportBlueprint: () => Promise<void>;
  onImportBlueprint: (file: File) => Promise<void>;
  onToast: (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose',
  ) => void;
}

export function IntegrationsHubModal({
  isOpen,
  onClose,
  shareableShowcaseUrl,
  outreachDispatches,
  onSyncNotion,
  onTestWebhook,
  onTestOutboundWebhook,
  onRefreshSpaceWeather,
  onRefreshScience,
  onRunLiveProbe,
  onOpenShowcase,
  onOpenTermuxGuide,
  onExportBlueprint,
  onImportBlueprint,
  onToast,
}: IntegrationsHubModalProps) {
  const [items, setItems] = useState<IntegrationStatusItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const statusRequestRef = useRef<AbortController | null>(null);
  const [milestonePct, setMilestonePct] = useState(50);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction('import');
    try {
      await onImportBlueprint(file);
    } finally {
      setBusyAction(null);
    }
  };

  const loadStatuses = async () => {
    statusRequestRef.current?.abort();
    const controller = new AbortController();
    statusRequestRef.current = controller;
    setLoading(true);
    try {
      const res = await fetch('/api/integrations/status', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`Integration status request failed (HTTP ${res.status}).`);
      const data: unknown = await res.json();
      if (!data || typeof data !== 'object' || !Array.isArray((data as { items?: unknown }).items)) {
        throw new Error('Integration status response had an unexpected format.');
      }
      if (!controller.signal.aborted) {
        setItems((data as { items: IntegrationStatusItem[] }).items);
        setLastRefreshedAt(new Date().toISOString());
        setStatusError(null);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatusError(error instanceof Error ? error.message : 'Unable to refresh integration status.');
    } finally {
      if (statusRequestRef.current === controller) {
        statusRequestRef.current = null;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadStatuses();
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadStatuses();
    }, 30_000);
    return () => {
      window.clearInterval(refreshTimer);
      statusRequestRef.current?.abort();
      statusRequestRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyShowcaseLink = async () => {
    try {
      await navigator.clipboard.writeText(shareableShowcaseUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
      onToast(
        'Public Showcase Link Copied',
        'Ready to send to NASA NIAC, SpaceX, or Elon Musk.',
        'emerald',
      );
    } catch {
      onToast('Copy Link', shareableShowcaseUrl, 'cyan');
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
      await loadStatuses();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Plug className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Unified Integrations &amp; Outreach Hub
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                13 specialist engineers plus 15 registered provider roles; live runtime connections are reported separately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close integrations hub"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto space-y-5">
          {/* Free app hostname and gateway readiness */}
          <section
            aria-label="Aether Warp hosting and AI gateway"
            className="rounded-xl border border-cyan-500/25 bg-gradient-to-br from-cyan-950/30 via-[#0b1120] to-[#070b17] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-300">
                  Free project address
                </p>
                <h3 className="mt-1 text-sm font-semibold text-slate-100">
                  Aether Warp on Vercel
                </h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  A verified Vercel-provided hostname is already attached to the main project. No paid domain registration is needed to open the app.
                </p>
              </div>
              <a
                href="https://aether-warp.vercel.app"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Aether Warp
              </a>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#060913]/80 px-3 py-2 font-mono text-[11px] text-cyan-200 break-all">
              https://aether-warp.vercel.app
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-300">App hostname</p>
                <p className="mt-1 text-xs font-semibold text-slate-100">Verified · Vercel</p>
                <p className="mt-1 text-[11px] text-slate-400">Free project subdomain attached to the main Aether Warp project.</p>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-amber-300">Cloudflare AI Gateway</p>
                <p className="mt-1 text-xs font-semibold text-slate-100">Provisioned · app routing off</p>
                <p className="mt-1 text-[11px] text-slate-400">Custom Gateway hostname awaits a domain zone. Provider credentials and paid inference remain inactive.</p>
              </div>
            </div>
          </section>
          {/* Public Showcase & Advertise Banner */}
          <div className="p-4 rounded-xl bg-[#0b1120] border border-cyan-500/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Shareable Showcase &amp; Executive Pitch Link (NASA / SpaceX)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Send this standalone public briefing link to NASA STMD / NIAC, SpaceX, or Elon Musk.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyShowcaseLink()}
                  className="px-3.5 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  <span>{copiedUrl ? 'Link Copied' : 'Copy Showcase URL'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShowcase();
                  }}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Showcase Page</span>
                </button>
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-cyan-300 truncate select-all">
              {shareableShowcaseUrl}
            </div>
          </div>

          {/* Live Integration Actions & Diagnostics */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  Integration Agent Roster &amp; Live Diagnostics
                </h3>
                <p className="mt-1 text-[10px] font-mono text-slate-500" role="status" aria-live="polite">
                  App-side status refreshes every 30 seconds while this panel is open
                  {lastRefreshedAt ? ` · last checked ${new Date(lastRefreshedAt).toLocaleTimeString()}` : ''}
                </p>
                {statusError && (
                  <p className="mt-1 text-[11px] text-rose-300" role="alert">
                    Refresh failed: {statusError}. Previous results are retained; retry when the server is available.
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadStatuses()}
                className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Diagnostics</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {item.name}
                      </span>
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          item.healthState === 'healthy'
                            ? 'text-emerald-400'
                            : item.healthState === 'degraded' || item.healthState === 'blocked'
                              ? 'text-rose-300'
                              : 'text-amber-300'
                        }`}
                        title={item.healthDetail || item.detail}
                      >
                        {item.healthState === 'healthy'
                          ? '● Verified'
                          : item.healthState === 'degraded'
                            ? '● Degraded'
                            : item.healthState === 'stale'
                              ? '◷ Verification stale'
                              : item.healthState === 'blocked'
                              ? '● Blocked'
                              : item.healthState === 'disabled'
                                ? '○ Not wired'
                                : item.healthState === 'configured-unverified'
                                  ? '◌ Configured · unverified'
                                  : item.healthState === 'missing-config'
                                    ? '○ Setup required'
                                    : item.configured
                                      ? '● Configured'
                                      : '○ Local Mode'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-cyan-400">{item.mode}</p>
                    {item.agentRole && (
                      <>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-violet-300">
                          Registered role · {item.agentRole}
                        </p>
                        <p className={`text-[10px] font-mono ${item.runtimeIntegrated === true ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {item.runtimeIntegrated === true
                            ? 'App runtime · Integrated'
                            : 'App runtime · Not connected (role registration only)'}
                        </p>
                      </>
                    )}
                    {item.capabilities && item.capabilities.length > 0 && (
                      <p className="text-[10px] text-slate-400 leading-snug">
                        Scope · {item.capabilities.join(' · ')}
                      </p>
                    )}
                    {item.connectionScope && (
                      <p className="text-[10px] text-slate-500">Access boundary · {item.connectionScope}</p>
                    )}
                    {item.approvalBoundary && (
                      <p className="text-[10px] text-amber-300/80 leading-snug">
                        Approval gate · {item.approvalBoundary}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 leading-snug">{item.detail}</p>
                    {item.healthState && item.healthDetail && (
                      <p className="text-[10px] text-slate-500 leading-snug">
                        {item.healthDetail}
                        {item.lastVerifiedAt
                          ? ` Last verified: ${new Date(item.lastVerifiedAt).toLocaleString()}.`
                          : ''}
                      </p>
                    )}
                  </div>

                  {item.id === 'notion_sync' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runAction('notion', onSyncNotion)}
                      className="w-full py-2 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-cyan-400 ${
                          busyAction === 'notion' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Sync Notion &amp; Export Dossier</span>
                    </button>
                  )}

                  {item.id === 'science_feeds' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runAction('science', onRefreshScience)}
                      className="w-full py-2 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Fetch Latest arXiv &amp; NASA TAP</span>
                    </button>
                  )}

                  {item.id === 'ai_fleet' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runAction('probe', onRunLiveProbe)}
                      className="w-full py-2 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Run Live Multi-Provider Probe</span>
                    </button>
                  )}

                  {item.id === 'noaa_space_weather' && onRefreshSpaceWeather && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void runAction('space_weather', onRefreshSpaceWeather)}
                      className="w-full py-2 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-sky-400 ${
                          busyAction === 'space_weather' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Sync Live NOAA Solar Wind &amp; Kp</span>
                    </button>
                  )}

                  {item.id === 'termux_webhook' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={milestonePct}
                          onChange={(e) => setMilestonePct(Number(e.target.value))}
                          className="rounded-lg bg-[#060913] border border-slate-700 px-2.5 py-2 text-xs font-mono text-slate-200"
                        >
                          <option value={25}>25%</option>
                          <option value={50}>50%</option>
                          <option value={75}>75%</option>
                          <option value={100}>100%</option>
                        </select>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void runAction('webhook', () => onTestWebhook(milestonePct))
                          }
                          className="flex-1 py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-medium text-emerald-300 flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Milestone Alert</span>
                        </button>
                      </div>
                      {onTestOutboundWebhook && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void runAction('outbound', onTestOutboundWebhook)}
                          className="w-full py-1.5 px-3 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-[11px] font-mono text-cyan-300 flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>Broadcast Discord / Slack / Termux Test</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenTermuxGuide();
                        }}
                        className="w-full py-1.5 px-3 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-cyan-300 flex items-center justify-center gap-1.5"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Open Termux Android Setup &amp; Watcher Script</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Aegis Yard companion engineering workspace */}
          <section aria-label="Aegis Yard spacecraft engineering integration" className="rounded-xl border border-cyan-500/25 bg-gradient-to-br from-cyan-950/25 via-[#0b1120] to-[#070b17] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-300">Engineering companion · linked workspace</p>
                <h3 className="mt-1 text-sm font-semibold text-slate-100">{AEGIS_YARD_INTEGRATION.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">Connect Aegis Yard's spacecraft viewport, 4D/5D planning, CAD tooling and blueprint workflows to the Aether Warp engineering pipeline. Runtime data exchange is not enabled yet.</p>
              </div>
              <a href={AEGIS_YARD_INTEGRATION.application} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20">
                <ExternalLink className="h-3.5 w-3.5" />Open Aegis Yard
              </a>
            </div>
            <div className="relative h-36 overflow-hidden rounded-lg border border-cyan-900/50 sm:h-44">
              <img src="https://raw.githubusercontent.com/Chrisjames378/Aegis-Yard/main/src/assets/images/hero_aegis_drydock_1798283940048.jpg" alt="Aegis Yard spacecraft drydock concept artwork" loading="lazy" className="h-full w-full object-cover object-center" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#06101e]/85 via-[#06101e]/35 to-transparent" />
              <div className="absolute bottom-3 left-3 max-w-[75%]">
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-200">Visual engineering workspace</p>
                <p className="mt-1 text-sm font-semibold text-white">Spacecraft · drydock · fleet systems</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AEGIS_YARD_INTEGRATION.capabilities.map((capability) => <div key={capability} className="rounded-lg border border-slate-800 bg-[#060913]/80 px-3 py-2 text-[11px] text-slate-300">{capability}</div>)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
              <a href={AEGIS_YARD_INTEGRATION.repository} target="_blank" rel="noreferrer" className="text-cyan-300 hover:text-cyan-200">Review source repository</a>
              <span>Linked · adapter and shared-schema work pending</span>
            </div>
          </section>

          {/* Portable Mission Blueprint Snapshot (.json) */}
          <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-100">
                Portable Mission Blueprint Backup &amp; Restore (.json)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Archive your locked NASA targets, warp settings, hybrid routing matrix, and verified subsystem dossiers (excludes private server secrets).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('export', onExportBlueprint)}
                className="px-3 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-300 flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .json</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1.5 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{busyAction === 'import' ? 'Importing...' : 'Import .json'}</span>
              </button>
            </div>
          </div>

          {outreachDispatches.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                Recent Executive Outreach Log ({outreachDispatches.length})
              </h3>
              <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                {[...outreachDispatches].reverse().map((rec) => (
                  <div
                    key={rec.id}
                    className="px-3 py-2 rounded-lg bg-[#0b1120] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <span className="text-cyan-300">
                      {rec.recipientTrack} · {rec.senderName} ({rec.organization})
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {rec.warpFactorSnapshot.toFixed(1)}c · {rec.createdAt.slice(0, 16)} UTC
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
