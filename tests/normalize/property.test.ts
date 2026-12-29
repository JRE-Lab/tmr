import { describe, it, expect } from "vitest";
import { normalizeProperty } from "../../src/normalize/property";
import type { RawProperty } from "../../src/types/property";

const base: RawProperty = {
  _id: "x1",
  address: { street: "9 Pine St", city: "Reno", state: "NV", zip: "89511" },
  owner: { fullName: "Jane Q. Doe", mailingAddress: { city: "Reno", state: "NV", zip: "89511" } },
  valuation: { estimatedValue: 500_000 },
  assessment: { assessedValue: 175_000 },
  building: { yearBuilt: 2000 },
  sale: { lastSaleDate: "2010-01-01", lastSalePrice: 250_000 },
  openLien: { totalOpenLienBalance: 300_000, mortgages: [{ loanType: "FHA", interestRate: 3.5, loanAmount: 320_000, currentEstimatedBalance: 300_000, recordingDate: "2010-01-01" }] },
  quickLists: { ownerOccupied: true },
};

describe("normalizeProperty", () => {
  it("maps core vendor fields to the canonical shape", () => {
    const n = normalizeProperty(base, { highRiskZips: [] });
    expect(n.propertyId).toBe("x1");
    expect(n.address).toEqual({ line1: "9 Pine St", city: "Reno", state: "NV", zip: "89511" });
    expect(n.estimatedValue).toBe(500_000);
    expect(n.yearBuilt).toBe(2000);
    expect(n.liens).toHaveLength(1);
    expect(n.liens[0]).toMatchObject({ loanType: "FHA", interestRate: 3.5, estimatedBalance: 300_000 });
  });

  it("derives rawNames from fullName when an explicit names array is absent", () => {
    const n = normalizeProperty(base, { highRiskZips: [] });
    expect(n.owner.rawNames).toEqual(["Jane Q. Doe"]);
  });

  it("prefers an explicit names array when present", () => {
    const n = normalizeProperty({ ...base, owner: { names: ["A B", "C D"] } }, { highRiskZips: [] });
    expect(n.owner.rawNames).toEqual(["A B", "C D"]);
  });

  it("assigns a high wildfire proxy score for a high-risk zip", () => {
    const n = normalizeProperty(base, { highRiskZips: ["89511"] });
    expect(n.wildfireRiskScore).toBeGreaterThanOrEqual(70);
  });

  it("assigns a low wildfire proxy score outside high-risk zips", () => {
    const n = normalizeProperty(base, { highRiskZips: ["89599"] });
    expect(n.wildfireRiskScore).toBeLessThan(70);
  });

  it("treats a free-and-clear property as having no liens", () => {
    const n = normalizeProperty({ ...base, openLien: { totalOpenLienBalance: 0, mortgages: [] } }, { highRiskZips: [] });
    expect(n.liens).toHaveLength(0);
  });

  it("carries lat/lng into geo when present, undefined otherwise", () => {
    expect(normalizeProperty(base, { highRiskZips: [] }).geo).toBeUndefined();
    const g = normalizeProperty({ ...base, address: { ...base.address, latitude: 39.5, longitude: -119.8 } }, { highRiskZips: [] });
    expect(g.geo).toEqual({ lat: 39.5, lng: -119.8 });
  });
});
