"use client";
import { useId } from "react";
import { useReducedMotion } from "framer-motion";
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
  background: "var(--panel)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  boxShadow: "0 6px 20px #081b141a",
  color: "var(--ivory)",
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
  const reduced = useReducedMotion();
  const gradient = useId().replaceAll(":", "");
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
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--lime)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--lime)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--line)"
            strokeDasharray="3 5"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "var(--muted)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "var(--muted)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltip} />
          {keys.map((key, i) => (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              stroke={i === 0 && keys.length > 1 ? "#77877e" : "var(--lime)"}
              strokeWidth={2.5}
              fill={i === keys.length - 1 ? `url(#${gradient})` : "transparent"}
              isAnimationActive={!reduced}
              animationDuration={1100}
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
  const reduced = useReducedMotion();
  if (!data.some((d) => d.samples))
    return (
      <div className="chart-empty">No matured out-of-sample calls yet.</div>
    );
  return (
    <div style={{ height: 250, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -20, right: 10 }}>
          <CartesianGrid
            stroke="var(--line)"
            strokeDasharray="3 5"
            vertical={false}
          />
          <XAxis
            dataKey="bucket"
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
          />
          <Tooltip contentStyle={tooltip} />
          <ReferenceLine y={50} stroke="#657568" strokeDasharray="4 4" />
          <Bar
            dataKey="hitRate"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduced}
            animationDuration={1100}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={i === 4 ? "var(--lime)" : "#536844"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
