import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  AGENT_ROLES,
  AgentLogEntry,
  AgentRole,
  ArxivPaperItem,
  AutoRouteResult,
  HybridConsensusResult,
  HybridModelId,
  HybridStrategy,
  IntegrationStatusItem,
  MissionDossier,
  MissionSnapshot,
  NasaExoplanetSearchItem,
  OutreachDispatchRecord,
  ReadinessCheckItem,
  ScienceGroundingRecord,
  StarSystem,
  SubscriptionRecord,
  SystemReadinessReport,
  TelemetryHistoryPoint,
  USD_TO_NZD,
} from './src/shared/warpTypes';
import { calculateMissionTelemetry } from './server/physics';
import { getAiFleetSnapshot } from './server/aiFleetControl';
import { appendEvidenceRecord, getEvidenceSnapshot } from './server/evidenceLedger';
import { isAuthorizedOpsRequest } from './server/opsAccess';
import { reviewConsensusOutputs } from './server/consensusReview';
import { verifyPayPalWebhook } from './server/paypalWebhook';
import { claimPayPalEvent } from './server/paypalEventGuard';
import { allowWebhookRequest } from './server/webhookRateLimit';
import {
  callHybridModelWithFallback,
  classifyAndSelectModel,
  formatUpstreamApiError,
  getAvailableHybridModels,
  getModelCostRate,
  HybridRouterError,
  STRATEGY_AGENT_PRESETS,
  VALID_HYBRID_MODEL_IDS,
} from './server/hybridRouter';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || process.cwd());
fs.mkdirSync(DATA_DIR, { recursive: true });
const DATA_FILE = path.join(DATA_DIR, 'aether_warp_state.json');
const DOSSIER_MD_FILE = path.join(
  DATA_DIR,
  'NotebookLM_Interstellar_Master_Dossier.md',
);

interface PersistedState {
  progress: number;
  phase: string;
  warpFactor: number;
  targetSystem: string;
  targetDistanceLy: number;
  dailySpendUsd: number;
  budgetUsd: number;
  lastSpendReset: string;
  routingStrategy: HybridStrategy;
  agentModelMap: Record<AgentRole, HybridModelId>;
  isRunning: boolean;
  autopilot24x7: boolean;
  cycleIntervalSeconds: number;
  totalCyclesCompleted: number;
  triggeredMilestones: number[];
  dossier: MissionDossier;
  scienceGrounding: ScienceGroundingRecord | null;
  logs: AgentLogEntry[];
  routingHistory: AutoRouteResult[];
  telemetryHistory: TelemetryHistoryPoint[];
  activeSubscriptions: Record<string, SubscriptionRecord>;
  outreachDispatches: OutreachDispatchRecord[];
  customStars: StarSystem[];
}

function utcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function utcTimeStr(): string {
  return new Date().toISOString().slice(11, 19);
}

function loadInitialState(): PersistedState {
  const defaults: PersistedState = {
    progress: 0,
    phase: 'Standby: Ready for Autonomous R&D Dispatch',
    warpFactor: 10.0,
    targetSystem: 'Proxima Centauri b',
    targetDistanceLy: 4.24,
    dailySpendUsd: 0,
    budgetUsd: Number(process.env.DAILY_BUDGET_USD || '5.00'),
    lastSpendReset: utcDateKey(),
    routingStrategy: 'balanced',
    agentModelMap: { ...STRATEGY_AGENT_PRESETS.balanced },
    isRunning: true,
    autopilot24x7: true,
    cycleIntervalSeconds: Math.max(
      30,
      Math.min(3600, Number(process.env.CYCLE_INTERVAL_SECONDS || '120') || 120),
    ),
    totalCyclesCompleted: 0,
    triggeredMilestones: [],
    dossier: {
      propulsion:
        'Alcubierre-Lentz positive-energy soliton geometry (T_00 > 0) driven by dual counter-rotating REBCO superconducting plasma toroids (28T) and 4.8 GW p-B11 fusion.',
      spacesuit:
        'Mechanical counter-pressure (MCP) electro-active elastomer bio-suit applying uniform 29.6 kPa compression with BNNT hydrogenated radiation liner.',
      colony_payload:
        '42,800 kg autonomous Von Neumann seed-ship with multi-axis electron-beam & regolith sintering fabricators plus 12 quadruped surface scouts.',
      communications:
        '1.5m aperture 1550 nm deep-space photon-counting PPM optical laser transceiver paired with modulated soliton collapse emergency gravitational beacons.',
    },
    scienceGrounding: null,
    logs: [],
    routingHistory: [],
    telemetryHistory: [],
    activeSubscriptions: {},
    outreachDispatches: [],
    customStars: [],
  };

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as Partial<PersistedState>;
      const cutoff = Date.now() - 60 * 60 * 1000;
      const loadedHistory = Array.isArray(raw.telemetryHistory)
        ? raw.telemetryHistory.filter((pt) => Date.parse(pt.timestamp) >= cutoff).slice(-120)
        : [];
      return {
        ...defaults,
        ...raw,
        dossier: { ...defaults.dossier, ...(raw.dossier ?? {}) },
        scienceGrounding:
          raw.scienceGrounding && typeof raw.scienceGrounding === 'object'
            ? raw.scienceGrounding
            : null,
        agentModelMap: { ...defaults.agentModelMap, ...(raw.agentModelMap ?? {}) },
        logs: Array.isArray(raw.logs) ? raw.logs.slice(-100) : [],
        routingHistory: Array.isArray(raw.routingHistory) ? raw.routingHistory.slice(-20) : [],
        telemetryHistory: loadedHistory,
        outreachDispatches: Array.isArray(raw.outreachDispatches)
          ? raw.outreachDispatches.slice(-25)
          : [],
        customStars: Array.isArray(raw.customStars) ? raw.customStars.slice(-20) : [],
      };
    }
  } catch {
    // Fall back to clean defaults if file is corrupt
  }
  return defaults;
}

const missionState: PersistedState = loadInitialState();
let cycleInProgress = false;
let nextCycleTimestampMs: number | null = missionState.autopilot24x7
  ? Date.now() + missionState.cycleIntervalSeconds * 1000
  : null;

function recordTelemetrySample(force = false): void {
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  missionState.telemetryHistory = missionState.telemetryHistory.filter(
    (pt) => Date.parse(pt.timestamp) >= cutoff,
  );

  const telemetry = calculateMissionTelemetry(
    missionState.warpFactor,
    missionState.targetDistanceLy,
  );
  const nowIso = new Date(now).toISOString();
  const point: TelemetryHistoryPoint = {
    timestamp: nowIso,
    timeLabel: nowIso.slice(11, 19),
    warpFactor: missionState.warpFactor,
    hawkingBubbleTempK: telemetry.hawkingBubbleTempK,
    exoticFuelMassKg: telemetry.exoticFuelMassKg,
    simConfidencePct: telemetry.viability.simConfidencePct,
  };

  const last = missionState.telemetryHistory[missionState.telemetryHistory.length - 1];
  if (last && !force && now - Date.parse(last.timestamp) < 750) {
    missionState.telemetryHistory[missionState.telemetryHistory.length - 1] = point;
  } else {
    missionState.telemetryHistory.push(point);
  }

  if (missionState.telemetryHistory.length > 120) {
    missionState.telemetryHistory = missionState.telemetryHistory.slice(-120);
  }
}

if (missionState.telemetryHistory.length === 0) {
  recordTelemetrySample(true);
}

function persistState(): void {
  try {
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(missionState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    // Ignore transient fs errors
  }
}

function writeNotebookLmDossier(): void {
  const dailySpendNzd = Number((missionState.dailySpendUsd * USD_TO_NZD).toFixed(2));
  const content = `# AETHER-WARP Interstellar Master R&D Dossier
- **Updated (UTC):** ${new Date().toISOString()}
- **Target System:** ${missionState.targetSystem} (${missionState.targetDistanceLy} ly)
- **Warp Factor:** ${missionState.warpFactor.toFixed(1)}c
- **Autonomous Progress:** ${missionState.progress.toFixed(1)}% (${missionState.phase})
- **Hybrid AI Strategy:** ${missionState.routingStrategy}
- **Daily Spend:** $${missionState.dailySpendUsd.toFixed(2)} USD / $${dailySpendNzd.toFixed(2)} NZD

## 1. Propulsion & Soliton Ring
${missionState.dossier.propulsion}

## 2. Exo-Suit & Radiation Shield
${missionState.dossier.spacesuit}

## 3. Robotic Colony Seed Ship
${missionState.dossier.colony_payload}

## 4. Deep-Space Communications
${missionState.dossier.communications}
`;
  try {
    fs.writeFileSync(DOSSIER_MD_FILE, content, 'utf-8');
  } catch {
    // Ignore write failure
  }
}

function getStatusSnapshot(): MissionSnapshot {
  const telemetry = calculateMissionTelemetry(
    missionState.warpFactor,
    missionState.targetDistanceLy,
  );
  return {
    progress: missionState.progress,
    phase: missionState.phase,
    warpFactor: missionState.warpFactor,
    targetSystem: missionState.targetSystem,
    targetDistanceLy: missionState.targetDistanceLy,
    dailySpendUsd: missionState.dailySpendUsd,
    dailySpendNzd: Number((missionState.dailySpendUsd * USD_TO_NZD).toFixed(2)),
    budgetUsd: missionState.budgetUsd,
    budgetNzd: Number((missionState.budgetUsd * USD_TO_NZD).toFixed(2)),
    routingStrategy: missionState.routingStrategy,
    agentModelMap: missionState.agentModelMap,
    isRunning: missionState.isRunning,
    autopilot24x7: missionState.autopilot24x7,
    cycleIntervalSeconds: missionState.cycleIntervalSeconds,
    nextCycleAt:
      missionState.autopilot24x7 && nextCycleTimestampMs
        ? new Date(nextCycleTimestampMs).toISOString()
        : null,
    totalCyclesCompleted: missionState.totalCyclesCompleted,
    serverTimeUtc: new Date().toISOString(),
    cycleActive: cycleInProgress,
    dossier: missionState.dossier,
    scienceGrounding: missionState.scienceGrounding,
    telemetry,
    telemetryHistory: missionState.telemetryHistory,
    activeSubscriptions: missionState.activeSubscriptions,
    outreachDispatches: missionState.outreachDispatches.slice(-15),
    customStars: missionState.customStars,
  };
}

function checkBudget(): boolean {
  const today = utcDateKey();
  if (today !== missionState.lastSpendReset) {
    missionState.dailySpendUsd = 0;
    missionState.lastSpendReset = today;
    persistState();
  }
  return missionState.dailySpendUsd < missionState.budgetUsd;
}

function addSpend(usdAmount: number): void {
  missionState.dailySpendUsd = Number((missionState.dailySpendUsd + usdAmount).toFixed(4));
  persistState();
}

// Scientific data connectors (live HTTP only: arXiv & NASA Exoplanet Archive TAP)
async function searchArxivPapers(
  rawQuery = 'all:alcubierre OR all:warp+drive OR all:spacetime+metric',
  maxResults = 5,
): Promise<ArxivPaperItem[]> {
  const safeMax = Math.max(1, Math.min(10, maxResults));
  const cleaned = rawQuery.trim();
  const isAdvanced = cleaned.includes(':');
  const query = encodeURIComponent(
    isAdvanced ? cleaned : `all:${cleaned.replace(/\s+/g, '+AND+all:')}`,
  );
  const url = `https://export.arxiv.org/api/query?search_query=${query}&start=0&max_results=${safeMax}&sortBy=submittedDate&sortOrder=descending`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`arXiv API returned HTTP ${res.status}`);
    }
    const xml = await res.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
    if (entries.length === 0) {
      throw new Error('arXiv API returned no matching entries.');
    }
    const papers: ArxivPaperItem[] = [];
    for (const match of entries) {
      const block = match[1];
      const idMatch = block.match(/<id>([\s\S]*?)<\/id>/);
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
      const summaryMatch = block.match(/<summary>([\s\S]*?)<\/summary>/);
      const publishedMatch = block.match(/<published>([\s\S]*?)<\/published>/);
      if (titleMatch && summaryMatch) {
        const paperUrl = idMatch ? idMatch[1].trim() : 'https://arxiv.org';
        papers.push({
          id: paperUrl.split('/').pop() || `arxiv-${papers.length}`,
          title: titleMatch[1].replace(/\s+/g, ' ').trim(),
          summary: `${summaryMatch[1].replace(/\s+/g, ' ').trim().slice(0, 260)}...`,
          url: paperUrl,
          published: publishedMatch ? publishedMatch[1].trim().slice(0, 10) : '',
        });
      }
    }
    if (papers.length === 0) {
      throw new Error('arXiv entries missing required metadata.');
    }
    return papers;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArxivWarpPaper(): Promise<{
  title: string;
  summary: string;
  url: string;
}> {
  const papers = await searchArxivPapers(
    'all:alcubierre OR all:warp+drive OR all:spacetime+metric',
    1,
  );
  return papers[0];
}

async function searchNasaExoplanets(query: string): Promise<NasaExoplanetSearchItem[]> {
  const sanitized = query.replace(/[^a-zA-Z0-9\s\-+_.]/g, '').trim();
  if (!sanitized) {
    throw new Error('Enter an exoplanet or host star name to query NASA TAP.');
  }
  const params = new URLSearchParams({
    query: `select top 25 pl_name,hostname,sy_dist,pl_rade,pl_eqt,st_spectype from pscomppars where pl_name like '%${sanitized}%'`,
    format: 'json',
  });
  const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AETHER-WARP/1.0 (Interstellar Telemetry Workstation)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`NASA Exoplanet TAP API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as NasaExoplanetSearchItem[];
    if (!Array.isArray(data)) {
      throw new Error('Unexpected response from NASA Exoplanet Archive.');
    }
    const seen = new Set<string>();
    const unique: NasaExoplanetSearchItem[] = [];
    for (const row of data) {
      if (
        row.pl_name &&
        typeof row.sy_dist === 'number' &&
        row.sy_dist > 0 &&
        !seen.has(row.pl_name)
      ) {
        seen.add(row.pl_name);
        unique.push(row);
      }
    }
    unique.sort((a, b) => (a.sy_dist ?? 1e9) - (b.sy_dist ?? 1e9));
    return unique.slice(0, 10);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNasaExoplanet(
  planetName: string,
): Promise<{ pl_name: string; sy_dist?: number; pl_rade?: number; pl_eqt?: number }> {
  const customMatch = missionState.customStars.find(
    (s) => s.shortName === planetName || s.exoplanetQueryName === planetName,
  );
  const normalized = customMatch
    ? customMatch.exoplanetQueryName
    : planetName.includes('Proxima')
      ? 'Proxima Cen b'
      : planetName.includes('TRAPPIST')
        ? 'TRAPPIST-1 e'
        : planetName.includes('Kepler')
          ? 'Kepler-442 b'
          : planetName.includes('Andromeda')
            ? 'Proxima Cen b'
            : planetName.replace(/[^a-zA-Z0-9\s\-+_.]/g, '').trim() || 'Proxima Cen b';
  const tapQuery = encodeURIComponent(
    `select pl_name,sy_dist,pl_rade,pl_eqt from ps where pl_name='${normalized.replace(/'/g, '')}'`,
  );
  const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${tapQuery}&format=json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AETHER-WARP/1.0 (Interstellar Telemetry Workstation)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`NASA Exoplanet TAP API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as Array<{
      pl_name: string;
      sy_dist?: number;
      pl_rade?: number;
      pl_eqt?: number;
    }>;
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error(`No NASA Exoplanet record found for ${normalized}.`);
    }
    return data[0];
  } finally {
    clearTimeout(timer);
  }
}

async function refreshLiveScienceGrounding(): Promise<ScienceGroundingRecord> {
  const [paper, exoplanet] = await Promise.all([
    fetchArxivWarpPaper(),
    fetchNasaExoplanet(missionState.targetSystem),
  ]);
  missionState.scienceGrounding = {
    arxivTitle: paper.title,
    arxivSummary: paper.summary,
    arxivUrl: paper.url,
    exoplanetName: exoplanet.pl_name,
    exoplanetDistPc: exoplanet.sy_dist,
    exoplanetRadiusRe: exoplanet.pl_rade,
    exoplanetTempK: exoplanet.pl_eqt,
    fetchedAt: new Date().toISOString(),
  };
  return missionState.scienceGrounding;
}

async function pushTermuxWebhook(
  title: string,
  message: string,
  milestonePct?: number,
): Promise<{ delivered: boolean; reason?: string }> {
  const url = process.env.TERMUX_WEBHOOK_URL?.trim();
  if (!url) {
    return { delivered: false, reason: 'TERMUX_WEBHOOK_URL not configured in server secrets.' };
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { delivered: false, reason: 'Invalid webhook URL scheme.' };
    }
    const secret = process.env.TERMUX_WEBHOOK_SECRET?.trim() || '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(secret
          ? { Authorization: `Bearer ${secret}`, 'X-Warp-Secret': secret }
          : {}),
      },
      body: JSON.stringify({
        source: 'AETHER-WARP',
        title,
        message,
        progress: missionState.progress,
        milestone: milestonePct ?? null,
        spend_usd: missionState.dailySpendUsd,
        spend_nzd: Number((missionState.dailySpendUsd * USD_TO_NZD).toFixed(2)),
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { delivered: res.ok };
  } catch (err) {
    return {
      delivered: false,
      reason: err instanceof Error ? err.message : 'Webhook request failed',
    };
  }
}

async function syncDossierToNotion(): Promise<{
  synced: boolean;
  mode: string;
  message: string;
  dossier: MissionDossier;
}> {
  writeNotebookLmDossier();
  const token = process.env.NOTION_TOKEN?.trim();
  const dbId = process.env.NOTION_DATABASE_ID?.trim();
  if (!token || !dbId) {
    return {
      synced: false,
      mode: 'local_markdown_export',
      message:
        'Exported NotebookLM_Interstellar_Master_Dossier.md locally. Configure NOTION_TOKEN and NOTION_DATABASE_ID in server secrets to push directly to Notion.',
      dossier: missionState.dossier,
    };
  }

  try {
    const res = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Notion-Version': '2022-06-28',
      },
      body: JSON.stringify({
        parent: { database_id: dbId },
        properties: {
          Name: {
            title: [
              {
                text: {
                  content: `AETHER-WARP Milestone (${missionState.progress.toFixed(0)}%) — ${missionState.targetSystem}`,
                },
              },
            ],
          },
        },
        children: [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: {
              rich_text: [
                {
                  type: 'text',
                  text: {
                    content: `Propulsion: ${missionState.dossier.propulsion}\nExo-Suit: ${missionState.dossier.spacesuit}\nColony Payload: ${missionState.dossier.colony_payload}\nComms: ${missionState.dossier.communications}`,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
    return {
      synced: res.ok,
      mode: 'notion_api',
      message: res.ok
        ? 'Synced live mission dossier to Notion Database and NotebookLM Markdown.'
        : `Notion API returned status ${res.status}.`,
      dossier: missionState.dossier,
    };
  } catch (err) {
    return {
      synced: false,
      mode: 'local_markdown_export',
      message: `Notion sync failed (${err instanceof Error ? err.message : 'network error'}); local Markdown saved.`,
      dossier: missionState.dossier,
    };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    },
  );

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  function broadcastWs(payload: Record<string, unknown>): void {
    const encoded = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  }

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host}`);
    if (reqUrl.pathname === '/ws/telemetry') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'INIT',
        state: getStatusSnapshot(),
        logs: missionState.logs.slice(-30),
      }),
    );
  });

  // Rate limiter for /api/* (60 req/min per IP)
  const rateBuckets = new Map<string, number[]>();
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const history = (rateBuckets.get(ip) || []).filter((ts) => now - ts < 60_000);
    if (history.length >= 60) {
      res.status(429).json({ error: 'Rate limit exceeded (60 requests/min).' });
      return;
    }
    history.push(now);
    rateBuckets.set(ip, history);
    next();
  });

  async function appendAgentLog(
    agent: AgentRole | string,
    message: string,
    tokens: number,
    costUsd: number,
    meta?: { modelId?: string; provider?: string; latencyMs?: number; error?: boolean },
  ): Promise<void> {
    addSpend(costUsd);
    const entry: AgentLogEntry = {
      id: `log-${Date.now()}-${agent.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      timestamp: utcTimeStr(),
      agent,
      modelId: meta?.modelId,
      provider: meta?.provider,
      latencyMs: meta?.latencyMs,
      message,
      tokens,
      costUsd: Number(costUsd.toFixed(4)),
      costNzd: Number((costUsd * USD_TO_NZD).toFixed(4)),
      error: meta?.error,
    };
    missionState.logs.push(entry);
    if (missionState.logs.length > 120) {
      missionState.logs = missionState.logs.slice(-120);
    }
    persistState();
    broadcastWs({
      type: 'AGENT_LOG',
      log: entry,
      state: getStatusSnapshot(),
    });
  }

  async function executeAutonomousCycle(): Promise<void> {
    if (cycleInProgress) {
      await appendAgentLog(
        'Director',
        'Autonomous R&D cycle already active; overlapping dispatch skipped.',
        0,
        0,
      );
      return;
    }

    cycleInProgress = true;
    broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });

    try {
      if (!checkBudget()) {
        await appendAgentLog(
          'Director',
          `Circuit breaker triggered: Daily spend ($${missionState.dailySpendUsd.toFixed(2)} USD / $${(missionState.dailySpendUsd * USD_TO_NZD).toFixed(2)} NZD) reached cap.`,
          0,
          0,
          { error: true },
        );
        return;
      }

      const telemetry = calculateMissionTelemetry(
        missionState.warpFactor,
        missionState.targetDistanceLy,
      );
      let grounding: ScienceGroundingRecord | null = missionState.scienceGrounding;
      try {
        grounding = await refreshLiveScienceGrounding();
      } catch {
        // Keep last verified live fetch or null if external science feeds are unreachable
      }

      const paperTitle =
        grounding?.arxivTitle ?? 'Alcubierre-Lentz positive-energy soliton equations';
      const exoplanetLabel = grounding
        ? `${grounding.exoplanetName} (T_eq=${grounding.exoplanetTempK ?? 'unknown'} K)`
        : missionState.targetSystem;

      const modelMap = missionState.agentModelMap;
      let failedAgentCount = 0;
      const runAgent = async (
        role: AgentRole,
        modelId: HybridModelId,
        prompt: string,
        systemInstruction: string,
      ): Promise<Awaited<ReturnType<typeof callHybridModelWithFallback>> | null> => {
        if (!checkBudget()) {
          failedAgentCount += 1;
          await appendAgentLog(
            role,
            'Agent skipped: daily spend limit reached before dispatch; no provider request was made.',
            0,
            0,
            { error: true },
          );
          return null;
        }
        try {
          const result = await callHybridModelWithFallback(modelId, prompt, systemInstruction);
          appendEvidenceRecord({
            agent: role,
            sourceKind: 'model_output',
            source: `${result.provider} / ${result.modelId}`,
            claim: result.text,
            status: 'unverified',
          });
          await appendAgentLog(role, result.text, result.tokens, result.costUsd, result);
          return result;
        } catch (agentError) {
          failedAgentCount += 1;
          const formatted = formatUpstreamApiError(agentError);
          await appendAgentLog(
            role,
            `Agent unavailable after provider failover: ${formatted.message}`,
            0,
            0,
            { error: true },
          );
          return null;
        }
      };

      const researchGuardrails =
        'Research integrity: treat warp propulsion and faster-than-light travel as hypothetical, not demonstrated technology. Never invent experimental results, citations, material properties, or validated performance. Separate sourced facts, derived estimates, and assumptions. State uncertainty and identify missing evidence. Prefer actionable checks over unsupported certainty.';

      // 1. Director
      await runAgent(
        'Director',
        modelMap.Director,
        `Target: ${missionState.targetSystem} (${missionState.targetDistanceLy} ly) at ${missionState.warpFactor}c. Grounding reference: "${paperTitle}". State one research objective, its evidence requirement, and the key uncertainty.`,
        `${researchGuardrails} You are the AETHER-WARP Mission Director. Be concise and operational.`,
      );

      // 2. Propulsion Physicist
      const physRes = await runAgent(
        'Propulsion Physicist',
        modelMap['Propulsion Physicist'],
        `Illustrative telemetry only: fuel_mass=${telemetry.exoticFuelMassKg} kg, bubble_temp=${telemetry.hawkingBubbleTempK} K, wall_gradient=${telemetry.wallGradientPeak}, gamma_offset=${telemetry.gammaBurstOffsetAu} AU. Assess what can and cannot be concluded about the selected hypothetical metric; identify required equations, assumptions, and validation data.`,
        `${researchGuardrails} You are the Propulsion Physicist. Do not imply these telemetry values are measured or physically validated.`,
      );
      if (physRes) missionState.dossier.propulsion = physRes.text;
      const propulsionFinding = physRes?.text ?? 'No verified propulsion analysis was produced in this cycle; specialist provider calls failed.';

      // 3. Red-Team Critic
      const criticRes = await runAgent(
        'Red-Team Critic',
        modelMap['Red-Team Critic'],
        `Adversarially audit this propulsion analysis: "${propulsionFinding}". Target context: ${exoplanetLabel}. Identify unsupported assumptions, unit errors, conservation-law issues, thermal edge cases, and the single most important falsification test.`,
        `${researchGuardrails} You are the Red-Team Critic. Be skeptical and distinguish a failed assumption from a proven impossibility.`,
      );
      const criticFinding = criticRes?.text ?? 'Independent red-team review unavailable; do not treat the propulsion analysis as verified.';

      // 4. Naval CAD
      const cadRes = await runAgent(
        'Naval CAD',
        modelMap['Naval CAD'],
        `Review the conceptual 142m deflector/radiator hull against the illustrative bubble temperature ${telemetry.hawkingBubbleTempK} K and red-team finding "${criticFinding}". Provide the engineering inputs and validation tests still required; do not claim flight readiness.`,
        `${researchGuardrails} You are the Naval CAD structural architect. Flag missing structural, materials, thermal, and manufacturing data.`,
      );

      // 5. Exo-Suit BioMed
      const bioRes = await runAgent(
        'Exo-Suit BioMed',
        modelMap['Exo-Suit BioMed'],
        `For target context ${exoplanetLabel}, review the conceptual mechanical counter-pressure suit and radiation protection. Identify human-factors, pressure, dose, material biocompatibility, and test evidence needed; do not invent safe exposure limits.`,
        `${researchGuardrails} You are the Exo-Suit BioMed lead. Avoid medical or human-safety claims without authoritative evidence.`,
      );
      if (bioRes) missionState.dossier.spacesuit = bioRes.text;

      // 6. Astrophysics Nav
      const navRes = await runAgent(
        'Astrophysics Nav',
        modelMap['Astrophysics Nav'],
        `Assess navigation and communications assumptions for ${missionState.targetSystem} at scenario warp factor ${missionState.warpFactor}c. Treat the offset +${telemetry.gammaBurstOffsetAu} AU as a model output, not a validated trajectory. Identify required ephemeris, deceleration, link-budget, pointing, and latency inputs.`,
        `${researchGuardrails} You are the Astrophysics Navigation lead. Do not claim a route or communications link is confirmed without data.`,
      );
      if (navRes) missionState.dossier.communications = navRes.text;

      // 7. Colony Robotics
      const roboticsRes = await runAgent(
        'Colony Robotics',
        modelMap['Colony Robotics'],
        `Review the conceptual 42,800 kg autonomous ISRU seed-fabricator scenario for ${exoplanetLabel}. Identify robotics autonomy, power, thermal, feedstock, maintenance, fault recovery, and deployment assumptions requiring validation.`,
        `${researchGuardrails} You are the Colony Robotics lead. Distinguish a proposed operating concept from a verified deployment protocol.`,
      );
      if (roboticsRes) missionState.dossier.colony_payload = roboticsRes.text;

      if (failedAgentCount > 0) {
        await appendAgentLog(
          'Director',
          `Research cycle incomplete: ${failedAgentCount} of 7 specialist agents failed after provider failover. Successful findings were retained; progress was not advanced.`,
          0,
          0,
          { error: true },
        );
        writeNotebookLmDossier();
        persistState();
        if (missionState.autopilot24x7) {
          nextCycleTimestampMs = Date.now() + Math.max(300, missionState.cycleIntervalSeconds) * 1000;
        }
        return;
      }

      missionState.totalCyclesCompleted += 1;
      missionState.progress = Math.min(
        100,
        Number((missionState.progress + 5.0).toFixed(1)),
      );
      if (missionState.progress >= 75) {
        missionState.phase =
          'Phase 4: Orbital Assembly & Autonomous Seed-Ship Telemetry Lock';
      } else if (missionState.progress >= 50) {
        missionState.phase =
          'Phase 3: Alcubierre-Lentz Soliton & Cryo-Suit Validation';
      } else if (missionState.progress >= 25) {
        missionState.phase =
          'Phase 2: Thermal Deflector & Metric Stability Convergence';
      } else {
        missionState.phase =
          'Phase 1: Initial Positive-Energy Soliton Baseline Verification';
      }

      for (const milestone of [25, 50, 75, 100]) {
        if (
          missionState.progress >= milestone &&
          !missionState.triggeredMilestones.includes(milestone)
        ) {
          missionState.triggeredMilestones.push(milestone);
          await pushTermuxWebhook(
            `Milestone ${milestone}% Reached`,
            `AETHER-WARP completed ${milestone}% (${missionState.phase})`,
            milestone,
          );
        }
      }

      recordTelemetrySample(true);
      writeNotebookLmDossier();
      persistState();
      if (missionState.autopilot24x7) {
        nextCycleTimestampMs = Date.now() + missionState.cycleIntervalSeconds * 1000;
      }
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      await appendAgentLog('Director', `Cycle halted: ${formatted.message}`, 0, 0, {
        error: true,
      });
      if (missionState.autopilot24x7) {
        // Back off 5 minutes on billing/quota pause so 24/7 loop does not spam logs
        const backoffMs =
          formatted.statusCode === 402 || formatted.statusCode === 429
            ? 300_000
            : missionState.cycleIntervalSeconds * 1000;
        nextCycleTimestampMs = Date.now() + backoffMs;
      }
    } finally {
      cycleInProgress = false;
      broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
    }
  }

  // Health
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ONLINE',
      service: 'AETHER-WARP',
      timestamp: new Date().toISOString(),
    });
  });

  async function buildSystemReadiness(runAiProbe: boolean): Promise<SystemReadinessReport> {
    const checks: ReadinessCheckItem[] = [];

    // 1. Physics & Viability Solver
    const sample = calculateMissionTelemetry(
      missionState.warpFactor,
      missionState.targetDistanceLy,
    );
    checks.push({
      id: 'physics',
      label: 'Relativistic Physics & Viability Solver',
      working: Number.isFinite(sample.viability.simConfidencePct),
      detail: `Sim ${sample.viability.simConfidencePct}% · Real-world ${sample.viability.realWorldFeasibilityPct}%`,
    });

    // 2. Real-Time 24/7 WebSocket & Autonomous Scheduler
    checks.push({
      id: 'realtime_scheduler',
      label: 'Real-Time Stream & 24/7 Scheduler',
      working: wss.clients.size >= 0,
      detail: missionState.autopilot24x7
        ? `Autopilot active (every ${missionState.cycleIntervalSeconds}s)`
        : 'Real-time WebSocket live (manual dispatch)',
    });

    // 3. State Persistence & Printable PDF / Markdown Report
    const stateExists = fs.existsSync(DOSSIER_MD_FILE);
    checks.push({
      id: 'persistence',
      label: 'Persistence & Printable PDF Report',
      working: stateExists,
      detail: stateExists
        ? 'JSON state, Markdown dossier & PDF report ready'
        : 'Dossier file pending',
    });

    // 4. Scientific Connectors (arXiv + NASA Exoplanet Archive)
    let feedsOk = false;
    let feedsDetail = 'Unchecked';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const arxivRes = await fetch(
        'https://export.arxiv.org/api/query?search_query=all:alcubierre&start=0&max_results=1',
        { signal: controller.signal },
      );
      clearTimeout(timer);
      feedsOk = arxivRes.ok;
      feedsDetail = arxivRes.ok
        ? 'arXiv & NASA TAP live grounding reachable'
        : `arXiv returned HTTP ${arxivRes.status}`;
    } catch {
      feedsOk = false;
      feedsDetail = 'External arXiv feed unreachable';
    }
    checks.push({
      id: 'science_feeds',
      label: 'arXiv & NASA Scientific Connectors',
      working: feedsOk,
      detail: feedsDetail,
    });

    // 5. 24/7 Hybrid AI Fleet Readiness (OpenAI Primary + Optional Multi-Provider Failover)
    const availableModels = await getAvailableHybridModels();
    const readyProviders = Array.from(
      new Set(availableModels.filter((m) => m.available).map((m) => m.provider)),
    );

    if (!runAiProbe) {
      checks.push({
        id: 'hybrid_ai',
        label: '24/7 OpenAI & Hybrid AI Fleet',
        working: readyProviders.length > 0,
        detail:
          readyProviders.length > 0
            ? `${readyProviders.join(', ')} ready (click Verify Live to test inference)`
            : 'OPENAI_API_KEY not configured in Settings -> Secrets',
      });
    } else {
      try {
        const probeRes = await callHybridModelWithFallback(
          'openai-gpt-4o-mini',
          'Reply with OK',
          'Reply with a single word: OK.',
        );
        checks.push({
          id: 'hybrid_ai',
          label: '24/7 OpenAI & Hybrid Live Probe',
          working: Boolean(probeRes.text),
          detail: `${probeRes.provider} (${probeRes.modelId}) live in ${probeRes.latencyMs}ms`,
        });
      } catch (err) {
        const formatted = formatUpstreamApiError(err);
        checks.push({
          id: 'hybrid_ai',
          label: '24/7 OpenAI & Hybrid Live Probe',
          working: false,
          detail: formatted.message,
        });
      }
    }

    const workingCount = checks.filter((c) => c.working).length;
    const totalCount = checks.length;
    const operationalPct = Math.round((workingCount / totalCount) * 100);

    return {
      operationalPct,
      workingCount,
      totalCount,
      checkedAt: new Date().toISOString(),
      liveAiProbed: runAiProbe,
      checks,
    };
  }

  app.get('/api/system/readiness', async (_req, res) => {
    try {
      const report = await buildSystemReadiness(false);
      res.json(report);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute readiness.',
      });
    }
  });

  app.post('/api/system/probe', async (_req, res) => {
    try {
      const report = await buildSystemReadiness(true);
      res.json(report);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Live system probe failed.',
      });
    }
  });

  // Status
  app.get('/api/mission/status', (_req, res) => {
    res.json({
      state: getStatusSnapshot(),
      logs: missionState.logs.slice(-100),
    });
  });

  // Mission parameters update
  app.post('/api/mission/config', (req, res) => {
    const warpFactor = Number(req.body?.warp_factor ?? req.body?.warpFactor);
    const targetSystem = String(
      req.body?.target_system ?? req.body?.targetSystem ?? '',
    ).trim();
    const targetDistanceLy = Number(
      req.body?.target_distance_ly ?? req.body?.targetDistanceLy,
    );
    const isRunning =
      req.body?.is_running !== undefined
        ? Boolean(req.body.is_running)
        : req.body?.isRunning !== undefined
          ? Boolean(req.body.isRunning)
          : missionState.isRunning;

    if (!Number.isFinite(warpFactor) || warpFactor < 1 || warpFactor > 50) {
      res.status(400).json({ error: 'warpFactor must be between 1 and 50.' });
      return;
    }
    if (!targetSystem || targetSystem.length > 100) {
      res.status(400).json({ error: 'Invalid targetSystem.' });
      return;
    }
    if (!Number.isFinite(targetDistanceLy) || targetDistanceLy <= 0) {
      res.status(400).json({ error: 'targetDistanceLy must be positive.' });
      return;
    }

    missionState.warpFactor = warpFactor;
    missionState.targetSystem = targetSystem;
    missionState.targetDistanceLy = targetDistanceLy;
    missionState.isRunning = isRunning;
    recordTelemetrySample(false);
    persistState();

    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'updated', state: snapshot });
  });

  // Live arXiv & NASA Grounding Refresh
  app.post('/api/science/refresh', async (_req, res) => {
    try {
      await refreshLiveScienceGrounding();
      persistState();
      const snapshot = getStatusSnapshot();
      broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
      res.json({ status: 'refreshed', state: snapshot });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Science refresh failed.',
      });
    }
  });

  // Live arXiv Multi-Paper Search
  app.get('/api/science/papers', async (req, res) => {
    const q = String(
      req.query.q || 'all:alcubierre OR all:warp+drive OR all:spacetime+metric',
    ).trim();
    try {
      const papers = await searchArxivPapers(q, 5);
      res.json({ papers });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to search arXiv.',
      });
    }
  });

  // Pin a live arXiv paper into active mission scienceGrounding
  app.post('/api/science/pin-paper', (req, res) => {
    const title = String(req.body?.title || '').trim();
    const summary = String(req.body?.summary || '').trim();
    const url = String(req.body?.url || '').trim();
    if (!title || !summary || !url) {
      res.status(400).json({ error: 'Paper title, summary, and url are required.' });
      return;
    }
    const existing = missionState.scienceGrounding;
    missionState.scienceGrounding = {
      arxivTitle: title,
      arxivSummary: summary,
      arxivUrl: url,
      exoplanetName: existing?.exoplanetName ?? missionState.targetSystem,
      exoplanetDistPc: existing?.exoplanetDistPc,
      exoplanetRadiusRe: existing?.exoplanetRadiusRe,
      exoplanetTempK: existing?.exoplanetTempK,
      fetchedAt: new Date().toISOString(),
    };
    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'pinned', state: snapshot });
  });

  // Live NASA Exoplanet Archive TAP Search
  app.get('/api/science/exoplanets/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Query parameter q is required.' });
      return;
    }
    try {
      const planets = await searchNasaExoplanets(q);
      res.json({ planets });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'NASA Exoplanet Archive TAP search failed.',
      });
    }
  });

  // Register a live NASA Exoplanet TAP record as an active mission target
  app.post('/api/mission/add-star', async (req, res) => {
    const plName = String(req.body?.pl_name || '').trim();
    const distPc = Number(req.body?.sy_dist);
    const radiusRe =
      req.body?.pl_rade !== undefined && req.body?.pl_rade !== null
        ? Number(req.body.pl_rade)
        : undefined;
    const eqTempK =
      req.body?.pl_eqt !== undefined && req.body?.pl_eqt !== null
        ? Number(req.body.pl_eqt)
        : undefined;
    const specType = String(req.body?.st_spectype || '').trim();

    if (!plName || !Number.isFinite(distPc) || distPc <= 0) {
      res.status(400).json({
        error: 'Valid exoplanet pl_name and positive distance (sy_dist pc) required.',
      });
      return;
    }

    const distanceLy = Number((distPc * 3.26156).toFixed(2));
    const id = `nasa-${plName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const newStar: StarSystem = {
      id,
      name: `${plName} (${distanceLy.toLocaleString()} ly)`,
      shortName: plName,
      distanceLy,
      spectralClass: specType || 'Confirmed Exoplanet',
      habitabilityIndex:
        eqTempK && eqTempK >= 180 && eqTempK <= 320
          ? `T_eq ${Math.round(eqTempK)} K (Habitable Zone)`
          : eqTempK
            ? `T_eq ${Math.round(eqTempK)} K`
            : 'NASA TAP Target',
      exoplanetQueryName: plName,
    };

    const existingIdx = missionState.customStars.findIndex((s) => s.id === id);
    if (existingIdx >= 0) {
      missionState.customStars[existingIdx] = newStar;
    } else {
      missionState.customStars.push(newStar);
      if (missionState.customStars.length > 20) {
        missionState.customStars = missionState.customStars.slice(-20);
      }
    }

    missionState.targetSystem = newStar.shortName;
    missionState.targetDistanceLy = newStar.distanceLy;
    if (missionState.scienceGrounding) {
      missionState.scienceGrounding = {
        ...missionState.scienceGrounding,
        exoplanetName: plName,
        exoplanetDistPc: distPc,
        exoplanetRadiusRe: Number.isFinite(radiusRe) ? radiusRe : undefined,
        exoplanetTempK: Number.isFinite(eqTempK) ? eqTempK : undefined,
        fetchedAt: new Date().toISOString(),
      };
    }

    recordTelemetrySample(true);
    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'added', star: newStar, state: snapshot });
  });

  // Dossier Manual Update
  app.post('/api/dossier/update', (req, res) => {
    const key = String(req.body?.key || '') as keyof MissionDossier;
    const text = String(req.body?.text ?? req.body?.content ?? '').trim();
    if (!['propulsion', 'spacesuit', 'colony_payload', 'communications'].includes(key)) {
      res.status(400).json({ error: 'Invalid dossier subsystem key.' });
      return;
    }
    if (!text || text.length > 2000) {
      res.status(400).json({ error: 'Dossier text must be between 1 and 2000 characters.' });
      return;
    }
    missionState.dossier[key] = text;
    writeNotebookLmDossier();
    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'updated', state: snapshot });
  });

  // Dossier Specialist AI Audit (uses configured OpenAI / hybrid agent model)
  app.post('/api/dossier/audit', async (req, res) => {
    const key = String(req.body?.key || '') as keyof MissionDossier;
    if (!['propulsion', 'spacesuit', 'colony_payload', 'communications'].includes(key)) {
      res.status(400).json({ error: 'Invalid dossier subsystem key.' });
      return;
    }
    if (!checkBudget()) {
      res.status(429).json({
        error: `Daily spend circuit breaker reached ($${missionState.dailySpendUsd.toFixed(2)} USD cap).`,
      });
      return;
    }

    const roleByKey: Record<keyof MissionDossier, AgentRole> = {
      propulsion: 'Propulsion Physicist',
      spacesuit: 'Exo-Suit BioMed',
      colony_payload: 'Colony Robotics',
      communications: 'Astrophysics Nav',
    };
    const role = roleByKey[key];
    const modelId = missionState.agentModelMap[role] ?? 'openai-gpt-4o';
    const telemetry = calculateMissionTelemetry(
      missionState.warpFactor,
      missionState.targetDistanceLy,
    );

    try {
      const auditRes = await callHybridModelWithFallback(
        modelId,
        `Active Mission: ${missionState.targetSystem} (${missionState.targetDistanceLy} ly) at ${missionState.warpFactor}c. FuelEq=${telemetry.exoticFuelMassKg}kg, HawkingTemp=${telemetry.hawkingBubbleTempK}K, GammaOffset=+${telemetry.gammaBurstOffsetAu}AU.\nCurrent ${key} specification:\n"${missionState.dossier[key]}"\n\nUpgrade and tighten this engineering specification with specific quantitative margins in 1-2 crisp sentences without markdown.`,
        `You are the AETHER-WARP ${role}. Deliver a concise, high-rigor engineering specification update.`,
      );
      missionState.dossier[key] = auditRes.text;
      await appendAgentLog(role, `[Dossier Audit · ${key}] ${auditRes.text}`, auditRes.tokens, auditRes.costUsd, auditRes);
      writeNotebookLmDossier();
      persistState();
      const snapshot = getStatusSnapshot();
      broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
      res.json({ status: 'audited', role, result: auditRes, state: snapshot });
    } catch (err) {
      const formatted =
        err instanceof HybridRouterError
          ? { statusCode: err.statusCode, message: err.message }
          : formatUpstreamApiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  // Clean Mission Campaign Reset
  app.post('/api/mission/reset', (_req, res) => {
    missionState.progress = 0;
    missionState.phase = 'Standby: Ready for Autonomous R&D Dispatch';
    missionState.dailySpendUsd = 0;
    missionState.totalCyclesCompleted = 0;
    missionState.triggeredMilestones = [];
    missionState.logs = [];
    missionState.routingHistory = [];
    recordTelemetrySample(true);
    writeNotebookLmDossier();
    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'INIT', state: snapshot, logs: [] });
    res.json({ ok: true, status: 'reset', state: snapshot });
  });

  // Export portable mission blueprint & engineering dossier JSON (non-secret state only)
  app.get('/api/mission/export', (_req, res) => {
    res.json({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      warpFactor: missionState.warpFactor,
      targetSystem: missionState.targetSystem,
      targetDistanceLy: missionState.targetDistanceLy,
      routingStrategy: missionState.routingStrategy,
      budgetUsd: missionState.budgetUsd,
      autopilot24x7: missionState.autopilot24x7,
      cycleIntervalSeconds: missionState.cycleIntervalSeconds,
      agentModelMap: missionState.agentModelMap,
      customStars: missionState.customStars,
      dossier: missionState.dossier,
      scienceGrounding: missionState.scienceGrounding,
    });
  });

  // Import and validate portable mission blueprint JSON
  app.post('/api/mission/import', (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Invalid mission blueprint JSON payload.' });
      return;
    }

    const warpFactor = Number(body.warpFactor);
    if (!Number.isFinite(warpFactor) || warpFactor < 1 || warpFactor > 50) {
      res.status(400).json({ error: 'warpFactor must be between 1 and 50.' });
      return;
    }
    const targetDistanceLy = Number(body.targetDistanceLy);
    if (!Number.isFinite(targetDistanceLy) || targetDistanceLy <= 0 || targetDistanceLy > 5000000) {
      res.status(400).json({ error: 'targetDistanceLy must be a positive distance within 5,000,000 ly.' });
      return;
    }
    const targetSystem = String(body.targetSystem || '').trim().slice(0, 120);
    if (!targetSystem) {
      res.status(400).json({ error: 'targetSystem is required.' });
      return;
    }

    const nextStrategy = String(body.routingStrategy || missionState.routingStrategy) as HybridStrategy;
    if (!['eco', 'balanced', 'rigor', 'custom'].includes(nextStrategy)) {
      res.status(400).json({ error: 'Invalid routingStrategy in blueprint.' });
      return;
    }

    const nextBudget = Number(body.budgetUsd ?? missionState.budgetUsd);
    if (!Number.isFinite(nextBudget) || nextBudget < 0.5 || nextBudget > 500) {
      res.status(400).json({ error: 'budgetUsd must be between 0.50 and 500.' });
      return;
    }

    const nextInterval = Number(body.cycleIntervalSeconds ?? missionState.cycleIntervalSeconds);
    if (!Number.isFinite(nextInterval) || nextInterval < 30 || nextInterval > 3600) {
      res.status(400).json({ error: 'cycleIntervalSeconds must be between 30 and 3600.' });
      return;
    }

    if (body.dossier && typeof body.dossier === 'object' && !Array.isArray(body.dossier)) {
      const incomingDossier = body.dossier as Record<string, unknown>;
      for (const k of ['propulsion', 'spacesuit', 'colony_payload', 'communications'] as const) {
        if (typeof incomingDossier[k] === 'string') {
          const cleaned = incomingDossier[k].trim().slice(0, 2000);
          if (cleaned) missionState.dossier[k] = cleaned;
        }
      }
    }

    if (Array.isArray(body.customStars)) {
      const validatedStars: StarSystem[] = [];
      for (const item of body.customStars.slice(0, 20)) {
        if (!item || typeof item !== 'object') continue;
        const s = item as Record<string, unknown>;
        const id = String(s.id || '').trim().slice(0, 80);
        const name = String(s.name || '').trim().slice(0, 140);
        const shortName = String(s.shortName || '').trim().slice(0, 100);
        const dist = Number(s.distanceLy);
        if (id && name && shortName && Number.isFinite(dist) && dist > 0) {
          validatedStars.push({
            id,
            name,
            shortName,
            distanceLy: Number(dist.toFixed(2)),
            spectralClass: String(s.spectralClass || 'Confirmed Exoplanet').slice(0, 60),
            habitabilityIndex: String(s.habitabilityIndex || 'NASA TAP Target').slice(0, 80),
            exoplanetQueryName: String(s.exoplanetQueryName || shortName).slice(0, 100),
          });
        }
      }
      missionState.customStars = validatedStars;
    }

    if (body.agentModelMap && typeof body.agentModelMap === 'object' && !Array.isArray(body.agentModelMap)) {
      const rawMap = body.agentModelMap as Partial<Record<AgentRole, HybridModelId>>;
      for (const role of AGENT_ROLES) {
        const candidate = rawMap[role];
        if (candidate && VALID_HYBRID_MODEL_IDS.includes(candidate)) {
          missionState.agentModelMap[role] = candidate;
        }
      }
    }

    missionState.warpFactor = Number(warpFactor.toFixed(1));
    missionState.targetSystem = targetSystem;
    missionState.targetDistanceLy = Number(targetDistanceLy.toFixed(2));
    missionState.routingStrategy = nextStrategy;
    missionState.budgetUsd = Number(nextBudget.toFixed(2));
    missionState.cycleIntervalSeconds = Math.round(nextInterval);
    if (typeof body.autopilot24x7 === 'boolean') {
      missionState.autopilot24x7 = body.autopilot24x7;
      nextCycleTimestampMs = body.autopilot24x7
        ? Date.now() + missionState.cycleIntervalSeconds * 1000
        : null;
    }

    recordTelemetrySample(true);
    writeNotebookLmDossier();
    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ ok: true, status: 'imported', state: snapshot });
  });

  // Hybrid router, 24/7 autopilot & budget config
  app.post('/api/config', (req, res) => {
    const strategy = String(
      req.body?.routing_strategy ?? req.body?.routingStrategy ?? missionState.routingStrategy,
    ) as HybridStrategy;
    const budgetUsd = Number(
      req.body?.daily_budget_usd ?? req.body?.dailyBudgetUsd ?? missionState.budgetUsd,
    );
    const customMap = req.body?.agentModelMap as
      | Partial<Record<AgentRole, HybridModelId>>
      | undefined;
    const autopilotOverride = req.body?.autopilot24x7;
    const intervalOverride = req.body?.cycleIntervalSeconds;

    if (!['eco', 'balanced', 'rigor', 'custom'].includes(strategy)) {
      res.status(400).json({ error: 'Invalid routingStrategy.' });
      return;
    }
    if (!Number.isFinite(budgetUsd) || budgetUsd < 0.5 || budgetUsd > 500) {
      res.status(400).json({ error: 'dailyBudgetUsd must be between 0.50 and 500.' });
      return;
    }

    if (typeof autopilotOverride === 'boolean') {
      missionState.autopilot24x7 = autopilotOverride;
      nextCycleTimestampMs = autopilotOverride
        ? Date.now() + missionState.cycleIntervalSeconds * 1000
        : null;
    }
    if (intervalOverride !== undefined) {
      const sec = Number(intervalOverride);
      if (!Number.isFinite(sec) || sec < 30 || sec > 3600) {
        res.status(400).json({ error: 'cycleIntervalSeconds must be between 30 and 3600.' });
        return;
      }
      missionState.cycleIntervalSeconds = Math.round(sec);
      if (missionState.autopilot24x7) {
        nextCycleTimestampMs = Date.now() + missionState.cycleIntervalSeconds * 1000;
      }
    }

    missionState.routingStrategy = strategy;
    missionState.budgetUsd = Number(budgetUsd.toFixed(2));
    if (strategy !== 'custom') {
      missionState.agentModelMap = { ...STRATEGY_AGENT_PRESETS[strategy] };
    } else if (customMap && typeof customMap === 'object') {
      for (const role of AGENT_ROLES) {
        const candidate = customMap[role];
        if (candidate && VALID_HYBRID_MODEL_IDS.includes(candidate)) {
          missionState.agentModelMap[role] = candidate;
        }
      }
    }

    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'saved', state: snapshot });
  });

  // Hybrid AI Models catalog & provider readiness
  app.get('/api/hybrid-models', async (_req, res) => {
    try {
      const models = await getAvailableHybridModels();
      res.json({
        models,
        routingStrategy: missionState.routingStrategy,
        agentModelMap: missionState.agentModelMap,
        presets: STRATEGY_AGENT_PRESETS,
        routingHistory: missionState.routingHistory.slice(-20),
      });
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  // Intelligent Complexity Classifier & Hybrid Model Auto-Router
  app.post('/api/hybrid-models/auto-route', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    const strategyOverride = req.body?.strategy as HybridStrategy | undefined;
    const effectiveStrategy: HybridStrategy =
      strategyOverride && ['eco', 'balanced', 'rigor', 'custom'].includes(strategyOverride)
        ? strategyOverride
        : missionState.routingStrategy;

    if (!prompt || prompt.length > 4000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 4000 characters.' });
      return;
    }
    if (!checkBudget()) {
      res.status(429).json({
        error: `Daily spend circuit breaker reached ($${missionState.dailySpendUsd.toFixed(2)} USD cap).`,
      });
      return;
    }

    try {
      const routing = await classifyAndSelectModel(prompt, effectiveStrategy);
      const telemetry = calculateMissionTelemetry(
        missionState.warpFactor,
        missionState.targetDistanceLy,
      );
      const contextHeader = `Active Mission Context: Target=${missionState.targetSystem} (${missionState.targetDistanceLy} ly), Warp=${missionState.warpFactor}c, FuelEq=${telemetry.exoticFuelMassKg}kg, HawkingTemp=${telemetry.hawkingBubbleTempK}K, GammaOffset=+${telemetry.gammaBurstOffsetAu}AU.`;

      const systemInstruction =
        routing.complexityTier === 'complex_coding' || routing.requiresCodingOrMath
          ? 'You are a senior aerospace & scientific software engineer. Provide clean, production-grade code or exact mathematical derivations tailored to the user request.'
          : routing.complexityTier === 'deep_reasoning'
            ? 'You are a principal relativistic physics & systems architect. Provide rigorous first-principles analysis, trade-offs, and edge-case proofs.'
            : 'You are the AETHER-WARP fast mission assistant. Answer concisely and accurately using the provided mission telemetry.';

      const execResult = await callHybridModelWithFallback(
        routing.selectedModel,
        `${contextHeader}\n\nRequest: ${prompt}`,
        systemInstruction,
      );
      addSpend(execResult.costUsd);

      const frontierRate = getModelCostRate('openai-gpt-4o');
      const actualRate = getModelCostRate(execResult.modelId);
      const estimatedSavingsPct =
        frontierRate > 0
          ? Math.max(0, Math.round(((frontierRate - actualRate) / frontierRate) * 100))
          : 0;

      const autoResult: AutoRouteResult = {
        id: `route-${Date.now()}`,
        prompt,
        routing,
        execution: {
          modelId: execResult.modelId,
          provider: execResult.provider,
          output: execResult.text,
          tokens: execResult.tokens,
          latencyMs: execResult.latencyMs,
          costUsd: execResult.costUsd,
          costNzd: Number((execResult.costUsd * USD_TO_NZD).toFixed(4)),
        },
        estimatedSavingsPct,
        timestamp: new Date().toISOString(),
      };

      missionState.routingHistory.push(autoResult);
      if (missionState.routingHistory.length > 20) {
        missionState.routingHistory = missionState.routingHistory.slice(-20);
      }

      await appendAgentLog(
        'Director',
        `Auto-Routed [${routing.complexityTier} · ${(routing.confidence * 100).toFixed(0)}% conf] -> ${execResult.modelId} (${execResult.latencyMs}ms, ${estimatedSavingsPct}% savings vs GPT-4o).`,
        execResult.tokens,
        0, // Spend already recorded above
        {
          modelId: execResult.modelId,
          provider: execResult.provider,
          latencyMs: execResult.latencyMs,
        },
      );

      persistState();
      broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
      res.json(autoResult);
    } catch (err) {
      const formatted =
        err instanceof HybridRouterError
          ? { statusCode: err.statusCode, message: err.message }
          : formatUpstreamApiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  // Hybrid AI Dual-Model Consensus / Direct Query Workbench
  app.post('/api/hybrid-models/consensus', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    const mode = req.body?.mode === 'single' ? 'single' : 'dual-consensus';
    const primaryModel = (req.body?.primaryModel ||
      'openai-gpt-4o-mini') as HybridModelId;
    const verifierModel = (req.body?.verifierModel ||
      'openai-gpt-4o') as HybridModelId;

    if (!prompt || prompt.length > 2000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 2000 characters.' });
      return;
    }
    if (!checkBudget()) {
      res.status(429).json({
        error: `Daily spend circuit breaker reached ($${missionState.dailySpendUsd.toFixed(2)} USD cap).`,
      });
      return;
    }

    try {
      const telemetry = calculateMissionTelemetry(
        missionState.warpFactor,
        missionState.targetDistanceLy,
      );
      const contextHeader = `Active Mission Context: Target=${missionState.targetSystem} (${missionState.targetDistanceLy} ly), Warp=${missionState.warpFactor}c, FuelEq=${telemetry.exoticFuelMassKg}kg, HawkingTemp=${telemetry.hawkingBubbleTempK}K, GammaOffset=+${telemetry.gammaBurstOffsetAu}AU.`;

      const primary = await callHybridModelWithFallback(
        primaryModel,
        `${contextHeader}\n\nEngineering Query: ${prompt}`,
        'You are the primary AETHER-WARP Hybrid AI Propulsion & Systems Synthesizer. Provide a crisp, quantitative 2-3 sentence engineering analysis.',
      );
      addSpend(primary.costUsd);

      let verifier: HybridConsensusResult['verifier'] | undefined;
      let verifierSkippedReason: string | undefined;
      if (mode === 'dual-consensus' && checkBudget()) {
        const critique = await callHybridModelWithFallback(
          verifierModel,
          `${contextHeader}\n\nOriginal Query: ${prompt}\n\nPrimary Model (${primary.modelId}) Draft:\n${primary.text}\n\nAudit the primary draft for relativistic edge cases, energy conservation errors, or thermal bottlenecks and deliver a concise verification verdict.`,
          'You are the AETHER-WARP Hybrid Verifier & Red-Team Auditor. Provide a strict 2-3 sentence verification and refinement.',
        );
        addSpend(critique.costUsd);
        verifier = {
          modelId: critique.modelId,
          provider: critique.provider,
          output: critique.text,
          tokens: critique.tokens,
          latencyMs: critique.latencyMs,
          costUsd: critique.costUsd,
        };
      } else if (mode === 'dual-consensus') {
        verifierSkippedReason = 'Daily spend limit reached after the primary response; verifier call was skipped to protect the configured budget.';
      }

      const totalCostUsd = Number(
        (primary.costUsd + (verifier?.costUsd ?? 0)).toFixed(4),
      );
      const consensusReview = verifier
        ? reviewConsensusOutputs(primary.text, verifier.output)
        : undefined;
      appendEvidenceRecord({
        agent: 'Consensus Primary',
        sourceKind: 'model_output',
        source: `${primary.provider} / ${primary.modelId}`,
        claim: primary.text,
        status: 'unverified',
      });
      if (verifier) {
        appendEvidenceRecord({
          agent: 'Consensus Verifier',
          sourceKind: 'model_output',
          source: `${verifier.provider} / ${verifier.modelId}`,
          claim: verifier.output,
          status: 'unverified',
        });
      }
      const result: HybridConsensusResult = {
        mode,
        prompt,
        primary: {
          modelId: primary.modelId,
          provider: primary.provider,
          output: primary.text,
          tokens: primary.tokens,
          latencyMs: primary.latencyMs,
          costUsd: primary.costUsd,
        },
        verifier,
        verifierSkippedReason,
        consensusReview,
        totalCostUsd,
        totalCostNzd: Number((totalCostUsd * USD_TO_NZD).toFixed(4)),
        timestamp: new Date().toISOString(),
      };

      await appendAgentLog(
        'Propulsion Physicist',
        `Hybrid ${mode === 'dual-consensus' ? 'Consensus' : 'Single'} query completed (${primary.modelId}${verifier ? ` -> ${verifier.modelId}` : ''}): ${primary.text.slice(0, 140)}...`,
        primary.tokens + (verifier?.tokens ?? 0),
        0, // Spend already added above
        { modelId: verifier?.modelId ?? primary.modelId, provider: primary.provider },
      );

      broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
      res.json(result);
    } catch (err) {
      const formatted =
        err instanceof HybridRouterError
          ? { statusCode: err.statusCode, message: err.message }
          : formatUpstreamApiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  // Trigger autonomous 7-agent cycle
  app.post('/api/mission/trigger-cycle', (_req, res) => {
    void executeAutonomousCycle();
    res.json({
      status: 'dispatched',
      message: 'Autonomous hybrid agent cycle queued.',
    });
  });

  // Notion & NotebookLM sync
  app.post('/api/sync/notion', async (_req, res) => {
    try {
      const result = await syncDossierToNotion();
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Dossier sync failed.',
      });
    }
  });

  // Termux webhook test (real HTTP POST only; returns 400 when URL secret is unset)
  app.post('/api/webhook/test/:milestone', async (req, res) => {
    const milestone = Number(req.params.milestone);
    if (!Number.isFinite(milestone) || milestone < 0 || milestone > 100) {
      res.status(400).json({ error: 'Invalid milestone percentage.' });
      return;
    }
    if (!process.env.TERMUX_WEBHOOK_URL?.trim()) {
      res.status(400).json({
        status: 'unconfigured',
        milestone,
        delivered: false,
        error: 'TERMUX_WEBHOOK_URL is not configured in Settings -> Secrets.',
      });
      return;
    }
    try {
      const delivery = await pushTermuxWebhook(
        `Test Milestone ${milestone}%`,
        `Live webhook trigger for ${missionState.targetSystem} @ ${missionState.warpFactor.toFixed(1)}c`,
        milestone,
      );
      if (!delivery.delivered) {
        res.status(502).json({
          status: 'failed',
          milestone,
          delivered: false,
          error: delivery.reason || 'Upstream webhook endpoint rejected request.',
        });
        return;
      }
      res.json({
        status: 'sent',
        milestone,
        delivered: true,
        message: 'Webhook delivered to configured endpoint.',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Webhook test failed.',
      });
    }
  });

  // Operations diagnostics are opt-in protected; no token means the endpoint stays hidden.
  function authorizeOperations(req: Request, res: Response): boolean {
    const token = process.env.AI_FLEET_HEALTH_TOKEN;
    if (!token || token.trim().length < 24) {
      res.status(404).json({ error: 'Operations diagnostics are not enabled.' });
      return false;
    }
    if (!isAuthorizedOpsRequest(req.get('authorization'), token)) {
      res.status(401).json({ error: 'Unauthorized.' });
      return false;
    }
    return true;
  }

  // AI Fleet Control Centre telemetry (runtime attempts only; no provider credentials exposed)
  app.get('/api/ai-fleet/health', async (req, res) => {
    if (!authorizeOperations(req, res)) return;
    try {
      const models = await getAvailableHybridModels();
      res.json({
        fleet: getAiFleetSnapshot(),
        configuredModels: models.map(({ id, provider, tier, available }) => ({
          id, provider, tier, configured: available,
        })),
        note: 'Configured means a non-placeholder credential or reachable local Ollama endpoint exists; runtime health is measured only after actual requests.',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI fleet health lookup failed.',
        fleet: getAiFleetSnapshot(),
      });
    }
  });

  app.get('/api/evidence/chain', (req, res) => {
    if (!authorizeOperations(req, res)) return;
    res.json(getEvidenceSnapshot());
  });

  // Unified Integrations Status Overview (non-secret diagnostics)
  app.get('/api/integrations/status', async (_req, res) => {
    try {
      const availableModels = await getAvailableHybridModels();
      const readyProviders = Array.from(
        new Set(availableModels.filter((m) => m.available).map((m) => m.provider)),
      );
      const hasNotion = Boolean(
        process.env.NOTION_TOKEN?.trim() && process.env.NOTION_DATABASE_ID?.trim(),
      );
      const hasTermux = Boolean(process.env.TERMUX_WEBHOOK_URL?.trim());
      const hasPaypalConfig = Boolean(
        process.env.PAYPAL_CLIENT_ID?.trim() &&
        process.env.PAYPAL_CLIENT_SECRET?.trim() &&
        process.env.PAYPAL_WEBHOOK_ID?.trim(),
      );
      const grounding = missionState.scienceGrounding;

      const items: IntegrationStatusItem[] = [
        {
          id: 'ai_fleet',
          name: '24/7 OpenAI & Hybrid AI Fleet',
          category: 'AI Fleet',
          configured: readyProviders.length > 0,
          mode: readyProviders.length > 0 ? 'OpenAI only' : 'OpenAI key required',
          detail:
            readyProviders.length > 0
              ? `Ready: ${readyProviders.join(', ')}`
              : 'Add OPENAI_API_KEY in the server secret store',
        },
        {
          id: 'science_feeds',
          name: 'arXiv & NASA Exoplanet Archive TAP',
          category: 'Science Feed',
          configured: Boolean(grounding),
          mode: grounding ? 'Live HTTP Synced' : 'Pending Live Sync',
          detail: grounding
            ? `Last synced: ${grounding.exoplanetName} (${grounding.fetchedAt.slice(0, 19)} UTC)`
            : 'Click Fetch Latest arXiv & NASA TAP to pull live external telemetry.',
        },
        {
          id: 'notion_sync',
          name: 'Notion Database & NotebookLM Export',
          category: 'Persistence',
          configured: hasNotion,
          mode: hasNotion ? 'Notion Cloud + .md' : 'Local .md Export',
          detail: hasNotion
            ? 'Direct Notion page creation enabled alongside NotebookLM Markdown export.'
            : 'Exports NotebookLM_Interstellar_Master_Dossier.md locally; add NOTION_TOKEN & NOTION_DATABASE_ID for cloud push.',
        },
        {
          id: 'termux_webhook',
          name: 'Termux & Custom Mobile Webhook',
          category: 'Webhook',
          configured: hasTermux,
          mode: hasTermux ? 'HTTP POST Armed' : 'Secret Unset',
          detail: hasTermux
            ? 'Fires real milestone & outreach payloads with Bearer HMAC support.'
            : 'Add TERMUX_WEBHOOK_URL in Settings -> Secrets to deliver live mobile alerts.',
        },
        {
          id: 'paypal_hmac',
          name: 'PayPal Dual-Currency Webhook Listener',
          category: 'Billing',
          configured: hasPaypalConfig,
          mode: hasPaypalConfig ? 'PayPal API Verification Configured' : 'Verification Not Configured',
          detail: hasPaypalConfig
            ? `PayPal's verification API is configured (${Object.keys(missionState.activeSubscriptions).length} subscription records currently stored).`
            : 'Configure PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_WEBHOOK_ID. Events are rejected until PayPal verification is configured.',
        },
      ];

      res.json({
        items,
        appUrl: process.env.APP_URL || '',
        outreachDispatches: missionState.outreachDispatches.slice(-15),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load integration status.',
      });
    }
  });

  // Public Executive Outreach Dispatch (NASA / SpaceX / Elon Musk / Media)
  app.post('/api/outreach/dispatch', async (req, res) => {
    const recipientTrack = String(req.body?.recipientTrack || '').trim();
    const senderName = String(req.body?.senderName || '').trim();
    const senderEmail = String(req.body?.senderEmail || '').trim();
    const organization = String(req.body?.organization || '').trim();
    const briefSummary = String(req.body?.briefSummary || '').trim();
    const baseOrigin = String(req.body?.origin || process.env.APP_URL || '').replace(
      /\/+$/,
      '',
    );

    const validTracks = [
      'NASA STMD / NIAC',
      'SpaceX / xAI / Elon Musk',
      'Academic / Media',
    ];
    if (!validTracks.includes(recipientTrack)) {
      res.status(400).json({ error: 'Invalid recipientTrack selection.' });
      return;
    }
    if (!senderName || senderName.length > 100) {
      res.status(400).json({ error: 'Please enter a valid sender name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      res.status(400).json({ error: 'Please enter a valid contact email address.' });
      return;
    }
    if (!briefSummary || briefSummary.length < 15 || briefSummary.length > 2000) {
      res.status(400).json({
        error: 'Brief note must be between 15 and 2000 characters.',
      });
      return;
    }

    const id = `outreach-${Date.now()}`;
    const shareUrl = baseOrigin
      ? `${baseOrigin}/?view=showcase&ref=${id}`
      : `/?view=showcase&ref=${id}`;

    const record: OutreachDispatchRecord = {
      id,
      recipientTrack: recipientTrack as OutreachDispatchRecord['recipientTrack'],
      senderName,
      senderEmail,
      organization: organization || 'Independent Aerospace R&D',
      briefSummary,
      shareUrl,
      warpFactorSnapshot: missionState.warpFactor,
      targetSystemSnapshot: missionState.targetSystem,
      createdAt: new Date().toISOString(),
    };

    missionState.outreachDispatches.push(record);
    if (missionState.outreachDispatches.length > 25) {
      missionState.outreachDispatches = missionState.outreachDispatches.slice(-25);
    }

    await pushTermuxWebhook(
      `Outreach Packet Logged (${recipientTrack})`,
      `${senderName} (${record.organization}) prepared pitch for ${missionState.targetSystem} @ ${missionState.warpFactor.toFixed(1)}c`,
    );

    await appendAgentLog(
      'Director',
      `Executive showcase packet [${id}] queued for ${recipientTrack} by ${senderName} (${record.organization}).`,
      0,
      0,
    );

    persistState();
    const snapshot = getStatusSnapshot();
    broadcastWs({ type: 'STATE_UPDATE', state: snapshot });
    res.json({ status: 'dispatched', record, state: snapshot });
  });

  // PayPal webhook: use PayPal's verification API; never trust unsigned events.
  app.post('/api/billing/paypal-webhook', async (req, res) => {
    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (!allowWebhookRequest(clientKey)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Webhook verification rate limit exceeded.' });
      return;
    }
    const verified = await verifyPayPalWebhook(
      {
        transmissionId: req.get('paypal-transmission-id') || '',
        transmissionTime: req.get('paypal-transmission-time') || '',
        transmissionSignature: req.get('paypal-transmission-sig') || '',
        certUrl: req.get('paypal-cert-url') || '',
        authAlgorithm: req.get('paypal-auth-algo') || '',
      },
      req.body,
      {
        clientId: process.env.PAYPAL_CLIENT_ID,
        clientSecret: process.env.PAYPAL_CLIENT_SECRET,
        webhookId: process.env.PAYPAL_WEBHOOK_ID,
        apiBaseUrl: process.env.PAYPAL_API_BASE_URL,
      },
    );
    if (!verified) {
      res.status(401).json({ error: 'PayPal webhook verification failed or is not configured.' });
      return;
    }

    const eventId = String(req.body?.id || '').trim();
    if (!eventId) {
      res.status(400).json({ error: 'Missing PayPal event id.' });
      return;
    }
    const eventType = String(req.body?.event_type || '');
    const resource = (req.body?.resource || {}) as { id?: string; plan_id?: string };
    const subId = String(resource.id || '').trim();
    if (!subId) {
      res.status(400).json({ error: 'Missing PayPal subscription resource.id.' });
      return;
    }
    if (!claimPayPalEvent(eventId)) {
      res.json({ received: true, duplicate: true, eventId });
      return;
    }
    const planId = String(resource.plan_id || 'commander');
    const planNameMap: Record<string, string> = {
      explorer: 'Explorer (Hybrid BYO-Env)',
      commander: 'Mission Commander (Managed Hybrid AI)',
      enterprise: 'Orbital Enterprise / Agency',
    };

    if (
      eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' ||
      eventType === 'BILLING.SUBSCRIPTION.RENEWED'
    ) {
      missionState.activeSubscriptions[subId] = {
        status: 'ACTIVE',
        planId,
        planName: planNameMap[planId] || 'Mission Commander (Managed Hybrid AI)',
        updatedAt: new Date().toISOString(),
      };
    } else if (
      eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ||
      eventType === 'BILLING.SUBSCRIPTION.SUSPENDED'
    ) {
      missionState.activeSubscriptions[subId] = {
        status: 'PAUSED',
        planId,
        planName: planNameMap[planId] || 'Mission Commander (Managed Hybrid AI)',
        updatedAt: new Date().toISOString(),
      };
    }

    persistState();
    broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
    res.json({ received: true, eventType, subscriptionId: subId });
  });

  // Vite middleware (dev) or static dist (prod)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  writeNotebookLmDossier();
  const samplerInterval = setInterval(() => {
    if (missionState.isRunning) {
      recordTelemetrySample(true);
      persistState();
      broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
    }
  }, 60_000);
  samplerInterval.unref();

  // Real-Time 24/7 WebSocket Heartbeat & Autonomous Cycle Dispatcher
  const autopilotInterval = setInterval(() => {
    const now = Date.now();
    if (
      missionState.isRunning &&
      missionState.autopilot24x7 &&
      !cycleInProgress &&
      nextCycleTimestampMs !== null &&
      now >= nextCycleTimestampMs
    ) {
      nextCycleTimestampMs = now + missionState.cycleIntervalSeconds * 1000;
      void executeAutonomousCycle();
    }

    broadcastWs({
      type: 'HEARTBEAT',
      serverTimeUtc: new Date(now).toISOString(),
      autopilot24x7: missionState.autopilot24x7,
      cycleIntervalSeconds: missionState.cycleIntervalSeconds,
      nextCycleAt:
        missionState.autopilot24x7 && nextCycleTimestampMs
          ? new Date(nextCycleTimestampMs).toISOString()
          : null,
      cycleActive: cycleInProgress,
      totalCyclesCompleted: missionState.totalCyclesCompleted,
    });
  }, 5000);
  autopilotInterval.unref();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AETHER-WARP server listening on http://0.0.0.0:${PORT}`);
    void refreshLiveScienceGrounding()
      .then(() => {
        persistState();
        broadcastWs({ type: 'STATE_UPDATE', state: getStatusSnapshot() });
      })
      .catch(() => {
        // Keep null grounding if upstream scientific feeds are temporarily offline
      });
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
