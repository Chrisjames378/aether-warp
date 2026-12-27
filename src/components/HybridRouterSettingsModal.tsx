import { useEffect, useState } from 'react';
import {
  HybridModelDescriptor,
  HybridStrategy,
  USD_TO_NZD,
} from '../shared/warpTypes';
import { Cpu, Lock, ShieldAlert, X } from 'lucide-react';

interface BillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  routingStrategy: HybridStrategy;
  budgetUsd: number;
  autopilot24x7: boolean;
  cycleIntervalSeconds: number;
  models: HybridModelDescriptor[];
  onSaveSettings: (
    strategy: HybridStrategy,
    budgetUsd: number,
    autopilot24x7: boolean,
    cycleIntervalSeconds: number,
  ) => Promise<void>;
}

export function HybridRouterSettingsModal({
  isOpen,
  onClose,
  routingStrategy,
  budgetUsd,
  autopilot24x7,
  cycleIntervalSeconds,
  models,
  onSaveSettings,
}: BillingModalProps) {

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




        </div>
      </div>
    </div>
  );
}
