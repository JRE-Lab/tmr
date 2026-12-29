import { describe, it, expect } from "vitest";
import {
  familyASignals,
  ownershipYears,
  buildSignalContext,
  type SignalContext,
} from "../../src/signals/family-a";
import type { NormalizedProperty } from "../../src/types/property";

function ctx(over: Partial<SignalContext>): SignalContext {
  return {
    property: {
      propertyId: "p",
      address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
      owner: { rawNames: ["Owner"] },
      liens: [],
      flags: {},
    },
    owner: { names: ["Owner"], entityType: "person", absentee: false },
    loan: { loanType: "conventional", hasOpenLien: true },
    equityPercent: 30,
    ownershipYears: 5,
    ...over,
  };
}

const keys = (s: ReturnType<typeof familyASignals>) => s.map((x) => x.key);

describe("ownershipYears", () => {
  it("computes whole years between sale date and as-of", () => {
    expect(ownershipYears("2006-06-17", new Date("2026-06-17"))).toBe(20);
  });
  it("is undefined when no sale date is known", () => {
    expect(ownershipYears(undefined, new Date("2026-06-17"))).toBeUndefined();
  });
});

describe("familyASignals", () => {
  it("fires pre_foreclosure when the vendor flag is set", () => {
    expect(keys(familyASignals(ctx({ property: { ...ctx({}).property, flags: { preforeclosure: true } } })))).toContain(
      "pre_foreclosure",
    );
  });

  it("fires high_equity at or above the threshold but not below", () => {
    expect(keys(familyASignals(ctx({ equityPercent: 75 })))).toContain("high_equity");
    expect(keys(familyASignals(ctx({ equityPercent: 40 })))).not.toContain("high_equity");
  });

  it("fires long_tenure at or above 15 years", () => {
    expect(keys(familyASignals(ctx({ ownershipYears: 20 })))).toContain("long_tenure");
    expect(keys(familyASignals(ctx({ ownershipYears: 8 })))).not.toContain("long_tenure");
  });

  it("fires absentee_owner from resolved owner status", () => {
    expect(keys(familyASignals(ctx({ owner: { names: ["O"], entityType: "person", absentee: true } })))).toContain(
      "absentee_owner",
    );
  });

  it("fires tax_delinquent and vacant from vendor flags", () => {
    const k = keys(familyASignals(ctx({ property: { ...ctx({}).property, flags: { taxDelinquent: true, vacant: true } } })));
    expect(k).toContain("tax_delinquent");
    expect(k).toContain("vacant");
  });

  it("fires free_and_clear when there is no open lien", () => {
    expect(keys(familyASignals(ctx({ loan: { loanType: "unknown", hasOpenLien: false } })))).toContain("free_and_clear");
  });

  it("fires estate_owned when the owner of record is an estate", () => {
    expect(keys(familyASignals(ctx({ owner: { names: ["Estate of Helen Brooks"], entityType: "person", absentee: true } })))).toContain("estate_owned");
  });

  it("does not fire estate_owned for an ordinary owner", () => {
    expect(keys(familyASignals(ctx({ owner: { names: ["Helen Brooks"], entityType: "person", absentee: false } })))).not.toContain("estate_owned");
  });

  it("every signal carries a positive weight and non-empty evidence", () => {
    const signals = familyASignals(
      ctx({
        owner: { names: ["O"], entityType: "person", absentee: true },
        equityPercent: 90,
        ownershipYears: 22,
        property: { ...ctx({}).property, flags: { vacant: true } },
      }),
    );
    expect(signals.length).toBeGreaterThan(0);
    for (const s of signals) {
      expect(s.weight).toBeGreaterThan(0);
      expect(s.evidence.length).toBeGreaterThan(0);
    }
  });
});

describe("buildSignalContext", () => {
  it("assembles owner, loan, equity, and tenure from a normalized property", () => {
    const p: NormalizedProperty = {
      propertyId: "p1",
      address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
      owner: { rawNames: ["Jane Doe"], mailing: { zip: "90210" } },
      estimatedValue: 500_000,
      lastSaleDate: "2004-01-01",
      liens: [{ loanType: "Conventional", interestRate: 5, estimatedBalance: 200_000 }],
      flags: { absenteeOwner: true },
    };
    const c = buildSignalContext(p, new Date("2026-01-01"));
    expect(c.owner.absentee).toBe(true);
    expect(c.equityPercent).toBe(60);
    expect(c.ownershipYears).toBe(22);
    expect(c.loan.hasOpenLien).toBe(true);
  });
});
