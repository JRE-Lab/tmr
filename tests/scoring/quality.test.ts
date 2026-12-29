import { describe, it, expect } from "vitest";
import { dataCompleteness, isContactable, confidenceLabel, leadQuality } from "../../src/scoring/quality";
import type { ScoredLead } from "../../src/types/lead";

const full: ScoredLead = {
  propertyId: "p",
  address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
  owner: { names: ["Owner"], entityType: "person", absentee: true },
  property: { estimatedValue: 500_000, yearBuilt: 1990, ownershipYears: 20, equityPercent: 40 },
  loan: { loanType: "conventional", hasOpenLien: true, balance: 300_000, estimatedRate: 4 },
  signals: [{ key: "a", label: "a", weight: 1, evidence: "e" }],
  scores: { traditional: 60, creative: 0 },
  topSignals: ["a"],
  contact: { phones: ["+1"], emails: [], dncFiltered: false },
};

const sparse: ScoredLead = {
  propertyId: "q",
  address: { line1: "2 St", city: "Reno", state: "NV", zip: "89509" },
  owner: { names: [], entityType: "unknown", absentee: false },
  property: { estimatedValue: 400_000 },
  signals: [],
  scores: { traditional: 0, creative: 0 },
  topSignals: [],
};

describe("dataCompleteness", () => {
  it("is high when most key fields are present", () => {
    expect(dataCompleteness(full)).toBeGreaterThanOrEqual(0.9);
  });
  it("is low when most fields are missing", () => {
    expect(dataCompleteness(sparse)).toBeLessThan(0.3);
  });
});

describe("isContactable", () => {
  it("is true with a phone or email", () => {
    expect(isContactable(full)).toBe(true);
  });
  it("is false with no contact", () => {
    expect(isContactable(sparse)).toBe(false);
  });
});

describe("confidenceLabel", () => {
  it("buckets completeness into high/medium/low", () => {
    expect(confidenceLabel(0.9)).toBe("high");
    expect(confidenceLabel(0.6)).toBe("medium");
    expect(confidenceLabel(0.2)).toBe("low");
  });
});

describe("leadQuality", () => {
  it("bundles completeness, confidence, and contactability", () => {
    const q = leadQuality(full);
    expect(q.confidence).toBe("high");
    expect(q.contactable).toBe(true);
    expect(q.completeness).toBeGreaterThan(0.8);
  });
});
