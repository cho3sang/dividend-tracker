import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { inputs, project } from "../lib/project";
import { abbreviated, money } from "../lib/format";
import { number } from "../lib/finance";

// Keep sliders useful for everyday amounts. Numeric fields accept larger scenarios.
const sliderLimits = { initial: 250000, contribution: 2000, target: 5000 };

function defaults(summary) {
  return {
    initial: Number((summary.value ?? 0).toFixed(2)),
    contribution: 250,
    yieldRate: Number(((summary.weightedYield ?? 0) * 100).toFixed(3)),
    dividendGrowth: 4,
    priceGrowth: 3,
    years: 20,
    target: 1000,
  };
}

function duration(month) {
  if (month === null) return "Beyond horizon";
  if (month === 0) return "Already met";
  return [month >= 12 && Math.floor(month / 12) + " yr", month % 12 && (month % 12) + " mo"]
    .filter(Boolean)
    .join(" ");
}

export default function Projections({ summary }) {
  const [fields, setFields] = useState(() => defaults(summary));
  const [drip, setDrip] = useState(true);
  const values = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, number(value)]));
  let withDrip, without, error;
  try {
    withDrip = project(values, true);
    without = project(values, false);
  } catch (problem) {
    error = problem.message;
  }
  const active = drip ? withDrip : without;
  const chart = error
    ? []
    : withDrip.series.map((row, index) => ({
        year: row.year,
        drip: row.annual,
        cash: without.series[index].annual,
      }));
  return (
    <div className="simulation">
      <section className="panel controls">
        <div className="panel-heading">
          <h2>Assumptions ({summary.base})</h2>
          <button className="text-link" onClick={() => setFields(defaults(summary))}>
            Reset inputs
          </button>
        </div>
        {inputs.map(([key, title, unit, min, max, step]) => {
          const change = (e) => setFields({ ...fields, [key]: e.target.value });
          return (
            <div className="slider" key={key}>
              <label>
                {title}
                <span>
                  <input
                    type="number"
                    step={key === "years" ? 1 : "any"}
                    min={min}
                    max={max}
                    value={fields[key]}
                    onChange={change}
                    aria-label={title}
                  />
                  {unit}
                </span>
              </label>
              <input
                aria-label={title + " slider"}
                type="range"
                min={min}
                max={Math.min(max, Math.max(sliderLimits[key] ?? max, values[key] ?? min))}
                value={values[key] ?? min}
                step={step}
                onChange={change}
              />
            </div>
          );
        })}
        <label className="flex gap-2">
          <input type="checkbox" checked={drip} onChange={(e) => setDrip(e.target.checked)} />
          Reinvest dividends (DRIP)
        </label>
      </section>
      <section className="projection-results">
        <h2>Hypothetical scenario · {drip ? "With DRIP" : "Without DRIP"}</h2>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <>
            <dl className="projection-metrics">
              {[
                ["Portfolio value", money(active.value)],
                ["Annual dividends", money(active.annual)],
                ["Monthly average", money(active.monthly)],
                ["Total contributions", money(active.contributions)],
                ["Reinvested dividends", money(active.reinvested)],
                ["Time to target", duration(active.reached)],
              ].map(([title, value]) => (
                <div className="panel" key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="panel chart-panel">
              <h2>Projected annual income ({summary.base})</h2>
              <div className="line-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart} margin={{ left: 0, right: 12, top: 14 }}>
                    <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
                    <XAxis
                      dataKey="year"
                      tickFormatter={(y) => "Y" + y}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "var(--muted)", fontSize: 12 }}
                    />
                    <YAxis
                      tickFormatter={abbreviated}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "var(--muted)", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={money}
                      labelFormatter={(year) => "Year " + year}
                      contentStyle={{ background: "var(--panel)", borderColor: "var(--line)", borderRadius: 8 }}
                    />
                    <Legend />
                    <Line
                      dataKey="drip"
                      name="With DRIP"
                      dot={false}
                      stroke="var(--accent)"
                      strokeWidth={3}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="cash"
                      name="Without DRIP"
                      dot={false}
                      stroke="#648be4"
                      strokeDasharray="6 4"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="muted">
                Year {values.years} income · {money(withDrip.annual)} with DRIP, {money(without.annual)}{" "}
                without. Cash withdrawn without DRIP totals {money(without.cash)}.
              </p>
            </div>
          </>
        )}
        <details className="panel">
          <summary>How this scenario works</summary>
          <p>
            Starting values use the displayed portfolio value and yield, or zero if unknown. Other inputs are
            adjustable assumptions. All amounts use {summary.base}.
          </p>
          <p>
            Each month, existing shares earn one twelfth of their annual dividend. Price and dividend per share
            grow at separate effective monthly rates. Contributions and reinvested payouts buy fractional shares
            at month end.
          </p>
          <p>
            Portfolio value excludes withdrawn cash. Contributions include the initial investment. Income is the
            end-of-period annual rate, before taxes and fees. Time to target is the first month at or above the
            target average. Future returns are uncertain.
          </p>
        </details>
      </section>
    </div>
  );
}
