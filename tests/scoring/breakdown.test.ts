import { describe, it, expect } from "vitest";
import { scoreBreakdown } from "../../src/scoring/breakdown";
import type { ScoredLead } from "../../src/types/lead";

const lead = (over: Partial<ScoredLead>): ScoredLead => ({
  propertyId: "p",
  address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
  owner: { names: ["O"], entityType: "person", absentee: false },
  property: {},
  signals: [],
  scores: { traditional: 0, creative: 0 },
  topSignals: [],
  ...over,
});

describe("scoreBreakdown", () => {
  it("maps each signal weight to its point contribution and echoes the authoritative total", () => {
    const l = lead({
      signals: [
        { key: "high_equity", label: "High equity", weight: 1.0, evidence: "100% equity" },
        { key: "absentee_owner", label: "Absentee owner", weight: 0.5, evidence: "mails elsewhere" },
        { key: "free_and_clear", label: "Free and clear", weight: 0.4, evidence: "no mortgage" },
      ],
      scores: { traditional: 57, creative: 50 },
      creativeStructures: ["seller_finance"],
    });
    const b = scoreBreakdown(l);
    expect(b.traditional.total).toBe(57);
    expect(b.traditional.pointsPerWeight).toBe(30);
    expect(b.traditional.sumWeights).toBe(1.9);
    expect(b.traditional.factors[0]).toMatchObject({ key: "high_equity", points: 30 });
    expect(b.traditional.factors.map((f) => f.points)).toEqual([30, 15, 12]);
  });

  it("orders factors by contribution, descending", () => {
    const l = lead({
      signals: [
        { key: "a", label: "a", weight: 0.4, evidence: "" },
        { key: "b", label: "b", weight: 1.0, evidence: "" },
      ],
      scores: { traditional: 42, creative: 0 },
    });
    expect(scoreBreakdown(l).traditional.factors.map((f) => f.key)).toEqual(["b", "a"]);
  });

  it("flags a low-rate lock-in when creative is maxed with a structure (golden handcuffs)", () => {
    const l = lead({ scores: { traditional: 0, creative: 80 }, creativeStructures: ["subject_to"] });
    const b = scoreBreakdown(l);
    expect(b.creative.total).toBe(80);
    expect(b.creative.structures).toEqual(["subject_to"]);
    expect(b.creative.hasLowRateLockIn).toBe(true);
  });

  it("handles a lead with no signals (empty breakdown, zero total)", () => {
    const b = scoreBreakdown(lead({}));
    expect(b.traditional.factors).toEqual([]);
    expect(b.traditional.total).toBe(0);
    expect(b.creative.hasLowRateLockIn).toBe(false);
  });
});
