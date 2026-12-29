import { describe, it, expect } from "vitest";
import { buildCadence } from "../../src/outreach/cadence";
import type { ScoredLead } from "../../src/types/lead";

function lead(t: number, c: number): ScoredLead {
  return {
    propertyId: "p",
    address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
    owner: { names: ["Owner"], entityType: "person", absentee: false },
    property: {},
    signals: [],
    scores: { traditional: t, creative: c },
    topSignals: [],
  };
}

describe("buildCadence", () => {
  it("routes a golden-handcuffs lead (low traditional, high creative) to the creative-finance track", () => {
    const cad = buildCadence(lead(20, 85));
    expect(cad.track).toBe("creative_finance");
    expect(cad.quadrant).toBe("golden_handcuffs");
  });

  it("routes a distress/retail lead (high traditional, low creative) to the list-and-sell track", () => {
    expect(buildCadence(lead(85, 10)).track).toBe("list_and_sell");
  });

  it("routes a strong-both lead to the priority track and a cold lead to nurture", () => {
    expect(buildCadence(lead(85, 85)).track).toBe("priority_both");
    expect(buildCadence(lead(10, 10)).track).toBe("nurture");
  });

  it("produces ordered steps: >=3, first at day 0, offsets non-decreasing, valid channels", () => {
    for (const l of [lead(20, 85), lead(85, 10), lead(85, 85), lead(10, 10)]) {
      const { steps } = buildCadence(l);
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(steps[0]!.offsetDays).toBe(0);
      for (let i = 1; i < steps.length; i++) expect(steps[i]!.offsetDays).toBeGreaterThanOrEqual(steps[i - 1]!.offsetDays);
      for (const s of steps) expect(["mail", "email", "sms", "call"]).toContain(s.channel);
    }
  });
});
