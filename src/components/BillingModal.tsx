import { useEffect, useState } from 'react';
import {
  HybridModelDescriptor,
  HybridStrategy,
  SubscriptionRecord,
  USD_TO_NZD,
} from '../shared/warpTypes';
import { Cpu, CreditCard, Lock, ShieldAlert, X } from 'lucide-react';

interface BillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  routingStrategy: HybridStrategy;
  budgetUsd: number;
  autopilot24x7: boolean;
  cycleIntervalSeconds: number;
  models: HybridModelDescriptor[];
  activeSubscriptions: Record<string, SubscriptionRecord>;
  onSaveSettings: (
    strategy: HybridStrategy,
    budgetUsd: number,
    autopilot24x7: boolean,
    cycleIntervalSeconds: number,
  ) => Promise<void>;
}

export function BillingModal({
  isOpen,
  onClose,
  routingStrategy,
  budgetUsd,
  autopilot24x7,
  cycleIntervalSeconds,
  models,
  activeSubscriptions,
  onSaveSettings,
}: BillingModalProps) {
  const [tab, setTab] = useState<'hybrid' | 'billing'>('hybrid');
  const [currency, setCurrency] = useState<'NZD' | 'USD'>('NZD');

  const [draftStrategy, setDraftStrategy] = useState<HybridStrategy>(routingStrategy);
  const [draftBudgetUsd, setDraftBudgetUsd] = useState(budgetUsd);
  const [draftAutopilot, setDraftAutopilot] = useState(autopilot24x7);
  const [draftIntervalSec, setDraftIntervalSec] = useState(cycleIntervalSeconds);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftStrategy(routingStrategy);
      setDraftBudgetUsd(budgetUsd);
      setDraftAutopilot(autopilot24x7);
      setDraftIntervalSec(cycleIntervalSeconds);
      setModalError(null);
    }
  }, [isOpen, routingStrategy, budgetUsd, autopilot24x7, cycleIntervalSeconds]);

  if (!isOpen) return null;

  const subEntries = Object.entries(activeSubscriptions);

  const handleSave = async () => {
    setSaving(true);
    setModalError(null);
    try {
      await onSaveSettings(
        draftStrategy,
        draftBudgetUsd,
        draftAutopilot,
        draftIntervalSec,
      );
      onClose();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to save router settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              AETHER-WARP Hybrid AI Router &amp; Governance Settings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              OpenAI primary routing, multi-provider failover, 24/7 autonomous scheduler, and daily spend cap
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-800 bg-[#070b17] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('hybrid')}
              className={`px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
                tab === 'hybrid'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>OpenAI &amp; Hybrid Router</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('billing')}
              className={`px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
                tab === 'billing'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Webhook Billing Ledger</span>
            </button>
          </div>

          {tab === 'billing' && (
            <div className="flex items-center gap-1 bg-[#0b1120] p-1 rounded-lg border border-slate-800">
              <span className="text-[11px] font-mono text-slate-400 px-2">
                Display:
              </span>
              <button
                type="button"
                onClick={() => setCurrency('NZD')}
                className={`px-3 py-1 rounded text-xs font-mono font-semibold ${
                  currency === 'NZD'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                NZD ($)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`px-3 py-1 rounded text-xs font-mono font-semibold ${
                  currency === 'USD'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                USD ($)
              </button>
            </div>
          )}
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {modalError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 font-mono">
              {modalError}
            </div>
          )}

          {tab === 'hybrid' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex items-start gap-3 text-xs text-slate-300">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-100">
                    Server-Managed OpenAI Primary &amp; Multi-Provider Secrets
                  </p>
                  <p className="text-slate-400 mt-0.5">
                    Primary inference runs via `OPENAI_API_KEY` (`gpt-4o-mini`, `gpt-4.1-mini`, `gpt-4o`, `o3-mini`). Optional backup providers (`OPENROUTER_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `MISTRAL_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_URL`) remain strictly server-side in Settings &rarr; Secrets.
                  </p>
                </div>
              </div>

              {/* 8-Provider 24/7 Failover Inventory */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                  const providerModels = models.filter(
                    (m) => m.provider === provider,
                  );
                  const available = providerModels.some((m) => m.available);
                  return (
                    <div
                      key={provider}
                      className="p-3 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-200">
                          {provider}
                        </span>
                        <span
                          className={`font-mono text-[11px] ${
                            available ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {available ? '● Ready' : '○ Env Unset'}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400">
                        {providerModels.length} hybrid tier
                        {providerModels.length > 1 ? 's' : ''} registered
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                  <label className="text-xs font-semibold text-slate-200 block">
                    Hybrid Routing Strategy
                  </label>
                  <select
                    value={draftStrategy}
                    onChange={(e) =>
                      setDraftStrategy(e.target.value as HybridStrategy)
                    }
                    className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                  >
                    <option value="eco">
                      Eco Hybrid (GPT-4o Mini + GPT-4.1 Mini)
                    </option>
                    <option value="balanced">
                      Balanced R&amp;D (GPT-4o Mini + GPT-4o &amp; o3-mini)
                    </option>
                    <option value="rigor">
                      Maximum Rigor (GPT-4o &amp; o3-mini Priority)
                    </option>
                    <option value="custom">
                      Custom Per-Agent Matrix (Preserves custom agent assignments)
                    </option>
                  </select>
                </div>

                <div className="lg:col-span-5 p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Daily Spend Circuit Breaker</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">
                        Hard Cap (USD $)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        max="500"
                        value={draftBudgetUsd}
                        onChange={(e) =>
                          setDraftBudgetUsd(
                            Math.max(0.5, parseFloat(e.target.value) || 0.5),
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#060913] border border-slate-700 text-xs font-mono text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">
                        Hard Cap (NZD $)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={Number((draftBudgetUsd * USD_TO_NZD).toFixed(2))}
                        onChange={(e) => {
                          const nzd = Math.max(
                            0.92,
                            parseFloat(e.target.value) || 0.92,
                          );
                          setDraftBudgetUsd(
                            Number((nzd / USD_TO_NZD).toFixed(2)),
                          );
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-[#060913] border border-slate-700 text-xs font-mono text-slate-100 tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-200">
                    24/7 Autonomous Background R&amp;D Scheduler
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Runs live 13-agent R&amp;D cycles &amp; arXiv/NASA grounding around the clock using real API calls.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <select
                    value={draftIntervalSec}
                    onChange={(e) => setDraftIntervalSec(Number(e.target.value))}
                    className="rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                  >
                    <option value={30}>Every 30s</option>
                    <option value={60}>Every 60s</option>
                    <option value={120}>Every 2m</option>
                    <option value={300}>Every 5m</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setDraftAutopilot((prev) => !prev)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                      draftAutopilot
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-[#060913] text-slate-400 border-slate-700'
                    }`}
                  >
                    {draftAutopilot ? '24/7 ON' : '24/7 PAUSED'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </div>
          )}

          {tab === 'billing' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-200 font-semibold">
                    Verified PayPal Subscription Records
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    FX Reference: 1.00 USD = {USD_TO_NZD.toFixed(2)} NZD
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Subscription status is populated exclusively by signed PayPal webhook events delivered to <code className="text-cyan-300">/api/billing/paypal-webhook</code> (verified via server secret <code className="text-cyan-300">PAYPAL_WEBHOOK_SECRET</code>).
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Active Daily Spend Cap ({currency})
                  </span>
                  <span className="font-mono font-bold text-cyan-300 tabular-nums">
                    {currency === 'NZD'
                      ? `$${(draftBudgetUsd * USD_TO_NZD).toFixed(2)} NZD / day`
                      : `$${draftBudgetUsd.toFixed(2)} USD / day`}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Real API token expenditure is metered per live request and halts autonomous dispatch immediately once the cap is reached.
                </p>
              </div>

              {subEntries.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#0b1120] border border-slate-800 text-center space-y-1.5">
                  <p className="text-xs font-mono text-slate-300">
                    No external PayPal webhook subscription events recorded yet.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Running directly on your server-side AI provider secrets with zero simulated billing records.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {subEntries.map(([subId, record]) => (
                    <div
                      key={subId}
                      className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex items-center justify-between gap-3 text-xs font-mono"
                    >
                      <div>
                        <p className="text-slate-200 font-semibold">{record.planName}</p>
                        <p className="text-slate-400 text-[11px]">
                          Sub ID: {subId} · Updated {record.updatedAt.slice(0, 19)} UTC
                        </p>
                      </div>
                      <span
                        className={
                          record.status === 'ACTIVE'
                            ? 'text-emerald-400 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {record.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
