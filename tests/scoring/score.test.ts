import { describe, it, expect } from "vitest";
import { scoreLead, topSignals, TRADITIONAL_POINTS_PER_WEIGHT } from "../../src/scoring/score";
import type { Signal } from "../../src/types/lead";

const sig = (key: string, weight: number): Signal => ({ key, label: key, weight, evidence: "e" });

describe("scoreLead", () => {
  it("scores zero traditional with no signals", () => {
    expect(scoreLead({ signals: [], creativeScore: 0 })).toEqual({ traditional: 0, creative: 0 });
  });

  it("anchors a single unit-weight signal at 30 (continuity with the legacy linear scale)", () => {
    const r = scoreLead({ signals: [sig("a", 1.0)], creativeScore: 0 });
    expect(r.traditional).toBe(TRADITIONAL_POINTS_PER_WEIGHT);
  });

  it("saturates smoothly so strong leads keep ranking separation instead of all pinning at 100", () => {
    const t3 = scoreLead({ signals: [sig("a", 1), sig("b", 1), sig("c", 1)], creativeScore: 0 }).traditional;
    const t4 = scoreLead({ signals: [sig("a", 1), sig("b", 1), sig("c", 1), sig("d", 1)], creativeScore: 0 }).traditional;
    const t6 = scoreLead({ signals: ["a", "b", "c", "d", "e", "f"].map((k) => sig(k, 1)), creativeScore: 0 }).traditional;
    expect(t4).toBeGreaterThan(t3); // the legacy clamp pinned both 3 and 4 at 100 — no separation
    expect(t6).toBeGreaterThan(t4);
    expect(t6).toBeLessThan(100); // never pins for finite weight
  });

  it("stays within 0-100 even for extreme weight sums", () => {
    const huge = Array.from({ length: 20 }, (_, i) => sig(`s${i}`, 1));
    const t = scoreLead({ signals: huge, creativeScore: 0 }).traditional;
    expect(t).toBeLessThanOrEqual(100);
    expect(t).toBeGreaterThan(95);
  });

  it("passes the creative score through, clamped to 0-100", () => {
    expect(scoreLead({ signals: [], creativeScore: 80 }).creative).toBe(80);
    expect(scoreLead({ signals: [], creativeScore: 150 }).creative).toBe(100);
  });

  it("models golden handcuffs: weak traditional, strong creative", () => {
    // a low-rate owner has no distress signals but a high creative fit
    const r = scoreLead({ signals: [], creativeScore: 80 });
    expect(r.traditional).toBeLessThan(r.creative);
  });
});

describe("topSignals", () => {
  it("returns the highest-weight signal keys, descending", () => {
    const s = [sig("low", 0.4), sig("high", 1.0), sig("mid", 0.7)];
    expect(topSignals(s, 2)).toEqual(["high", "mid"]);
  });
  it("returns an empty list when there are no signals", () => {
    expect(topSignals([], 3)).toEqual([]);
  });
});
