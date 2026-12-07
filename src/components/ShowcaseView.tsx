import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Mail,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  MissionDossier,
  OutreachDispatchRecord,
  ScienceGroundingRecord,
  StarSystem,
  SystemReadinessReport,
  WarpTelemetry,
} from '../shared/warpTypes';
import {
  formatAstronomicalDistance,
  formatTransitDuration,
  formatWarpVelocityUnit,
} from '../utils/warpPhysics';

interface ShowcaseViewProps {
  shareableUrl: string;
  sharedAppPublicUrl?: string;
  currentStar: StarSystem;
  warpSpeed: number;
  missionProgress: number;
  totalCyclesCompleted: number;
  telemetry: WarpTelemetry;
  dossier: MissionDossier;
  scienceGrounding: ScienceGroundingRecord | null;
  readinessReport: SystemReadinessReport | null;
  outreachDispatches: OutreachDispatchRecord[];
  onEnterConsole: () => void;
  onOpenPrintReport: () => void;
  onDispatchRecorded: (record: OutreachDispatchRecord) => void;
  onToast: (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose',
  ) => void;
}

const HERO_IMAGE = '/src/assets/images/aether_warp_starship_hero_1796515691234.jpg';
const TOROID_IMAGE = '/src/assets/images/soliton_toroid_core_1796515690881.jpg';

export function ShowcaseView({
  shareableUrl,
  sharedAppPublicUrl,
  currentStar,
  warpSpeed,
  missionProgress,
  totalCyclesCompleted,
  telemetry,
  dossier,
  scienceGrounding,
  readinessReport,
  outreachDispatches,
  onEnterConsole,
  onOpenPrintReport,
  onDispatchRecorded,
  onToast,
}: ShowcaseViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recipientTrack, setRecipientTrack] = useState<
    'NASA STMD / NIAC' | 'SpaceX / xAI / Elon Musk' | 'Academic / Media'
  >('SpaceX / xAI / Elon Musk');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [briefSummary, setBriefSummary] = useState(
    `Presenting AETHER-WARP: an open interactive Alcubierre-Lentz positive-energy soliton simulator paired with live NASA Exoplanet Archive TAP telemetry, 3D orbital assembly architecture (142m hull), and 24/7 multi-provider hybrid AI verification targeting ${currentStar.shortName}.`,
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastRecord, setLastRecord] = useState<OutreachDispatchRecord | null>(null);

  const transitLabel = formatTransitDuration(currentStar.distanceLy, warpSpeed);
  const preferredShareUrl = sharedAppPublicUrl || shareableUrl;

  const nasaPitchText = `Subject: AETHER-WARP Technical Briefing for NASA STMD / NIAC — Positive-Energy Soliton Telemetry & Exoplanet Simulation

Hello NASA Space Technology Mission Directorate / NIAC Review Team,

Sharing AETHER-WARP, an interactive Alcubierre-Lentz positive-energy warp metric simulator and 24/7 autonomous multi-model engineering workbench grounded against live arXiv literature and the NASA Exoplanet Archive TAP API.

Live Snapshot Parameters:
- Target Exoplanet: ${currentStar.name} (${formatAstronomicalDistance(telemetry.distanceKm, 'km')} · ${formatAstronomicalDistance(telemetry.distanceMiles, 'mi')} · ${currentStar.spectralClass}, ${currentStar.habitabilityIndex})
- Cruise Velocity Model: ${warpSpeed.toFixed(1)}c (${formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph')} · ${formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph')}) | Projected Transit: ${transitLabel}
- Bubble Hawking Temp: ${telemetry.hawkingBubbleTempK.toFixed(1)} K | Deceleration Gamma Offset: +${telemetry.gammaBurstOffsetAu.toFixed(1)} AU (${formatAstronomicalDistance(telemetry.gammaBurstOffsetMiles, 'mi')})
- Model Sim Integrity: ${telemetry.viability.simConfidencePct}% | Honest Current TRL Feasibility: ${telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
- Latest Grounded Paper: ${scienceGrounding ? `${scienceGrounding.arxivTitle} (${scienceGrounding.arxivUrl})` : 'Live arXiv & NASA TAP sync pending'}

Interactive Brief & Live Telemetry URL:
${preferredShareUrl}`;

  const spacexPitchText = `Subject: AETHER-WARP Brief for Elon Musk & SpaceX / xAI — Orbital Soliton R&D & Interstellar Seed-Ship Architecture

Hi Elon & SpaceX / xAI Engineering Team,

Built AETHER-WARP: a real-time 3D Alcubierre-Lentz starship digital twin and 24/7 multi-provider AI R&D console engineered around first-principles mass, fusion power density, and orbital assembly constraints:

- 142m modular titanium spine + dual counter-rotating 28T REBCO toroidal coils + 4.8 GW p-B11 fusion drive
- 42,800 kg autonomous ISRU Von Neumann seed-ship payload (e-beam + regolith sintering robotics)
- 29.6 kPa mechanical counter-pressure exo-suit with BNNT hydrogenated radiation liner
- Current Sim Profile (${warpSpeed.toFixed(1)}c = ${formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph')} / ${formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph')} to ${currentStar.shortName} @ ${formatAstronomicalDistance(telemetry.distanceMiles, 'mi')}): ${transitLabel} transit, ${Math.round(telemetry.exoticFuelMassKg).toLocaleString()} kg mass eq.
- 24/7 13-agent autonomous R&D swarm & 26-model hybrid router across 11 cloud LLM providers + diagnostic channels with real-time NASA Exoplanet TAP & arXiv grounding

Explore the live 3D simulation & exportable PDF dossier here:
${preferredShareUrl}`;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2400);
      onToast(`${label} Copied`, 'Ready to paste and send.', 'emerald');
    } catch {
      onToast(label, text.slice(0, 120), 'cyan');
    }
  };

  const handleSubmitDispatch = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const origin = sharedAppPublicUrl
        ? new URL(sharedAppPublicUrl).origin
        : window.location.origin;
      const res = await fetch('/api/outreach/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientTrack,
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
          organization: organization.trim(),
          briefSummary: briefSummary.trim(),
          origin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to record packet (${res.status})`);
      }
      if (data.record) {
        const rec = data.record as OutreachDispatchRecord;
        setLastRecord(rec);
        onDispatchRecorded(rec);
      }
      onToast(
        'Executive Packet Logged',
        `Referral showcase link generated for ${recipientTrack}.`,
        'emerald',
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit outreach packet.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="no-print min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      {/* Strictly Clean 3-Zone Top Bar */}
      <header className="border-b border-slate-800 bg-[#070b17] px-6 py-4">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-display font-bold tracking-wide text-slate-100 whitespace-nowrap shrink-0"
          >
            AETHER-WARP
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a
              href="#architecture"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#physics-proof"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Physics Proof
            </a>
            <a
              href="#outreach-briefs"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              NASA &amp; SpaceX Brief
            </a>
            <a
              href="#send-packet"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Send Packet
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onEnterConsole}
              className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Open Live R&amp;D Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Showcase */}
        <section className="max-w-[1200px] mx-auto px-6 py-12 lg:py-16 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-mono text-cyan-400">
                  Interstellar Propulsion R&amp;D · Positive-Energy Soliton Telemetry
                </p>
                <h1
                  className="font-display font-bold tracking-tight text-slate-100 leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                    textWrap: 'balance',
                  }}
                >
                  Positive-Energy Warp Architecture Verified in Real Time
                </h1>
                <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                  AETHER-WARP pairs an interactive 142-meter Alcubierre-Lentz 3D digital twin with relativistic energy-gradient solvers, live NASA Exoplanet Archive telemetry, and 24/7 multi-provider AI research cycles.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        'hero-link',
                        preferredShareUrl,
                        'Public Showcase Link',
                      )
                    }
                    className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm flex items-center gap-2 whitespace-nowrap transition-colors"
                  >
                    {copiedId === 'hero-link' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>
                      {copiedId === 'hero-link'
                        ? 'Copied Shareable Link'
                        : 'Copy Shareable Pitch Link'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenPrintReport}
                    className="px-4 py-2.5 rounded-lg bg-[#0b1120] hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm flex items-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <Printer className="w-4 h-4 text-cyan-400" />
                    <span>Print / Save PDF Brief</span>
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-[#0b1120] border border-slate-800 space-y-1">
                  <div className="text-[11px] font-mono text-slate-400">
                    Shareable Outreach URL (Ready for NASA NIAC, SpaceX, or X):
                  </div>
                  <div className="text-xs font-mono text-cyan-300 truncate select-all">
                    {preferredShareUrl}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-800 bg-[#0b1120]">
                <img
                  src={HERO_IMAGE}
                  alt="142-meter AETHER-WARP interstellar starship concept render with twin superconducting toroidal warp rings"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/90 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-slate-200 font-semibold">
                    142m Modular Orbital Hull · Twin 28T REBCO Toroids
                  </span>
                  <span className="text-cyan-300 tabular-nums">
                    Active Profile: {warpSpeed.toFixed(1)}c &rarr; {currentStar.shortName}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Live Proof KPI Strip */}
          <div
            id="physics-proof"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2"
          >
            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-mono text-slate-400">
                Projected Target Transit
              </div>
              <div className="text-2xl font-mono font-bold text-cyan-300 mt-1 tabular-nums">
                {transitLabel}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                {currentStar.shortName} ({formatAstronomicalDistance(telemetry.distanceKm, 'km')} · {formatAstronomicalDistance(telemetry.distanceMiles, 'mi')}) · {warpSpeed.toFixed(1)}c ({formatWarpVelocityUnit(telemetry.apparentSpeedKph, 'kph')} / {formatWarpVelocityUnit(telemetry.apparentSpeedMph, 'mph')})
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-mono text-slate-400">
                Sim Integrity vs. Real TRL
              </div>
              <div className="text-2xl font-mono font-bold text-amber-300 mt-1 tabular-nums">
                {telemetry.viability.simConfidencePct}% /{' '}
                {telemetry.viability.realWorldFeasibilityPct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Honest physics TRL + soliton stability score
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-mono text-slate-400">
                Autonomous Cycles Completed
              </div>
              <div className="text-2xl font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                #{totalCyclesCompleted}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Mission dossier progress: {missionProgress.toFixed(1)}%
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800">
              <div className="text-xs font-mono text-slate-400">
                Live Scientific Grounding
              </div>
              <div className="text-2xl font-mono font-bold text-slate-100 mt-1 tabular-nums">
                {readinessReport ? `${readinessReport.operationalPct}%` : 'Live'}
              </div>
              <div className="text-xs text-slate-400 mt-1 truncate">
                {scienceGrounding
                  ? `arXiv + NASA TAP (${scienceGrounding.exoplanetName})`
                  : 'arXiv + NASA TAP (Syncing live...)'}
              </div>
            </div>
          </div>
        </section>

        {/* 01. Architecture & Toroid Core Hardware */}
        <section
          id="architecture"
          className="border-t border-slate-800 bg-[#070b17] py-14"
        >
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-800 bg-[#0b1120]">
                <img
                  src={TOROID_IMAGE}
                  alt="Isometric cross-section of superconducting REBCO plasma toroid magnet ring and p-B11 fusion spine"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs font-mono text-amber-300">
                  01. First-Principles Spacecraft &amp; Metric Systems
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-100">
                  Engineered for Orbital Heavy-Lift Assembly and Real Physics Constraints
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Unlike speculative warp concepts relying on unphysical negative energy density, AETHER-WARP evaluates hyperbolic shift-vector plasma configurations and pairs them with verifiable thermal shielding, centrifugal artificial gravity, and autonomous seed-ship logistics.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                  <div className="font-mono font-semibold text-cyan-300">
                    Propulsion · PROP-ALS-09
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {dossier.propulsion}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                  <div className="font-mono font-semibold text-emerald-300">
                    Bio-Med Suit · BIO-MCP-04
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {dossier.spacesuit}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                  <div className="font-mono font-semibold text-amber-300">
                    ISRU Seed Ship · COL-VNS-12
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {dossier.colony_payload}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                  <div className="font-mono font-semibold text-sky-300">
                    Deep-Space Comms · COM-QOP-07
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {dossier.communications}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 02. Dedicated NASA & SpaceX / Elon Musk Outreach Briefs */}
        <section
          id="outreach-briefs"
          className="border-t border-slate-800 max-w-[1200px] mx-auto px-6 py-14 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono text-cyan-400">
              02. Executive Pitch &amp; Distribution Channels
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-100">
              Ready-to-Send Briefs for NASA STMD / NIAC and SpaceX / Elon Musk
            </h2>
            <p className="text-sm text-slate-400">
              Every brief dynamically embeds live velocity, transit duration, honest physics TRL feasibility, NASA Exoplanet Archive metrics, and your shareable AETHER-WARP URL.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* NASA Track */}
            <div className="p-6 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-display font-bold text-slate-100">
                    NASA STMD / NIAC &amp; JPL Brief
                  </h3>
                  <span className="text-xs font-mono text-cyan-300">
                    Science &amp; TRL Focus
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Emphasizes empirical weak-energy-condition soliton formulation, automated arXiv citations, live NASA Exoplanet Archive TAP queries, and candid physics risk margins.
                </p>
                <pre className="p-3.5 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-[210px] overflow-y-auto">
                  {nasaPitchText}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void copyText('nasa-brief', nasaPitchText, 'NASA NIAC Brief')
                  }
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
                >
                  {copiedId === 'nasa-brief' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedId === 'nasa-brief' ? 'Copied Brief' : 'Copy NASA Brief'}
                  </span>
                </button>

                <a
                  href={`mailto:hq-niac@mail.nasa.gov?subject=${encodeURIComponent(
                    'AETHER-WARP Positive-Energy Soliton Telemetry Brief',
                  )}&body=${encodeURIComponent(nasaPitchText)}`}
                  className="px-4 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Open Email Draft</span>
                </a>
              </div>
            </div>

            {/* SpaceX / Elon Musk Track */}
            <div className="p-6 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-display font-bold text-slate-100">
                    SpaceX / xAI / Elon Musk Brief
                  </h3>
                  <span className="text-xs font-mono text-amber-300">
                    First-Principles &amp; Scale
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Highlights Starship orbital assembly modularity, 42.8-ton autonomous ISRU colony seed-ship mass margins, 28T REBCO coils, and 24/7 multi-model AI compute routing.
                </p>
                <pre className="p-3.5 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-[210px] overflow-y-auto">
                  {spacexPitchText}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'spacex-brief',
                      spacexPitchText,
                      'SpaceX & Elon Musk Brief',
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
                >
                  {copiedId === 'spacex-brief' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedId === 'spacex-brief'
                      ? 'Copied Brief'
                      : 'Copy SpaceX / Elon Brief'}
                  </span>
                </button>

                <a
                  href={`mailto:media@spacex.com?subject=${encodeURIComponent(
                    'AETHER-WARP Orbital Interstellar Soliton R&D Brief',
                  )}&body=${encodeURIComponent(spacexPitchText)}`}
                  className="px-4 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-amber-400" />
                  <span>Open Email Draft</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 03. Outreach Packet Logger & Custom Snapshot Link */}
        <section
          id="send-packet"
          className="border-t border-slate-800 bg-[#070b17] py-14"
        >
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono text-emerald-400">
                03. Generate Verified Snapshot Packet
              </p>
              <h2 className="text-2xl font-display font-bold text-slate-100">
                Log Executive Outreach &amp; Lock Telemetry Reference
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Generate a timestamped outreach packet tied to the live warp configuration, persist it on the mission server, and trigger your configured Termux / webhook notification pipeline.
              </p>

              {outreachDispatches.length > 0 && (
                <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                  <div className="text-xs font-mono font-semibold text-slate-300">
                    Recent Tracked Dispatches ({outreachDispatches.length})
                  </div>
                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto text-[11px] font-mono">
                    {[...outreachDispatches]
                      .slice(-5)
                      .reverse()
                      .map((item) => (
                        <div
                          key={item.id}
                          className="pb-1.5 border-b border-slate-800/80 last:border-b-0 flex items-center justify-between gap-2"
                        >
                          <span className="text-cyan-300 truncate">
                            {item.recipientTrack} · {item.senderName}
                          </span>
                          <span className="text-slate-500 shrink-0 tabular-nums">
                            {item.warpFactorSnapshot.toFixed(1)}c
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSubmitDispatch}
              className="lg:col-span-7 p-6 rounded-xl bg-[#0b1120] border border-slate-800 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Recipient Track
                  </label>
                  <select
                    value={recipientTrack}
                    onChange={(e) =>
                      setRecipientTrack(
                        e.target.value as OutreachDispatchRecord['recipientTrack'],
                      )
                    }
                    className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                  >
                    <option value="SpaceX / xAI / Elon Musk">
                      SpaceX / xAI / Elon Musk
                    </option>
                    <option value="NASA STMD / NIAC">NASA STMD / NIAC</option>
                    <option value="Academic / Media">Academic / Media</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Organization / Affiliation
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g. Independent Propulsion Lab"
                    className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Chris James"
                    className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="name@organization.org"
                    className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Executive Pitch Summary
                </label>
                <textarea
                  rows={3}
                  required
                  value={briefSummary}
                  onChange={(e) => setBriefSummary(e.target.value)}
                  className="w-full rounded-lg bg-[#060913] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 resize-none"
                />
              </div>

              {submitError && (
                <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs font-mono text-rose-200">
                  {submitError}
                </div>
              )}

              {lastRecord && (
                <div className="p-3.5 rounded-lg bg-emerald-950/30 border border-emerald-500/40 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      Outreach Packet Recorded ({lastRecord.recipientTrack})
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 break-all">
                    Shareable Reference URL: {lastRecord.shareUrl}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? 'Logging Packet...'
                      : 'Generate & Log Outreach Packet'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 bg-[#060913] py-6 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span>
            AETHER-WARP Interstellar R&amp;D Control · Autonomous Soliton Telemetry
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenPrintReport}
              className="hover:text-cyan-300 transition-colors"
            >
              Printable PDF Outcome
            </button>
            <button
              type="button"
              onClick={onEnterConsole}
              className="hover:text-cyan-300 transition-colors"
            >
              Interactive 3D Console
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
