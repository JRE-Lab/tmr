import { describe, it, expect } from "vitest";
import { pmmsRate } from "../../src/loan/rates";

describe("pmmsRate (monthly PMMS lookup)", () => {
  it("returns a pandemic-low rate for a 2021 origination month", () => {
    const r = pmmsRate("2021-01-15")!;
    expect(r).toBeGreaterThan(2.5);
    expect(r).toBeLessThan(3.2);
  });

  it("returns a high rate for a late-2022 origination month", () => {
    expect(pmmsRate("2022-10-10")!).toBeGreaterThan(6.0);
  });

  it("distinguishes months within a fast-moving year (2022 ramp)", () => {
    expect(pmmsRate("2022-10-01")!).toBeGreaterThan(pmmsRate("2022-01-01")!);
  });

  it("falls back to a yearly average for older years without monthly data", () => {
    const r = pmmsRate("2005-06-01");
    expect(r).toBeDefined();
    expect(r!).toBeGreaterThan(5);
    expect(r!).toBeLessThan(7);
  });

  it("returns undefined for a missing or unparseable date", () => {
    expect(pmmsRate(undefined)).toBeUndefined();
    expect(pmmsRate("not-a-date")).toBeUndefined();
  });
});
