import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactMoney, formatMoney, formatMonth, formatShortMonth } from '@/lib/format';
import type { MonthPoint } from './months';

const TICK = { fill: 'var(--muted-foreground)', fontSize: 12 };

function MonthTooltip({ active, payload }: { active?: boolean; payload?: readonly unknown[] }) {
  const [item] = (payload ?? []) as { payload: MonthPoint }[];
  if (!active || !item) return null;
  const { month, consumedMinor } = item.payload;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-semibold tabular-nums">{formatMoney(consumedMinor)}</p>
      <p className="text-xs text-muted-foreground">{formatMonth(month)}</p>
    </div>
  );
}

/** Loaded apart: the chart library is only needed here. The page adds a table for screen readers. */
export default function MonthlyChart({ points }: { points: MonthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart
        data={points}
        margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        // It is hidden from screen readers, so it must not take the focus either.
        accessibilityLayer={false}
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="month"
          tickFormatter={formatShortMonth}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--border)' }}
          minTickGap={8}
        />
        <YAxis
          tickFormatter={formatCompactMoney}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width={64}
          tickCount={4}
        />
        <Tooltip content={MonthTooltip} cursor={{ fill: 'var(--muted)' }} />
        <Bar
          dataKey="consumedMinor"
          fill="var(--primary)"
          radius={[4, 4, 0, 0]}
          maxBarSize={24}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
