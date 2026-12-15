import { useState } from "react";
import { number } from "../lib/finance";
import { stamp } from "../lib/format";
import { remember } from "../lib/storage";
import { quotesEnabled } from "../services/quotes";
import { ModeSelect, Select } from "./Navigation";

export default function Settings({ portfolio, mode, open, base, changeBase, dark, changeTheme, changeMode }) {
  const demo = mode === "demo";
  const [error, setError] = useState("");
  function save(event) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("rate");
    const rate = number(raw);
    if (raw && (!rate || rate <= 0 || rate > 100 || rate < 0.01)) {
      setError("Enter 0.01 to 100 CAD per USD, or leave blank.");
      return;
    }
    setError("");
    const updated = rate ? new Date().toISOString() : "";
    const saved = remember("fx", JSON.stringify({ rate, updated }));
    portfolio.setFx({ rate, updated });
    portfolio.setNotice(
      !saved
        ? "This change is temporary. Browser storage is unavailable."
        : rate
          ? "Conversion rate updated."
          : "Separate currency totals enabled.",
    );
  }
  return (
    <div className="settings-grid">
      <section className="panel">
        <h2>Preferences</h2>
        <div className="setting">
          Portfolio
          <ModeSelect {...{ mode, changeMode }} />
        </div>
        <div className="setting">
          Display currency
          <Select value={base} label="Display currency" onChange={changeBase}>
            <option>CAD</option>
            <option>USD</option>
          </Select>
        </div>
        <div className="setting">
          Appearance
          <Select
            value={dark ? "Dark" : "Light"}
            label="Appearance"
            onChange={(v) => changeTheme(v === "Dark")}
          >
            <option>Light</option>
            <option>Dark</option>
          </Select>
        </div>
      </section>
      <section className="panel">
        <h2>Currency conversion</h2>
        {demo ? (
          <p>The demo uses a fixed illustrative rate of 1 USD = {portfolio.fx.rate} CAD.</p>
        ) : (
          <form onSubmit={save}>
            <label>
              Canadian dollars per US dollar
              <input
                type="number"
                name="rate"
                step="any"
                min="0.01"
                max="100"
                defaultValue={portfolio.fx.rate ?? ""}
              />
            </label>
            <p>Enter a rate for estimates, or leave blank to keep CAD and USD separate.</p>
            {error && <p role="alert">{error}</p>}
            <button className="btn primary">Save rate</button>
          </form>
        )}
        {portfolio.fx.rate && (
          <p>
            {demo ? "Sample snapshot" : "Rate entered"} · {stamp(portfolio.fx.updated)}
          </p>
        )}
      </section>
      <section className="panel">
        <h2>Portfolio data</h2>
        <p>Holdings live in this browser only. Export a CSV before switching devices or clearing site data.</p>
        <p>
          {demo
            ? "Sample changes stay separate from My Portfolio."
            : quotesEnabled
              ? "Flask lookup sends the requested symbol to the configured server."
              : "Manual quotes are available offline. Edit a position to update its price."}
        </p>
        <div className="buttons">
          <button className="btn" onClick={() => open("export")} disabled={!portfolio.rows.length}>
            Export CSV
          </button>
          <button
            className="btn remove"
            disabled={!demo && !portfolio.rows.length}
            onClick={() => open(demo ? "reset" : "clear")}
          >
            {demo ? "Reset demo portfolio" : "Clear my portfolio"}
          </button>
        </div>
      </section>
      <section className="panel">
        <h2>Income methodology</h2>
        <p>
          Annual dividends use shares × indicated annual payout per share, before tax. Monthly average divides
          this by twelve.
        </p>
        <p>
          Yield divides annual income by market value. Weights use the sum of available market values. Unknown
          rates are excluded from subtotals and prevent a portfolio yield.
        </p>
        <p>The monthly chart spreads income equally across specified payment months. Payouts can change.</p>
      </section>
    </div>
  );
}
