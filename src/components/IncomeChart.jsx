import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Keep currency formatting here so the chart tooltip stays easy to adjust later.
function formatCurrency(value) {
  if (!Number.isFinite(value)) {
    return "N/A";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

// This tooltip is separated from the page component so chart edits stay contained here.
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-emerald-100 bg-white px-4 py-3 shadow-lg">
      <p className="text-sm font-semibold text-slate-900">{label}</p>
      <p className="mt-1 text-sm text-slate-600">
        Estimated annual income:{" "}
        <span className="font-semibold text-emerald-700">
          {formatCurrency(payload[0].value)}
        </span>
      </p>
    </div>
  );
}

// The chart lives in its own file so Vite can lazy-load Recharts only when needed.
function IncomeChart({ chartData }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
        <defs>
          <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#cbd5e1" strokeDasharray="3 3" />
        <XAxis
          dataKey="symbol"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "#475569", fontSize: 12, fontWeight: 600 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
          tickFormatter={(value) => `$${value}`}
        />
        <Tooltip content={<ChartTooltip />} cursor={false} />
        <Bar dataKey="income" fill="url(#incomeGradient)" radius={[12, 12, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default IncomeChart;
