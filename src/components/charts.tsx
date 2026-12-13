"use client";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  ReferenceLine,
} from "recharts";
const tooltip = {
  background: "#1a211e",
  border: "1px solid #364137",
  borderRadius: 10,
  color: "#f5f3e9",
  fontSize: 12,
};
export function HistoryChart({
  data,
  keys = ["raw", "weighted"],
  height = 240,
}: {
  data: Record<string, unknown>[];
  keys?: string[];
  height?: number;
}) {
  if (!data.length)
    return (
      <div className="chart-empty" style={{ height }}>
        Historical points appear after the first snapshots.
      </div>
    );
  return (
    <div style={{ width: "100%", height, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 12, right: 12, left: -20, bottom: 0 }}
        >
          <defs>
            <linearGradient id="chart-lime" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d8ff62" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#d8ff62" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#26302a" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: "#87958b", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "#87958b", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltip} />
          {keys.map((key, i) => (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              stroke={i === 0 && keys.length > 1 ? "#77877e" : "#d8ff62"}
              strokeWidth={2}
              fill={i === keys.length - 1 ? "url(#chart-lime)" : "transparent"}
              isAnimationActive={false}
              dot={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function CalibrationChart({
  data,
}: {
  data: { bucket: string; samples: number; hitRate: number | null }[];
}) {
  if (!data.some((d) => d.samples))
    return (
      <div className="chart-empty">No matured out-of-sample calls yet.</div>
    );
  return (
    <div style={{ height: 250, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -20, right: 10 }}>
          <CartesianGrid stroke="#26302a" vertical={false} />
          <XAxis
            dataKey="bucket"
            tick={{ fill: "#87958b", fontSize: 11 }}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "#87958b", fontSize: 11 }}
            axisLine={false}
          />
          <Tooltip contentStyle={tooltip} />
          <ReferenceLine y={50} stroke="#657568" strokeDasharray="4 4" />
          <Bar
            dataKey="hitRate"
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={i === 4 ? "#d8ff62" : "#536844"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
