import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Cpu,
  Download,
  Gauge,
  Rocket,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';

interface ManualAndTermuxModalProps {
  isOpen: boolean;
  onClose: () => void;
  appBaseUrl: string;
  initialTab?: 'quickstart' | 'physics' | 'agents' | 'termux';
  onToast: (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose',
  ) => void;
}

export function ManualAndTermuxModal({
  isOpen,
  onClose,
  appBaseUrl,
  initialTab = 'quickstart',
  onToast,
}: ManualAndTermuxModalProps) {
  const [tab, setTab] = useState<'quickstart' | 'physics' | 'agents' | 'termux'>(
    initialTab,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const cleanBase = appBaseUrl.replace(/\/$/, '');

  const termuxInstallCmd = `pkg update -y && pkg upgrade -y && pkg install -y nodejs curl`;

  const termuxWatcherScript = `cat << 'EOF' > ~/aether-watch.mjs
import { execFileSync } from 'node:child_process';

const BASE = '${cleanBase}';
let lastCycles = -1;
let lastMilestone = 0;

function notifyAndroid(title, content) {
  console.log(\`[\${new Date().toISOString()}] \${title}: \${content}\`);
  try {
    execFileSync('termux-notification', ['--title', title, '--content', content, '--priority', 'high']);
    execFileSync('termux-vibrate', ['-d', '250']);
  } catch {
    // Install Termux:API from F-Droid + pkg install termux-api for native alerts
  }
}

async function poll() {
  try {
    const res = await fetch(\`\${BASE}/api/mission/status\`);
    const data = await res.json();
    const s = data?.state;
    const tel = s?.telemetry ?? data?.telemetry;
    if (!s) return;
    const speedInfo = tel
      ? \`\${s.warpFactor}c (\${(tel.apparentSpeedKph / 1e9).toFixed(2)}B km/h · \${(tel.apparentSpeedMph / 1e9).toFixed(2)}B mph)\`
      : \`\${s.warpFactor}c\`;
    if (lastCycles >= 0 && s.totalCyclesCompleted > lastCycles) {
      notifyAndroid(
        \`AETHER-WARP Cycle #\${s.totalCyclesCompleted}\`,
        \`\${s.targetSystem} @ \${speedInfo} · Progress \${s.progress.toFixed(1)}% · Spend $\${s.dailySpendUsd.toFixed(2)}\`
      );
    }
    const ms = [25, 50, 75, 100].find((m) => s.progress >= m && m > lastMilestone);
    if (ms) {
      lastMilestone = ms;
      notifyAndroid(\`Milestone \${ms}% Reached\`, \`\${s.phase} · \${speedInfo}\`);
    }
    lastCycles = s.totalCyclesCompleted;
  } catch (err) {
    console.error('Poll error:', err.message);
  }
}

console.log('Watching AETHER-WARP telemetry:', BASE);
await poll();
setInterval(poll, 15000);
EOF
node ~/aether-watch.mjs`;

  const termuxWebhookScript = `cat << 'EOF' > ~/aether-hook.mjs
import http from 'node:http';
import { execFileSync } from 'node:child_process';

http.createServer((req, res) => {
  if (req.method !== 'POST') { res.writeHead(200); return res.end('AETHER-WARP Termux Hook Ready'); }
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    try {
      const payload = JSON.parse(body);
      const msg = payload.phase || payload.message || JSON.stringify(payload);
      console.log('Webhook received:', payload);
      try {
        execFileSync('termux-notification', ['--title', \`AETHER Milestone \${payload.milestone ?? ''}%\`, '--content', String(msg)]);
      } catch {}
    } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ received: true }));
  });
}).listen(8787, '127.0.0.1', () => {
  console.log('Listening on http://127.0.0.1:8787 (expose via cloudflared tunnel)');
});
EOF
node ~/aether-hook.mjs`;

  const termuxTriggerCmd = `curl -sS -X POST ${cleanBase}/api/mission/trigger-cycle`;

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
      onToast('Copied to Clipboard', label, 'emerald');
    } catch {
      onToast('Copy Command', 'Select and copy the snippet directly.', 'cyan');
    }
  };

  const handleDownloadManual = () => {
    const md = `# AETHER-WARP Operations & Engineering Manual

## 1. Quickstart Workflow
1. **Configure API Key (Settings -> Secrets):** Set \`OPENAI_API_KEY\` in your environment secrets to unlock real-time 13-agent cycles, intelligent prompt routing, Live Stack Probe, and Dossier AI Audits. Optional multi-provider keys (\`XAI_API_KEY\`, \`COHERE_API_KEY\`, \`TOGETHER_API_KEY\`, \`OPENROUTER_API_KEY\`, \`GROQ_API_KEY\`, \`ANTHROPIC_API_KEY\`, \`DEEPSEEK_API_KEY\`, \`MISTRAL_API_KEY\`, \`GEMINI_API_KEY\`, \`OLLAMA_URL\`) enable 24/7 failover alongside key-free diagnostic channels.
2. **Select Target Star or Query NASA TAP:** Use the Target Star selector or click **Query NASA TAP** to search live confirmed exoplanets at Caltech IPAC and lock custom targets directly into the solver.
3. **Tune Warp Velocity & Optimize for 100% Sim Integrity:** Adjust \`1.0c – 50.0c\` warp velocity or click **Auto-Optimize for 100% Sim Integrity** to balance cruise speed and BNNT/HfC forward shielding thickness, then inspect **Spacecraft Power & Mass Lab**.
4. **Run Autonomous 13-Agent Cycles & Manage Upcoming Timeline:** Click **Run Cycle** or keep **24/7 Autopilot** armed. Use the **Upcoming Autonomous Cycle Timeline** inside **Hybrid Models** to pause/resume specific future cycle slots without disabling 24/7 automation.
5. **Audit, Export & Advertise:** Export logs as CSV, export/import full JSON blueprints, print executive PDF outcome reports, or open **NASA & SpaceX Link** (\`/?view=showcase\`) for public briefings.

## 2. Physics & Spacecraft Engineering Equations
- **IAU Distance & Speed Conversions:** \`1 ly = 9.4607e12 km = 5.8786e12 miles\` · \`1c = 1.0793e9 km/h = 6.7062e8 mph\`.
- **Apparent Superluminal Transit:** \`T_years = distance_ly / warp_factor\`.
- **Exotic / Soliton Fuel Mass Equivalent:** Quadratic scaling with bubble wall velocity (\`v^2\`) and distance factor.
- **Internal Bubble Hawking Temp:** Unruh/horizon thermal load scaling nonlinearly above \`20c\`, driving waste-heat rejection limits.
- **Deceleration Gamma-Burst Safety Offset:** Target-system arrival standoff distance (\`+AU / km / miles\`) to prevent bow-shock blueshifted gamma/particle irradiation on planetary targets.
- **Stefan-Boltzmann Two-Sided Radiator Sizing:** \`A = Q_waste / (2 * epsilon * sigma * T^4)\` evaluated at \`T = 1150 K\`, emissivity \`epsilon = 0.90\`.
- **Orbital Heavy-Lift Assembly Budget:** Computes dry + fuel launch tonnage divided into \`150 t\` orbital heavy-lift flights.
- **Sim Integrity vs Real-World TRL Feasibility:** Separates simulation numerical margin (\`0-100%\`) from honest real-world TRL feasibility (\`0.4% - 14.5%\`).

## 3. Do We Need Termux? (Android CLI & Notification Setup)
**Short answer: No — AETHER-WARP runs 100% autonomously on the cloud server 24/7 without Termux.**
Install the scripts below in Termux on Android **only if** you want native phone push notifications, CLI telemetry monitoring, or remote cycle dispatch.

### Option A: Zero-Tunnel Termux Pull Watcher (Recommended)
Run these commands inside Termux (also install **Termux:API** from F-Droid if you want \`termux-notification\` & vibration):
\`\`\`bash
${termuxInstallCmd}
\`\`\`
Then create & run \`~/aether-watch.mjs\`:
\`\`\`bash
${termuxWatcherScript}
\`\`\`

### Option B: Inbound Termux Webhook Receiver + Cloudflare Tunnel
1. Start the local listener in Termux:
\`\`\`bash
${termuxWebhookScript}
\`\`\`
2. In a second Termux session, expose it over HTTPS (\`pkg install cloudflared\`):
\`\`\`bash
cloudflared tunnel --url http://localhost:8787
\`\`\`
3. Copy the generated \`https://*.trycloudflare.com\` URL into **Settings -> Secrets -> TERMUX_WEBHOOK_URL**.

### Remote CLI Trigger from Termux
\`\`\`bash
${termuxTriggerCmd}
\`\`\`
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'AETHER-WARP_Operations_Manual.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Manual Downloaded', 'Saved AETHER-WARP_Operations_Manual.md', 'emerald');
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-display font-bold text-slate-100">
                AETHER-WARP Engineering Manual &amp; Termux Guide
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Complete system documentation, physics formulas, 13-agent architecture, and optional Android Termux companion setup
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadManual}
              className="px-3.5 py-2 rounded-lg bg-[#060913] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-300 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Manual (.md)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close manual"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="px-6 py-3 border-b border-slate-800 bg-[#070b17] flex flex-wrap items-center gap-2">
          {[
            { id: 'quickstart', label: 'Quickstart & Workflow', icon: Rocket },
            { id: 'physics', label: 'Physics & Power Equations', icon: Gauge },
            { id: 'agents', label: '13-Agent Hybrid AI & Secrets', icon: Cpu },
            { id: 'termux', label: 'Termux Android Setup', icon: Smartphone },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setTab(item.id as 'quickstart' | 'physics' | 'agents' | 'termux')
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5 text-xs leading-relaxed text-slate-300">
          {tab === 'quickstart' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  {
                    step: '01 · Connect OpenAI Key',
                    desc: 'Open AI Studio Settings -> Secrets and add OPENAI_API_KEY. Optional backup keys (xAI, Cohere, Together AI, OpenRouter, Groq, Anthropic, DeepSeek, Mistral, Gemini, Ollama) keep 24/7 cycles running via automatic failover.',
                  },
                  {
                    step: '02 · Lock Real Exoplanet Targets',
                    desc: 'Pick a catalog star or click Query NASA TAP to search live confirmed exoplanets at Caltech IPAC and lock any custom target directly into the metric solver.',
                  },
                  {
                    step: '03 · Size & Optimize Envelope',
                    desc: 'Use Auto-Optimize for 100% Sim Integrity or open Spacecraft Power & Mass Lab to adjust crew count (0-24), ISRU payload tonnage, and BNNT/HfC shielding thickness.',
                  },
                  {
                    step: '04 · Run 13-Agent Cycles & Pause Slots',
                    desc: 'Click Run Cycle or leave 24/7 ON armed. All 13 specialist agents execute sequentially with Fleet Safety approval, and you can pause specific upcoming cycle slots inside Hybrid Models.',
                  },
                  {
                    step: '05 · Audit, Export & Backup',
                    desc: 'Search/filter Agent Feed logs, export CSV audits, manually edit or run OpenAI specialist audits inside Dossier cards, and export/import full JSON blueprints.',
                  },
                  {
                    step: '06 · Print PDF & Public Pitch',
                    desc: 'Generate a printable PDF Outcome Report or open NASA & SpaceX Link (?view=showcase) to share a live public briefing and send executive outreach.',
                  },
                ].map((card) => (
                  <div
                    key={card.step}
                    className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5"
                  >
                    <h3 className="font-mono font-semibold text-cyan-300">
                      {card.step}
                    </h3>
                    <p className="text-slate-300">{card.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'physics' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-3">
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  Deterministic Relativistic &amp; Thermal Engineering Solver
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-1">
                    <div className="text-cyan-300 font-semibold">
                      Transit Duration &amp; ETA
                    </div>
                    <div className="text-slate-200">t_yr = d_ly / v_apparent</div>
                    <p className="font-sans text-slate-400">
                      Linear coordinate transit time computed in real time for speeds from 1.0c to 50.0c across catalog or NASA TAP targets.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-1">
                    <div className="text-amber-300 font-semibold">
                      Stefan-Boltzmann Radiator Sizing
                    </div>
                    <div className="text-slate-200">A_m2 = Q_waste / (2 · ε · σ · T^4)</div>
                    <p className="font-sans text-slate-400">
                      Two-sided carbon-carbon heat rejection panels sized at T = 1150 K and emissivity ε = 0.90 to dissipate p-B11 fusion waste heat.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-1">
                    <div className="text-sky-300 font-semibold">
                      Hawking Bubble Horizon Temp
                    </div>
                    <div className="text-slate-200">T_H = 2.725 + 0.085 · v^1.65 (K)</div>
                    <p className="font-sans text-slate-400">
                      Estimates internal quantum Unruh/Hawking thermal loading across the bubble boundary as wall velocity scales.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-1">
                    <div className="text-emerald-300 font-semibold">
                      1550 nm Optical Link &amp; Heavy-Lift Flights
                    </div>
                    <div className="text-slate-200">
                      Flights = ceil(M_total / 150,000 kg)
                    </div>
                    <p className="font-sans text-slate-400">
                      Accounts for dual 28T REBCO toroids, BNNT/HfC forward shield mass, crew centrifuge ECLSS, ISRU payload, and inverse-square 1550 nm PPM bandwidth.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-1 md:col-span-2">
                    <div className="text-cyan-300 font-semibold">
                      IAU Metric &amp; Imperial Conversions (km, miles, km/h, mph)
                    </div>
                    <div className="text-slate-200">
                      1 ly = 9.4607×10¹² km = 5.8786×10¹² mi · 1c = 1.0793×10⁹ km/h = 6.7062×10⁸ mph
                    </div>
                    <p className="font-sans text-slate-400">
                      Custom star waypoints accept light-years, kilometers, or miles and compute exact deceleration gamma-burst standoff and 5-phase flight profiles in both metric and US customary units.
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                <h4 className="font-mono font-semibold text-amber-300">
                  Honest Feasibility Separation (Sim Integrity vs. Real TRL %)
                </h4>
                <p>
                  <strong className="text-slate-100">Model Sim Integrity (0–100%)</strong> tracks numerical energy margin, thermal shield tolerance, and York-time stability within the Lentz soliton simulation.{' '}
                  <strong className="text-slate-100">Real-World TRL Feasibility (4.2%–18.4%)</strong> honestly reflects current engineering Technology Readiness Level gaps (aneutronic p-B11 net gain, 28T REBCO coil quench protection, and laboratory positive-energy metric proof).
                </p>
              </div>
            </div>
          )}

          {tab === 'agents' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2.5">
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  13-Agent Hybrid AI Fleet (26 Models &amp; Circuit Resilience)
                </h3>
                <p>
                  Every autonomous cycle executes all 13 specialist roles sequentially with per-agent working memory, tool context, circuit-breaker failover, and Fleet Safety JSON gating:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                  {[
                    ['Mission Planner', 'gpt-4.1-mini', 'Opens each cycle & decomposes R&D task sequence'],
                    ['Director', 'gpt-4o-mini', 'Orchestrates campaign phases & milestone coherence'],
                    ['Propulsion Physicist', 'gpt-4o', 'Audits Lentz soliton geometry & 28T REBCO coil margins'],
                    ['Red-Team Critic', 'o3-mini', 'Stress-tests deceleration gamma bursts & failure modes'],
                    ['Naval CAD', 'gpt-4.1-mini', 'Refines 142m titanium-carbon spine & shield mass budget'],
                    ['Exo-Suit BioMed', 'gpt-4o-mini', 'Verifies 29.6 kPa MCP elastomer & BNNT radiation liner'],
                    ['Astrophysics Nav', 'gpt-4o', 'Grounds navigation & 1550 nm comms on NASA TAP targets'],
                    ['Colony Robotics', 'gpt-4o-mini', 'Validates Von Neumann seed-ship ISRU fabrication specs'],
                    ['Quantum Metrologist', 'gpt-4.1-mini', 'Calibrates optical atomic clocks & metric interferometry'],
                    ['Materials Scientist', 'gpt-4.1-mini', 'Tunes HfC / BNNT / REBCO thermal protection margins'],
                    ['Flight Ops Surgeon', 'gpt-4o-mini', 'Prescribes GCR radiation & centrifuge countermeasures'],
                    ['Interstellar Diplomat', 'gpt-4o-mini', 'Designs passive beacon & COSPAR planetary protection'],
                    ['Fleet Safety Officer', 'o3-mini', 'Final evaluator returning approved/risk JSON verdict'],
                  ].map(([role, model, purpose]) => (
                    <div
                      key={role}
                      className="p-2.5 rounded-lg bg-[#060913] border border-slate-800"
                    >
                      <div className="flex items-center justify-between text-cyan-300 font-semibold">
                        <span>{role}</span>
                        <span className="text-amber-300">{model}</span>
                      </div>
                      <div className="font-sans text-slate-400 mt-1">{purpose}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-1.5">
                <h4 className="font-mono font-semibold text-emerald-300">
                  Server-Side Secrets Checklist (Settings &rarr; Secrets)
                </h4>
                <p className="font-mono text-[11px] text-slate-400">
                  Required for Cloud AI: <span className="text-slate-100">OPENAI_API_KEY</span>
                  <br />
                  Optional Failover Models: <span className="text-slate-100">XAI_API_KEY, COHERE_API_KEY, TOGETHER_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, ANTHROPIC_API_KEY, DEEPSEEK_API_KEY, MISTRAL_API_KEY, GEMINI_API_KEY, OLLAMA_URL</span>
                  <br />
                  Optional External Webhooks / Sync: <span className="text-slate-100">TERMUX_WEBHOOK_URL, NOTION_TOKEN, NOTION_DATABASE_ID, PAYPAL_WEBHOOK_SECRET</span>
                </p>
              </div>
            </div>
          )}

          {tab === 'termux' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-950/25 border border-emerald-500/40 space-y-1.5">
                <h3 className="text-sm font-display font-semibold text-emerald-300 flex items-center gap-2">
                  <Terminal className="w-4 h-4" />
                  <span>Do We Need to Add Anything Into Termux?</span>
                </h3>
                <p className="text-slate-200">
                  <strong>No — Termux is completely optional.</strong> AETHER-WARP already executes 24/7 autonomous cycles, NASA/arXiv queries, and OpenAI multi-agent routing directly on the server. Add the scripts below to Termux on Android <strong>only if</strong> you want live phone milestone alerts (<code className="text-cyan-300">termux-notification</code> / vibration) or command-line monitoring from your phone.
                </p>
              </div>

              {/* Step 1: Packages */}
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-cyan-300">
                    Step 1 · Termux Packages (Android)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText('install', termuxInstallCmd, 'Termux pkg install command')
                    }
                    className="px-2.5 py-1 rounded bg-[#060913] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200 flex items-center gap-1"
                  >
                    {copiedId === 'install' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-cyan-400" />
                    )}
                    <span>{copiedId === 'install' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto">
                  {termuxInstallCmd}
                </pre>
                <p className="text-[11px] text-slate-400">
                  For Android push notifications, also install the <strong>Termux:API</strong> companion app (from F-Droid) and run <code className="text-cyan-300">pkg install termux-api</code>.
                </p>
              </div>

              {/* Option A: Pull Watcher (No Port Forwarding Needed) */}
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-emerald-300">
                      Option A (Recommended) · Zero-Tunnel Pull Watcher (~/aether-watch.mjs)
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Polls your live cloud app directly from Termux—works over mobile 4G/5G without port forwarding or tunnels.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText('watcher', termuxWatcherScript, 'Termux pull watcher script')
                    }
                    className="px-2.5 py-1 rounded bg-[#060913] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200 flex items-center gap-1 shrink-0"
                  >
                    {copiedId === 'watcher' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-cyan-400" />
                    )}
                    <span>{copiedId === 'watcher' ? 'Copied' : 'Copy Script'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-[210px]">
                  {termuxWatcherScript}
                </pre>
              </div>

              {/* Remote CLI trigger */}
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-amber-300">
                    Trigger a Cycle Directly From Termux CLI
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText('trigger', termuxTriggerCmd, 'Remote trigger command')
                    }
                    className="px-2.5 py-1 rounded bg-[#060913] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200 flex items-center gap-1"
                  >
                    {copiedId === 'trigger' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-cyan-400" />
                    )}
                    <span>{copiedId === 'trigger' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto">
                  {termuxTriggerCmd}
                </pre>
              </div>

              {/* Option B: Inbound Webhook Receiver */}
              <div className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-200">
                      Option B (Optional) · Inbound Webhook Listener + Cloudflare Tunnel
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Run this if you want AETHER-WARP&apos;s server to push directly into Termux via <code className="text-cyan-300">TERMUX_WEBHOOK_URL</code>. Start a tunnel with <code className="text-cyan-300">cloudflared tunnel --url http://localhost:8787</code> and paste the HTTPS URL into Settings &rarr; Secrets.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText('webhook', termuxWebhookScript, 'Termux webhook listener script')
                    }
                    className="px-2.5 py-1 rounded bg-[#060913] hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200 flex items-center gap-1 shrink-0"
                  >
                    {copiedId === 'webhook' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-cyan-400" />
                    )}
                    <span>{copiedId === 'webhook' ? 'Copied' : 'Copy Script'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#060913] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-[190px]">
                  {termuxWebhookScript}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
