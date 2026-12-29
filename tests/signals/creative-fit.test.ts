import { describe, it, expect } from "vitest";
import { creativeFit } from "../../src/signals/creative-fit";

describe("creativeFit", () => {
  it("flags seller-finance when free and clear", () => {
    const r = creativeFit({ hasOpenLien: false, loanType: "conventional", estimatedRate: undefined, equityPercent: 100 });
    expect(r.structures).toContain("seller_finance");
  });
  it("flags assumption for low-rate FHA/VA", () => {
    const r = creativeFit({ hasOpenLien: true, loanType: "fha", estimatedRate: 3.1, equityPercent: 20 });
    expect(r.structures).toContain("assumption");
  });
  it("flags subject-to for low-rate conventional with modest equity", () => {
    const r = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 2.9, equityPercent: 15 });
    expect(r.structures).toContain("subject_to");
  });
  it("returns no creative fit for high-rate, high-equity (a normal retail seller)", () => {
    const r = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 7.5, equityPercent: 80 });
    expect(r.structures).toHaveLength(0);
    expect(r.creativeScore).toBe(0);
  });
});

describe("creativeFit — rate-gap magnitude (continuous score)", () => {
  it("scores a bigger rate gap higher (continuous, not a flat 80)", () => {
    const big = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 2.9, equityPercent: 15, marketRate: 7 });
    const small = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 4.4, equityPercent: 15, marketRate: 7 });
    expect(big.creativeScore).toBeGreaterThan(small.creativeScore);
    expect(big.rateGap).toBeCloseTo(4.1, 5);
  });

  it("puts a deeply locked-in rate in the golden range (>=80)", () => {
    expect(creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 3.0, equityPercent: 15, marketRate: 7 }).creativeScore).toBeGreaterThanOrEqual(80);
  });

  it("scores free-and-clear (no rate to inherit) at the mid 'fits' level", () => {
    expect(creativeFit({ hasOpenLien: false, loanType: "conventional", estimatedRate: undefined, equityPercent: 100, marketRate: 7 }).creativeScore).toBe(50);
  });

  it("does NOT guess a lien structure when equity is unknown, but still scores the lock-in", () => {
    // Deterministic philosophy: unknown equity must not silently default to 0 and
    // route to subject_to. The low-rate lock-in opportunity is still real.
    const r = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 3.0, equityPercent: undefined, marketRate: 7 });
    expect(r.structures).not.toContain("subject_to");
    expect(r.structures).not.toContain("wrap");
    expect(r.creativeScore).toBeGreaterThan(0);
  });

  it("routes a low-rate, high-equity owner to wrap (not subject_to)", () => {
    const r = creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 3.0, equityPercent: 60, marketRate: 7 });
    expect(r.structures).toContain("wrap");
    expect(r.structures).not.toContain("subject_to");
  });

  it("defaults the market rate when not supplied", () => {
    expect(creativeFit({ hasOpenLien: true, loanType: "conventional", estimatedRate: 3.0, equityPercent: 15 }).creativeScore).toBeGreaterThan(50);
  });
});
