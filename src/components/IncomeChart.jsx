import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Pie,
  PieChart,
  Cell,
} from "recharts";
import { distribution, total } from "../lib/finance";
import { abbreviated, money } from "../lib/format";

function PayoutTooltip({ active, payload, label, base }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="chart-tip">
      <strong>
        {label} · {money(row.amount)} {base}
      </strong>
      {row.entries?.map((entry) => (
        <div key={entry.symbol}>
          {entry.symbol} <span>{money(entry.amount)}</span>
        </div>
      ))}
    </div>
  );
}

export function ChartEmpty({ children }) {
  return <p className="chart-empty">{children}</p>;
}

export function IncomeChart({ summary }) {
  const [monthly, setMonthly] = useState(true);
  const { rows, base } = summary;
  const payments = distribution(rows);
  const byHolding = rows
    .filter((row) => row.income !== null)
    .map((row) => ({ month: row.symbol, amount: row.income }))
    .sort((a, b) => b.amount - a.amount);
  const data = monthly ? payments : byHolding;
  const unknown = rows.filter((row) => row.income > 0 && !row.months.length).length;
  const width = monthly ? 0 : data.length * 65;
  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <h2>Dividend income</h2>
        <div className="segmented">
          <button aria-pressed={monthly} onClick={() => setMonthly(true)}>
            Monthly
          </button>
          <button aria-pressed={!monthly} onClick={() => setMonthly(false)}>
            By holding
          </button>
        </div>
      </div>
      <p className="chart-caption">
        {monthly ? "Estimated monthly payouts" : "Estimated annual payouts"} ({base})
        {monthly && unknown > 0 && ` · ${unknown} unscheduled`}
      </p>
      {data.some((row) => row.amount > 0) ? (
        <div className="chart-scroll">
          <div className="bars" style={{ minWidth: width }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 10, right: 4, left: 0, bottom: 0 }} barCategoryGap="21%">
                <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  interval="preserveStartEnd"
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={54}
                  tickMargin={10}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  tickFormatter={abbreviated}
                />
                <Tooltip cursor={{ fill: "var(--hover)" }} content={<PayoutTooltip base={base} />} />
                <Bar
                  dataKey="amount"
                  name="Estimated income"
                  fill="var(--bar)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                  activeBar={{ fill: "var(--accent)" }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="sr-only">
            {data.map((row) => (
              <li key={row.month}>
                {row.month} {money(row.amount)} {base}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ChartEmpty>
          {monthly ? "Add a payment schedule to see monthly estimates." : "No positive dividend estimates yet."}
        </ChartEmpty>
      )}
    </section>
  );
}

const colours = ["#00966c", "#4a82e6", "#9171d9", "#f4ae42", "#31b7c4", "#abb8c8"];

export function AllocationChart({ summary }) {
  const [active, setActive] = useState(null);
  const priced = summary.rows.filter((row) => row.value > 0);
  const groups = priced.slice(0, 5);
  if (priced.length > 5) {
    const others = priced.slice(5);
    groups.push({
      symbol: "Other",
      value: total(others.map((row) => row.value)),
      weight: total(others.map((row) => row.weight)),
      name: others.map((row) => row.symbol).join(", "),
    });
  }
  const selected = groups[active];
  return (
    <section className="panel chart-panel">
      <h2>Portfolio allocation</h2>
      <p className="chart-caption">
        By market value ({summary.base}){summary.priced < summary.rows.length && " · priced positions only"}
      </p>
      {!groups.length ? (
        <ChartEmpty>Add prices to see portfolio weights.</ChartEmpty>
      ) : (
        <div className="allocation">
          <div className="donut">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={groups}
                  dataKey="value"
                  nameKey="symbol"
                  innerRadius="74%"
                  outerRadius="99%"
                  startAngle={90}
                  endAngle={-270}
                  stroke="var(--panel)"
                  strokeWidth={2}
                  onMouseEnter={(_, i) => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  isAnimationActive={false}
                >
                  {groups.map((row, i) => (
                    <Cell key={row.symbol} fill={colours[i]} opacity={!selected || active === i ? 1 : 0.5} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ payload }) =>
                    payload?.length ? (
                      <div className="chart-tip">
                        {payload[0].name} · {money(payload[0].value)} {summary.base}
                      </div>
                    ) : null
                  }
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="ring-text">
              {selected ? (
                <>
                  <strong className="focused-amount">{money(selected.value)}</strong>
                  {selected.symbol}
                </>
              ) : (
                <>
                  <strong>{summary.rows.length}</strong>
                  {summary.rows.length === 1 ? "Holding" : "Holdings"}
                </>
              )}
            </div>
          </div>
          <ul className="legend">
            {groups.map((row, i) => (
              <li key={row.symbol}>
                <button
                  title={row.name}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                >
                  <span style={{ background: colours[i] }} />
                  {row.symbol}
                  <b>{(row.weight * 100).toFixed(1)}%</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
