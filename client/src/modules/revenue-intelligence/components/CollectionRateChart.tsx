import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CollectionMetrics, CollectionRatePoint } from "../types";
import { formatConverted } from "../../../shared/utils/formatCurrency";

interface Props {
  dark: boolean;
  points: CollectionRatePoint[];
  overall: CollectionMetrics;
  sourceCurrency: string;
  displayCurrency: string;
}

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "2-digit", timeZone: "UTC" });

interface Row {
  label: string;
  collection: number | null;
  onTime: number | null;
  point: CollectionRatePoint;
}

/**
 * Collection rate and on-time rate per month, grouped by the month money
 * fell due: "of what was due in March, how much have we collected, and how
 * much arrived on time?". Months where nothing fell due are gaps.
 */
export default function CollectionRateChart({ dark, points, overall, sourceCurrency, displayCurrency }: Props) {
  const fmt = (n: number) => formatConverted(n, sourceCurrency, displayCurrency);
  const rows: Row[] = points.map((p) => ({
    label: monthLabel(p.month),
    collection: p.collectionRate === null ? null : Math.round(p.collectionRate * 1000) / 10,
    onTime: p.onTimeRate === null ? null : Math.round(p.onTimeRate * 1000) / 10,
    point: p,
  }));
  const hasData = points.some((p) => p.collectionRate !== null);

  const cardBg = dark ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-500" : "text-slate-400";
  const strong = dark ? "text-slate-200" : "text-slate-800";
  const axisColor = dark ? "#475569" : "#94a3b8";

  const renderTooltip = ({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) => {
    if (!active || !payload?.length) return null;
    const { label, point } = payload[0].payload as Row;
    if (point.collectionRate === null) return null;
    return (
      <div className={`rounded-xl p-3 shadow-xl border text-xs ${dark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"}`}>
        <p className={`font-semibold mb-1.5 ${dark ? "text-slate-300" : "text-slate-700"}`}>Due in {label}: {fmt(point.dueAmount)}</p>
        <p className="text-emerald-500">Collected {fmt(point.collected)} ({pct(point.collectionRate)})</p>
        <p className="text-sky-500">On time {fmt(point.collectedOnTime)} ({pct(point.onTimeRate)})</p>
      </div>
    );
  };

  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${cardBg}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className={`text-sm font-semibold ${strong}`}>Collection Rate</h3>
          <p className={`text-xs mt-0.5 ${muted}`}>Share of money collected, by the month it fell due</p>
        </div>
        <div className="flex gap-4 text-right shrink-0">
          <div>
            <p className="text-lg font-bold text-emerald-500">{pct(overall.collectionRate)}</p>
            <p className={`text-[11px] ${muted}`}>collected</p>
          </div>
          <div>
            <p className="text-lg font-bold text-sky-500">{pct(overall.onTimeRate)}</p>
            <p className={`text-[11px] ${muted}`}>on time</p>
          </div>
        </div>
      </div>

      {!hasData ? (
        <div className={`h-[200px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed ${dark ? "border-slate-800" : "border-slate-200"}`}>
          <p className={`text-sm font-medium ${dark ? "text-slate-300" : "text-slate-600"}`}>Nothing has fallen due yet</p>
          <p className={`text-xs mt-1 max-w-xs ${muted}`}>Once an invoice passes its due date, you'll see how much was collected and how much arrived on time.</p>
        </div>
      ) : (
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={dark ? "#1e2430" : "#f1f5f9"} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fill: axisColor, fontSize: 10 }} tickLine={false} axisLine={false} width={40} tickFormatter={(v) => `${v}%`} />
              <ReferenceLine y={100} stroke={dark ? "#334155" : "#e2e8f0"} />
              <Tooltip content={renderTooltip} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="collection" name="Collected" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
              <Line type="monotone" dataKey="onTime" name="Paid on time" stroke="#0ea5e9" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3 }} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
