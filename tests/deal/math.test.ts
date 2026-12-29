import { describe, it, expect } from "vitest";
import { subjectToMath, sellerFinanceMath, wrapMath, assumptionMath } from "../../src/deal/math";

describe("subjectToMath", () => {
  it("computes equity gap and cash-to-seller", () => {
    const r = subjectToMath({ estimatedValue: 500_000, mortgageBalance: 380_000, offerPrice: 470_000 });
    expect(r.equityToCover).toBe(90_000);     // 470k offer - 380k balance
    expect(r.loanBalanceTakenOver).toBe(380_000);
    expect(r.discountToValue).toBeCloseTo(0.06, 5); // (500k-470k)/500k
  });
});

describe("sellerFinanceMath", () => {
  it("computes monthly P&I for a fully-amortizing note", () => {
    const r = sellerFinanceMath({ price: 400_000, downPayment: 40_000, rate: 7, termYears: 30 });
    expect(r.financedAmount).toBe(360_000);
    expect(Math.round(r.monthlyPayment)).toBe(2_395); // standard amortization
  });
  it("handles 0% rate without dividing by zero", () => {
    const r = sellerFinanceMath({ price: 120_000, downPayment: 0, rate: 0, termYears: 10 });
    expect(Math.round(r.monthlyPayment)).toBe(1_000);
  });
});

describe("wrapMath", () => {
  it("computes the wrap note, payments, and the rate spread that is the wrap's profit", () => {
    const r = wrapMath({ estimatedValue: 600_000, offerPrice: 570_000, downPayment: 57_000, mortgageBalance: 400_000, underlyingRate: 3.0, wrapRate: 7.0, termYears: 30 });
    expect(r.wrapNoteAmount).toBe(513_000); // 570k offer - 57k down
    expect(r.loanBalanceWrapped).toBe(400_000);
    expect(r.buyerMonthlyPayment).toBeGreaterThan(r.underlyingMonthlyPayment);
    expect(r.monthlyRateSpread).toBeCloseTo(r.buyerMonthlyPayment - r.underlyingMonthlyPayment, 2);
    expect(r.monthlyRateSpread).toBeGreaterThan(0); // 7% wrap over a 3% underlying => positive spread
    expect(r.discountToValue).toBeCloseTo(0.05, 5);
  });

  it("reports a negative spread honestly when the wrap rate is below the underlying", () => {
    const r = wrapMath({ estimatedValue: 600_000, offerPrice: 570_000, downPayment: 57_000, mortgageBalance: 400_000, underlyingRate: 7.0, wrapRate: 3.0, termYears: 30 });
    expect(r.monthlyRateSpread).toBeLessThan(0);
  });

  it("throws on a non-positive value or term", () => {
    expect(() => wrapMath({ estimatedValue: 0, offerPrice: 1, downPayment: 0, mortgageBalance: 1, underlyingRate: 3, wrapRate: 7, termYears: 30 })).toThrow(/value/i);
    expect(() => wrapMath({ estimatedValue: 1, offerPrice: 1, downPayment: 0, mortgageBalance: 1, underlyingRate: 3, wrapRate: 7, termYears: 0 })).toThrow(/term/i);
  });
});

describe("assumptionMath", () => {
  it("computes cash-to-assume and the inherited payment at the assumed low rate", () => {
    const r = assumptionMath({ estimatedValue: 500_000, offerPrice: 480_000, mortgageBalance: 300_000, loanRate: 2.75, termYears: 30 });
    expect(r.cashToAssume).toBe(180_000); // 480k offer - 300k assumed balance
    expect(r.assumedLoanBalance).toBe(300_000);
    expect(r.assumedRate).toBe(2.75);
    expect(r.assumedMonthlyPayment).toBeGreaterThan(0);
    expect(r.discountToValue).toBeCloseTo(0.04, 5);
  });

  it("reports a negative cash-to-assume honestly when the offer is below the assumed balance", () => {
    const r = assumptionMath({ estimatedValue: 400_000, offerPrice: 290_000, mortgageBalance: 300_000, loanRate: 3, termYears: 30 });
    expect(r.cashToAssume).toBe(-10_000);
  });

  it("throws on a non-positive value", () => {
    expect(() => assumptionMath({ estimatedValue: 0, offerPrice: 1, mortgageBalance: 1, loanRate: 3, termYears: 30 })).toThrow(/value/i);
  });
});

describe("deal math guards (no NaN / Infinity / silent garbage)", () => {
  it("throws on a non-positive term instead of returning NaN", () => {
    expect(() => sellerFinanceMath({ price: 100_000, downPayment: 0, rate: 5, termYears: 0 })).toThrow(/term/i);
  });
  it("throws on a non-positive value instead of returning Infinity discount", () => {
    expect(() => subjectToMath({ estimatedValue: 0, mortgageBalance: 100_000, offerPrice: 90_000 })).toThrow(/value/i);
  });
  it("rounds discountToValue to a stable precision", () => {
    const r = subjectToMath({ estimatedValue: 700_000, mortgageBalance: 480_000, offerPrice: 665_000 });
    expect(r.discountToValue).toBe(0.05);
  });
  it("reports a negative equityToCover honestly when the offer is below the balance", () => {
    const r = subjectToMath({ estimatedValue: 500_000, mortgageBalance: 490_000, offerPrice: 475_000 });
    expect(r.equityToCover).toBe(-15_000); // caller must handle the no-equity case
  });
});
