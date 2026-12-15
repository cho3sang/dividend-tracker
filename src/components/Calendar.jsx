import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DEMO_DATE } from "../data/demo";
import { distribution, months, total } from "../lib/finance";
import { calendarDays, issuerEvents, quarterlyEstimates } from "../lib/calendar";
import { money } from "../lib/format";
import { fetchHistory, quotesEnabled } from "../services/quotes";

function dateLabel(iso) {
  return new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Events({ items, demo }) {
  return (
    <ul className="event-list">
      {items.map((event) => (
        <li key={event.key}>
          <div>
            <b>
              {event.symbol} · {event.type}
            </b>
            <small>
              {dateLabel(event.date)} · {demo ? "Sample" : event.status}
            </small>
          </div>
          {event.amount !== null && (
            <div>
              {money(event.amount)} {event.currency}
              <small>per share</small>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function Calendar({ summary, demo }) {
  const today = demo
    ? DEMO_DATE.slice(0, 10)
    : new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" }).format(new Date());
  const anchor = new Date(today);
  const [cursor, setCursor] = useState(anchor);
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef();
  useEffect(() => () => controller.current?.abort(), []);
  const { rows, base } = summary;
  const linked = rows.filter((row) => row.source === "provider");
  const events = issuerEvents(rows, history, today);
  const year = cursor.getUTCFullYear(),
    month = cursor.getUTCMonth();
  const dates = calendarDays(year, month);
  const inMonth = events.filter((event) => dates.includes(event.date));
  const shown = selected ? inMonth.filter((event) => event.date === selected) : inMonth;
  const upcoming = events.filter((event) => event.type === "Payment" && event.date >= today);
  const schedule = distribution(rows);
  const projected = schedule[month];
  const quarters = quarterlyEstimates(schedule);
  const scheduled = rows.some((row) => row.income !== null && row.months.length);
  const omitted = rows.filter((row) => row.income === null || (row.income > 0 && !row.months.length)).length;
  const cycle = Array.from({ length: 12 }, (_, i) => schedule[(anchor.getUTCMonth() + i + 1) % 12])
    .filter((item) => item.entries.length)
    .slice(0, 3);

  function move(step) {
    setSelected("");
    setCursor(step === 0 ? anchor : new Date(Date.UTC(year, month + step, 1)));
  }
  async function loadHistory() {
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    const loaded = {};
    const missing = [];
    for (const row of linked) {
      if (request.signal.aborted) return;
      try {
        loaded[row.symbol] = await fetchHistory(row.symbol, request.signal);
      } catch {
        missing.push(row.symbol);
      }
    }
    if (!request.signal.aborted) {
      setHistory((previous) => ({ ...previous, ...loaded }));
      setError(missing.length ? "History unavailable for " + missing.join(", ") : "");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="calendar-layout">
        <section className="panel calendar">
          <div className="panel-heading">
            <h2>{cursor.toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
            <div className="buttons">
              <button className="btn" onClick={() => move(0)}>
                {demo ? "Sample month" : "Today"}
              </button>
              <button className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}>
                <ChevronLeft />
              </button>
              <button className="icon-btn" aria-label="Next month" onClick={() => move(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
          <div className="week">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <b key={day}>{day}</b>
            ))}
          </div>
          <div className="week">
            {dates.map((date, index) => {
              const entries = inMonth.filter((event) => event.date === date);
              const day = date && Number(date.slice(-2));
              if (!entries.length)
                return (
                  <div className="day" key={index}>
                    {day}
                  </div>
                );
              return (
                <button
                  className="day"
                  key={index}
                  aria-pressed={selected === date}
                  aria-label={date + " " + entries.map((event) => event.type + " " + event.symbol).join(", ")}
                  onClick={() => setSelected(selected === date ? "" : date)}
                >
                  {day}
                  {entries.slice(0, 2).map((event) => (
                    <span key={event.key} className={event.type === "Payment" ? "payment" : "ex-date"}>
                      {event.symbol}
                    </span>
                  ))}
                  {entries.length > 2 && <small>+{entries.length - 2}</small>}
                </button>
              );
            })}
          </div>
          <div className="event-key">
            <span className="payment">Payment</span>
            <span className="ex-date">Ex-dividend</span>
          </div>
          <p className="muted">
            {demo ? "Sample history through 15 December 2026." : "Dates reported by the provider."} These are
            issuer events. Personal cash receipts are unverified.
          </p>
          {!!linked.length && quotesEnabled && (
            <button className="btn mt-3" disabled={busy} onClick={loadHistory}>
              {busy ? "Loading history…" : "Load past year of ex-dates"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <div className="space-y-5">
          <section className="panel calendar">
            <h2>{months[month]} income estimate</h2>
            <p className="big-value">
              {money(scheduled ? projected.amount : null)} <small>{base}</small>
            </p>
            <ul className="event-list">
              {projected.entries.map((entry) => (
                <li key={entry.symbol}>
                  {entry.symbol}
                  <b>{money(entry.amount)}</b>
                </li>
              ))}
            </ul>
            {!projected.entries.length && <p className="muted">No scheduled estimates for this month.</p>}
            <p className="muted mt-3">
              Typical year at current shares. Each annual payout is divided equally across scheduled months.
              {omitted > 0 && ` ${omitted} holdings lack a schedule or amount.`}
            </p>
          </section>
          <section className="panel calendar">
            <h2>{selected ? dateLabel(selected) : "Issuer events"}</h2>
            {shown.length ? (
              <Events items={shown} demo={demo} />
            ) : (
              <p className="muted mt-3">No reported dates for this month.</p>
            )}
            {selected && (
              <button className="text-link mt-3" onClick={() => setSelected("")}>
                Show full month
              </button>
            )}
          </section>
        </div>
      </div>
      <div className="settings-grid">
        <section className="panel">
          <h2>Upcoming payments</h2>
          {upcoming.length ? (
            <Events items={upcoming} demo={demo} />
          ) : (
            <p>No upcoming payment dates confirmed.</p>
          )}
          {!!cycle.length && (
            <>
              <p>Next estimated months ({base})</p>
              <ul className="event-list">
                {cycle.map((row) => (
                  <li key={row.month}>
                    {row.month}
                    <b>{money(row.amount)}</b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="panel">
          <h2>Scheduled estimates ({base})</h2>
          <ul className="event-list">
            {quarters.map((value, i) => (
              <li key={i}>
                Q{i + 1}
                <b>{money(scheduled ? value : null)}</b>
              </li>
            ))}
            <li>
              Typical year<b>{money(scheduled ? total(quarters) : null)}</b>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
