import { describe, it, expect } from "vitest";
import { monthlyPayment, remainingBalance } from "../../src/loan/amortize";

describe("amortization", () => {
  it("computes a 30-yr monthly payment", () => {
    expect(monthlyPayment(300_000, 3, 30)).toBeCloseTo(1264.81, 0); // 300k @ 3%
  });

  it("forward-amortizes the remaining balance partway through the term", () => {
    const b = remainingBalance(300_000, 3, 60, 30); // 5 years into a 30-yr @ 3%
    expect(b).toBeGreaterThan(260_000);
    expect(b).toBeLessThan(272_000);
  });

  it("returns full principal at payment 0 and ~0 at term end", () => {
    expect(remainingBalance(300_000, 3, 0, 30)).toBeCloseTo(300_000, 0);
    expect(remainingBalance(300_000, 3, 360, 30)).toBeLessThan(1);
  });

  it("amortizes a 0% loan linearly", () => {
    expect(remainingBalance(360_000, 0, 60, 30)).toBeCloseTo(300_000, 0); // 360k - 60*1000
  });
});
