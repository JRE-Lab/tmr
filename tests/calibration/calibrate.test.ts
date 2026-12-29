import { describe, it, expect } from "vitest";
import { calibrate, outcomeToConversion, MIN_RESOLVED_LABELS } from "../../src/calibration/calibrate";

// label = { traditional, creative, outcome status }
const L = (traditional: number, creative: number, outcome: string) => ({ traditional, creative, outcome });

describe("outcomeToConversion", () => {
  it("treats listed/closed as positive, dead as negative, contacted/none as unresolved", () => {
    expect(outcomeToConversion("listed")).toBe("positive");
    expect(outcomeToConversion("closed")).toBe("positive");
    expect(outcomeToConversion("dead")).toBe("negative");
    expect(outcomeToConversion("contacted")).toBe("unresolved");
    expect(outcomeToConversion("none")).toBe("unresolved");
    expect(outcomeToConversion(null)).toBe("unresolved");
  });
});

describe("calibrate", () => {
  it("reports insufficient when too few resolved labels exist", () => {
    const r = calibrate([L(90, 0, "listed"), L(20, 0, "contacted")]);
    expect(r.ready).toBe(false);
    expect(r.resolved).toBe(1); // only the 'listed' is resolved
    expect(r.minRequired).toBe(MIN_RESOLVED_LABELS);
  });

  it("computes base rate and per-band lift once enough labels exist", () => {
    // 20 resolved: hot band converts much better than cold -> lift > 1 for hot
    const hot = Array.from({ length: 10 }, (_, i) => L(85, 0, i < 8 ? "listed" : "dead")); // 80% convert
    const cold = Array.from({ length: 10 }, (_, i) => L(20, 0, i < 2 ? "listed" : "dead")); // 20% convert
    const r = calibrate([...hot, ...cold]);
    expect(r.ready).toBe(true);
    expect(r.resolved).toBe(20);
    expect(r.baseRate).toBeCloseTo(0.5, 5); // 10 of 20 converted
    const hotBand = r.traditionalBands.find((b) => b.band === "hot")!;
    const coldBand = r.traditionalBands.find((b) => b.band === "cold")!;
    expect(hotBand.conversionRate).toBeCloseTo(0.8, 5);
    expect(hotBand.lift).toBeGreaterThan(1); // hot leads convert above base — the score works
    expect(coldBand.lift).toBeLessThan(1);
  });

  it("excludes unresolved labels from the rates", () => {
    const r = calibrate([L(85, 0, "listed"), L(85, 0, "contacted"), L(85, 0, "none")]);
    expect(r.resolved).toBe(1);
  });
});
