// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { firstMode, loadPortfolio, savedRate, savePortfolio } from "./storage";

beforeEach(() => localStorage.clear());

it("first opens the offline sample and persists demo changes in isolation", () => {
  expect(firstMode()).toBe("demo");
  const demo = loadPortfolio("demo");
  expect(demo.rows.length).toBe(10);
  savePortfolio("demo", demo, demo.rows.slice(1));
  expect(loadPortfolio("demo").rows).toHaveLength(9);
  expect(loadPortfolio("personal").rows).toEqual([]);
});

it("reads either old format without modifying it and preserves zero shares", () => {
  for (const key of ["stocks", "dividend-tracker-stocks"]) {
    localStorage.clear();
    const raw = JSON.stringify([{ symbol: "ry.to", shares: 0, dividendRate: "N/A" }]);
    localStorage.setItem(key, raw);
    expect(firstMode()).toBe("personal");
    const saved = loadPortfolio("personal");
    expect(saved.rows[0]).toMatchObject({ symbol: "RY.TO", shares: 0, dividendRate: null, currency: null });
    savePortfolio("personal", saved, []);
    expect(localStorage.getItem(key)).toBe(raw);
    expect(loadPortfolio("personal").rows).toEqual([]);
  }
});

it("requires a choice before using conflicting portfolios", () => {
  localStorage.setItem("stocks", '[{"symbol":"A","shares":1}]');
  localStorage.setItem("dividend-tracker-stocks", '[{"symbol":"A","shares":5}]');
  expect(loadPortfolio("personal").choices.map((list) => list[0].shares)).toEqual([5, 1]);
});

it("rejects an invalid or undated stored exchange rate", () => {
  const updated = "2026-01-01T00:00:00Z";
  for (const value of [{ rate: -1, updated }, { rate: 1.35 }, { rate: "1.35", updated }]) {
    localStorage.setItem("dt:fx", JSON.stringify(value));
    expect(savedRate().rate).toBeNull();
  }
  localStorage.setItem("dt:fx", JSON.stringify({ rate: 1.35, updated }));
  expect(savedRate()).toEqual({ rate: 1.35, updated });
});

it("protects damaged records and concurrent edits from being overwritten", () => {
  localStorage.setItem("stocks", "{");
  expect(loadPortfolio("personal").blocked).toBe(true);
  const firstTab = loadPortfolio("demo");
  savePortfolio("demo", firstTab, []);
  expect(savePortfolio("demo", firstTab, firstTab.rows).unsaved).toBe(true);
  expect(loadPortfolio("demo").rows).toEqual([]);
  expect(localStorage.getItem("stocks")).toBe("{");
});
