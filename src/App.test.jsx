// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

// Exercise the real storage and controls. Playwright covers SVG geometry in Chromium.
vi.mock("./components/OverviewCharts", () => ({ default: () => null }));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("hydrates the old portfolio twice in Strict Mode before any write", () => {
  const data = '[{"symbol":"ABC","shares":2.75,"dividendRate":null}]';
  localStorage.setItem("dividend-tracker-stocks", data);
  const write = vi.spyOn(Storage.prototype, "setItem");
  const view = render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  expect(screen.getByText("2.75")).toBeTruthy();
  view.unmount();
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  expect(screen.getByText("2.75")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  expect(localStorage.getItem("dividend-tracker-stocks")).toBe(data);
});

it("recalculates market value after editing a sample and keeps My Portfolio empty", async () => {
  const user = userEvent.setup();
  render(<App />);
  const value = screen.getByText("Market value").nextElementSibling;
  const original = value.textContent;
  await user.click(screen.getByRole("button", { name: "Edit RY.TO" }));
  const shares = screen.getByLabelText("Shares owned");
  await user.clear(shares);
  await user.type(shares, "25.5");
  await user.click(screen.getByText("Save changes"));
  expect(value.textContent).not.toBe(original);
  await user.selectOptions(screen.getByLabelText("Portfolio"), "personal");
  expect(screen.getByText("Your portfolio is empty")).toBeTruthy();
  expect(localStorage.getItem("dt:personal:1")).toBeNull();
});

it("lets a visitor recover with manual entry after a failed API lookup", async () => {
  const user = userEvent.setup();
  localStorage.setItem("dt:mode", "personal");
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("internal"));
  render(<App />);
  await user.click(screen.getByText("Add holding"));
  const modal = within(screen.getByRole("dialog"));
  await user.type(modal.getByLabelText("Ticker symbol"), "abc");
  await user.selectOptions(modal.getByLabelText("Quote source"), "provider");
  await user.click(modal.getByText("Add holding", { selector: "button" }));
  expect((await modal.findByRole("alert")).textContent).toContain("unavailable");
  await user.selectOptions(modal.getByLabelText("Quote source"), "manual");
  await user.selectOptions(modal.getByLabelText("Currency"), "CAD");
  await user.type(modal.getByLabelText("Current price"), "15");
  await user.click(modal.getByText("Add holding", { selector: "button" }));
  expect(screen.getByRole("status").textContent).toContain("ABC added");
  expect(screen.getByText("Market value").nextElementSibling.textContent).toContain("$15.00");
});

it("refreshes linked quotes in one request and keeps manual and failed rows intact", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/#holdings");
  const old = ["AAA", "BBB", "CCC"].map((symbol) => ({
    symbol,
    shares: 7,
    price: 18,
    dividendRate: 1,
    months: [4, 10],
    currency: "CAD",
    source: symbol === "CCC" ? "manual" : "provider",
  }));
  localStorage.setItem("dt:personal:1", JSON.stringify(old));
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      quotes: [
        {
          symbol: "AAA",
          name: "Fixture",
          updated: "2026-01-01T00:00:00Z",
          price: 24,
          dividendRate: 2,
          currency: "CAD",
          source: "yahoo",
        },
      ],
      errors: { BBB: { status: 504 } },
    }),
  );
  render(<App />);
  await user.click(screen.getByText("Refresh"));
  expect((await screen.findByRole("status")).textContent).toContain("Kept previous values for BBB");
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ symbols: ["AAA", "BBB"] });
  const rows = JSON.parse(localStorage.getItem("dt:personal:1"));
  expect(rows[0]).toMatchObject({ price: 24, dividendRate: 2, shares: 7, months: [4, 10] });
  expect(rows.slice(1)).toMatchObject(old.slice(1));
});

it("loads ex-dates on demand without converting an issuer event into a payment", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-15T12:00:00Z"));
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/#calendar");
  localStorage.setItem(
    "dt:personal:1",
    JSON.stringify([{ symbol: "ABC", shares: 10, currency: "USD", source: "provider", dividendRate: 2 }]),
  );
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      symbol: "ABC",
      history: [{ exDate: "2026-03-05", amount: 0.5 }],
    }),
  );
  render(<App />);
  const load = await screen.findByText("Load past year of ex-dates");
  expect(send).not.toHaveBeenCalled();
  await user.click(load);
  expect(await screen.findByText("ABC · Ex-dividend")).toBeTruthy();
  expect(screen.getByText(/Historical/)).toBeTruthy();
  expect(screen.queryByText("ABC · Payment")).toBeNull();
  expect(screen.getByText("No upcoming payment dates confirmed.")).toBeTruthy();
  expect(send.mock.calls[0][0]).toBe("/api/dividends/ABC/history");
});

it("warns when a browser quota failure leaves an edit in memory", async () => {
  const user = userEvent.setup();
  render(<App />);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  await user.click(screen.getByText("Add holding"));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add holding" }));
  expect(screen.getByRole("alert").textContent).toContain("temporary");
});
