import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AGENT_ROLES, AgentLogEntry, AgentRole } from '../shared/warpTypes';
import { BarChart3 } from 'lucide-react';

interface AgentEfficiencyChartProps {
  agentLogs: AgentLogEntry[];
}

const SHORT_ROLE_NAMES: Record<AgentRole, string> = {
  'Mission Planner': 'Planner',
  Director: 'Director',
  'Propulsion Physicist': 'Physicist',
  'Red-Team Critic': 'Critic',
  'Naval CAD': 'CAD',
  'Exo-Suit BioMed': 'BioMed',
  'Astrophysics Nav': 'Nav',
  'Colony Robotics': 'Robotics',
  'Quantum Metrologist': 'Metrology',
  'Materials Scientist': 'Materials',
  'Flight Ops Surgeon': 'Surgeon',
  'Interstellar Diplomat': 'Diplomat',
  'Fleet Safety Officer': 'Safety',
  'Cryobiology Research': 'CryoBio',
  'Organ Preservation Engineer': 'OrgPres',
  'Rewarming Systems Engineer': 'Rewarm',
  'Radiation Biology Specialist': 'RadBio',
  'Life Support Reliability Engineer': 'LifeSupp',
  'Cryosleep Red-Team': 'CryoCrit',
  'Orbital Mechanics Specialist': 'Orbit',
  'Propulsion & Fuel Analyst': 'Fuel',
  'Spacecraft Systems Integrator': 'Systems',
  'CAD Manufacturing Engineer': 'CAD Mfg',
};

interface AgentMetricPoint {
  role: string;
  fullRole: string;
  tokens: number;
  costUsd: number;
  tokensPerCent: number;
}

interface CustomBarTooltipItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
  payload?: AgentMetricPoint;
}

function AgentEfficiencyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomBarTooltipItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg bg-[#0c1220] border border-slate-700 px-3 py-2 shadow-xl text-[11px] font-mono space-y-1">
      <div className="text-slate-200 font-semibold border-b border-slate-800 pb-1">
        {row.fullRole}
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-cyan-300">Token Usage</span>
        <span className="text-slate-100">{row.tokens.toLocaleString()} tok</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-emerald-300">Cost Efficiency</span>
        <span className="text-slate-100">
          {row.tokensPerCent.toLocaleString()} tok / $0.01
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums text-slate-400">
        <span>Total Spend</span>
        <span>${row.costUsd.toFixed(4)} USD</span>
      </div>
    </div>
  );
}

export function AgentEfficiencyChart({ agentLogs }: AgentEfficiencyChartProps) {
  const { data, totalTokens, totalCostUsd } = useMemo(() => {
    const totals = new Map<AgentRole, { tokens: number; costUsd: number }>();
    for (const role of AGENT_ROLES) {
      totals.set(role, { tokens: 0, costUsd: 0 });
    }

    for (const entry of agentLogs) {
      const matchedRole = AGENT_ROLES.find((r) => r === entry.agent);
      if (!matchedRole) continue;
      const prev = totals.get(matchedRole)!;
      prev.tokens += Math.max(0, Number(entry.tokens || 0));
      prev.costUsd += Math.max(0, Number(entry.costUsd || 0));
    }

    let sumTok = 0;
    let sumCost = 0;
    const rows: AgentMetricPoint[] = AGENT_ROLES.map((role) => {
      const item = totals.get(role)!;
      sumTok += item.tokens;
      sumCost += item.costUsd;
      // Tokens per $0.01 USD spent (higher = better cost efficiency)
      const tokensPerCent =
        item.costUsd > 0 ? Math.round((item.tokens / item.costUsd) * 0.01) : 0;
      return {
        role: SHORT_ROLE_NAMES[role],
        fullRole: role,
        tokens: item.tokens,
        costUsd: Number(item.costUsd.toFixed(4)),
        tokensPerCent,
      };
    });

    return {
      data: rows,
      totalTokens: sumTok,
      totalCostUsd: sumCost,
    };
  }, [agentLogs]);

  return (
    <div className="p-3 rounded-xl bg-[#060913] border border-slate-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-xs font-semibold text-slate-200">
            Token Usage &amp; Cost Efficiency by Role
          </span>
        </div>
        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
          {totalTokens.toLocaleString()} tok · ${totalCostUsd.toFixed(4)}
        </span>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-cyan-300">■ Token Usage</span>
        <span className="text-emerald-300">■ Efficiency (tok / $0.01)</span>
      </div>

      <div className="w-full h-[185px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 2, left: -16, bottom: 2 }}>
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="role"
              tick={{ fill: '#94a3b8', fontSize: 9, fontFamily: 'JetBrains Mono' }}
              interval={0}
              axisLine={{ stroke: '#1e293b' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="tokens"
              tick={{ fill: '#22d3ee', fontSize: 9, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="eff"
              orientation="right"
              tick={{ fill: '#34d399', fontSize: 9, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<AgentEfficiencyTooltip />} />
            <Bar
              yAxisId="tokens"
              dataKey="tokens"
              name="Tokens"
              fill="#22d3ee"
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
            <Bar
              yAxisId="eff"
              dataKey="tokensPerCent"
              name="Efficiency"
              fill="#34d399"
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
