import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TelemetryHistoryPoint } from '../shared/warpTypes';
import { Activity } from 'lucide-react';

interface WarpHistoryChartProps {
  history: TelemetryHistoryPoint[];
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function WarpHistoryTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg bg-[#0c1220] border border-slate-700 px-3 py-2 shadow-xl text-[11px] font-mono space-y-1">
      <div className="text-slate-400 border-b border-slate-800 pb-1">
        UTC {label}
      </div>
      {payload.map((item) => (
        <div
          key={String(item.dataKey)}
          className="flex items-center justify-between gap-4 tabular-nums"
        >
          <span style={{ color: item.color }}>{item.name}</span>
          <span className="text-slate-100 font-semibold">
            {item.dataKey === 'warpFactor'
              ? `${Number(item.value ?? 0).toFixed(1)}c`
              : `${Number(item.value ?? 0).toFixed(2)} K`}
          </span>
        </div>
      ))}
    </div>
  );
}

export function WarpHistoryChart({ history }: WarpHistoryChartProps) {
  const chartData = history.map((pt) => ({
    ...pt,
    shortTime: pt.timeLabel.slice(0, 5),
  }));

  return (
    <div className="p-3 rounded-lg bg-[#060913] border border-slate-800 space-y-2.5 sm:col-span-2 lg:col-span-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[11px] font-semibold text-slate-200">
            60m Warp vs. Hawking Trend
          </span>
        </div>
        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
          {chartData.length} sample{chartData.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-cyan-300">● Warp Velocity (c)</span>
        <span className="text-amber-300">● Hawking Temp (K)</span>
      </div>

      <div className="w-full h-[165px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
          >
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="timeLabel"
              tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickFormatter={(val: string) => val.slice(0, 5)}
              minTickGap={22}
              axisLine={{ stroke: '#1e293b' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="warp"
              domain={[0, 55]}
              tick={{ fill: '#22d3ee', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="temp"
              orientation="right"
              domain={[0, 'auto']}
              tick={{ fill: '#fbbf24', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<WarpHistoryTooltip />} />
            <Line
              yAxisId="warp"
              type="monotone"
              dataKey="warpFactor"
              name="Warp Velocity"
              stroke="#22d3ee"
              strokeWidth={2}
              dot={{ r: chartData.length <= 4 ? 3.5 : 2, fill: '#22d3ee' }}
              activeDot={{ r: 4.5 }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="temp"
              type="monotone"
              dataKey="hawkingBubbleTempK"
              name="Hawking Temp"
              stroke="#fbbf24"
              strokeWidth={2}
              dot={{ r: chartData.length <= 4 ? 3.5 : 2, fill: '#fbbf24' }}
              activeDot={{ r: 4.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-[10px] font-mono text-slate-500">
        Records live every 60s and whenever warp velocity or target star updates.
      </p>
    </div>
  );
}
