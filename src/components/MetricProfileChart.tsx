import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricRadialPoint } from '../shared/warpTypes';
import { Waves } from 'lucide-react';

interface MetricProfileChartProps {
  profile: MetricRadialPoint[];
  warpSpeed: number;
}

interface TooltipItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function RadialTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: number;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg bg-[#0c1220] border border-slate-700 px-3 py-2 shadow-xl text-[11px] font-mono space-y-1">
      <div className="text-slate-400 border-b border-slate-800 pb-1">
        Radial Shell r = {label}m
      </div>
      {payload.map((item) => (
        <div
          key={String(item.dataKey)}
          className="flex items-center justify-between gap-4 tabular-nums"
        >
          <span style={{ color: item.color }}>{item.name}</span>
          <span className="text-slate-100 font-semibold">
            {Number(item.value ?? 0).toFixed(4)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MetricProfileChart({
  profile,
  warpSpeed,
}: MetricProfileChartProps) {
  return (
    <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Waves className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-xs font-semibold text-slate-200">
            Alcubierre-Lentz Radial Metric &amp; Energy Gradient (0m – 100m)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-mono">
          <span className="text-cyan-300">● Shift f(r)</span>
          <span className="text-amber-300">● Wall Gradient |df/dr|</span>
          <span className="text-slate-400 tabular-nums">@ {warpSpeed.toFixed(1)}c</span>
        </div>
      </div>

      <div className="w-full h-[145px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={profile}
            margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
          >
            <defs>
              <linearGradient id="shiftFactorGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="energyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="radiusM"
              tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickFormatter={(val: number) => `${val}m`}
              axisLine={{ stroke: '#1e293b' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="shift"
              domain={[0, 1.05]}
              tick={{ fill: '#22d3ee', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="grad"
              orientation="right"
              domain={[0, 'auto']}
              tick={{ fill: '#fbbf24', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<RadialTooltip />} />
            <Area
              yAxisId="shift"
              type="monotone"
              dataKey="shiftFactor"
              name="Shift f(r)"
              stroke="#22d3ee"
              strokeWidth={2}
              fill="url(#shiftFactorGrad)"
              isAnimationActive={false}
            />
            <Area
              yAxisId="grad"
              type="monotone"
              dataKey="energyGradient"
              name="Energy Gradient"
              stroke="#fbbf24"
              strokeWidth={2}
              fill="url(#energyGrad)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
