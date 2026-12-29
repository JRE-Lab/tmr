import { describe, it, expect } from "vitest";
import { estimateLoan } from "../../src/loan/estimate";
import type { NormalizedProperty } from "../../src/types/property";

function prop(over: Partial<NormalizedProperty>): NormalizedProperty {
  return {
    propertyId: "p",
    address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
    owner: { rawNames: ["Owner"] },
    estimatedValue: 500_000,
    liens: [],
    flags: {},
    ...over,
  };
}

describe("estimateLoan", () => {
  it("reports free-and-clear: no open lien, unknown loan type, 100% equity", () => {
    const r = estimateLoan(prop({ liens: [] }));
    expect(r.loan.hasOpenLien).toBe(false);
    expect(r.loan.loanType).toBe("unknown");
    expect(r.equityPercent).toBe(100);
  });

  it("uses the vendor interest rate and normalizes a conventional loan type", () => {
    const r = estimateLoan(
      prop({ liens: [{ loanType: "Conventional", interestRate: 6.5, originalAmount: 400_000, estimatedBalance: 360_000 }] }),
    );
    expect(r.loan.hasOpenLien).toBe(true);
    expect(r.loan.loanType).toBe("conventional");
    expect(r.loan.estimatedRate).toBe(6.5);
    expect(r.loan.balance).toBe(360_000);
    expect(r.loan.estimatedMonthlyPayment).toBeGreaterThan(0);
  });

  it("computes equity percent from value and balance, rounded", () => {
    const r = estimateLoan(prop({ estimatedValue: 500_000, liens: [{ loanType: "Conventional", estimatedBalance: 360_000 }] }));
    expect(r.equityPercent).toBe(28); // (500k-360k)/500k = 28%
  });

  it("normalizes FHA and VA loan types", () => {
    expect(estimateLoan(prop({ liens: [{ loanType: "FHA Insured" }] })).loan.loanType).toBe("fha");
    expect(estimateLoan(prop({ liens: [{ loanType: "VA Guaranteed" }] })).loan.loanType).toBe("va");
  });

  it("models a rate from the origination vintage when the vendor rate is missing", () => {
    const r = estimateLoan(
      prop({ liens: [{ loanType: "Conventional", estimatedBalance: 300_000, recordingDate: "2020-08-15" }] }),
    );
    // 2020 was a record-low-rate year; modeled rate should land well under 4%.
    expect(r.loan.estimatedRate).toBeLessThan(4);
    expect(r.loan.estimatedRate).toBeGreaterThan(2);
  });

  it("treats a recorder-revealed deed of trust (date only, no amount) as an open lien with a modeled rate", () => {
    const r = estimateLoan(prop({ liens: [{ loanType: "unknown", recordingDate: "2021-04-10" }] }));
    expect(r.loan.hasOpenLien).toBe(true); // an unreconveyed DoT IS an open loan
    expect(r.loan.balance).toBeUndefined(); // amount lives in the paid image, not the free index
    expect(r.loan.estimatedRate).toBeLessThan(4); // modeled from the 2021 vintage
    expect(r.equityPercent).toBeUndefined(); // open loan, unknown balance -> don't guess equity
  });

  it("clamps equity at 0 when the balance exceeds value (underwater)", () => {
    const r = estimateLoan(prop({ estimatedValue: 300_000, liens: [{ loanType: "Conventional", estimatedBalance: 350_000 }] }));
    expect(r.equityPercent).toBe(0);
  });
});
