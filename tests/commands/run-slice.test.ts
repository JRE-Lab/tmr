import { describe, it, expect } from "vitest";
import { selectBriefLeads, scoreProperty, buildDealInput, pickDealLead } from "../../src/commands/run-slice";
import { normalizeProperty } from "../../src/normalize/property";
import { SANDBOX_PROPERTIES } from "../../src/data/batchdata";
import type { ScoredLead } from "../../src/types/lead";

const ASOF = new Date("2026-06-17");
const HIGH_RISK = ["89511"];
const norm = (id: string) => normalizeProperty(SANDBOX_PROPERTIES.find((p) => p._id === id)!, { highRiskZips: HIGH_RISK });

function mkLead(id: string, t: number, c: number, opts: { insurance?: boolean; structures?: string[] } = {}): ScoredLead {
  return {
    propertyId: id,
    address: { line1: id, city: "Reno", state: "NV", zip: "89509" },
    owner: { names: ["O"], entityType: "person", absentee: false },
    property: {},
    signals: opts.insurance ? [{ key: "insurance_distress", label: "x", weight: 0.8, evidence: "e" }] : [],
    scores: { traditional: t, creative: c },
    topSignals: opts.insurance ? ["insurance_distress"] : [],
    creativeStructures: opts.structures,
  };
}

describe("selectBriefLeads", () => {
  it("returns 5 including >=1 insurance-distress and >=1 creative", () => {
    const leads = [
      mkLead("a", 90, 0),
      mkLead("b", 85, 0),
      mkLead("c", 80, 0),
      mkLead("d", 70, 0),
      mkLead("e", 60, 0),
      mkLead("ins", 40, 0, { insurance: true }),
      mkLead("cre", 10, 80, { structures: ["subject_to"] }),
    ];
    const picks = selectBriefLeads(leads, 5);
    expect(picks).toHaveLength(5);
    expect(picks.some((l) => l.signals.some((s) => s.key === "insurance_distress"))).toBe(true);
    expect(picks.some((l) => l.scores.creative > 0)).toBe(true);
  });

  it("returns all leads when fewer than n exist", () => {
    expect(selectBriefLeads([mkLead("a", 50, 0), mkLead("b", 40, 0)], 5)).toHaveLength(2);
  });
});

describe("scoreProperty", () => {
  it("fires insurance_distress for a high-risk-zip mortgaged property", () => {
    const lead = scoreProperty(norm("p-ins-1"), ASOF);
    expect(lead.signals.some((s) => s.key === "insurance_distress")).toBe(true);
    expect(lead.scores.traditional).toBeGreaterThan(0);
  });

  it("models golden handcuffs: low-rate owner is strong creative, weaker traditional", () => {
    const lead = scoreProperty(norm("p-creative-1"), ASOF);
    expect(lead.scores.creative).toBeGreaterThanOrEqual(80); // deep rate lock-in -> golden range
    expect(lead.creativeStructures).toContain("subject_to");
    expect(lead.scores.creative).toBeGreaterThan(lead.scores.traditional);
  });

  it("flags a free-and-clear property as a seller-finance candidate", () => {
    const lead = scoreProperty(norm("p-fc-1"), ASOF);
    expect(lead.creativeStructures).toContain("seller_finance");
    expect(lead.loan?.hasOpenLien).toBe(false);
  });
});

describe("deal selection", () => {
  it("builds a subject_to input from a low-rate creative lead", () => {
    const lead = scoreProperty(norm("p-creative-1"), ASOF);
    const input = buildDealInput(lead);
    expect(input?.structure).toBe("subject_to");
    expect(input.estimatedValue).toBe(640_000);
    expect(input.mortgageBalance).toBe(540_000);
  });

  it("picks the highest-creative lead with a usable structure", () => {
    const leads = [scoreProperty(norm("p-retail-1"), ASOF), scoreProperty(norm("p-creative-1"), ASOF)];
    const pick = pickDealLead(leads);
    expect(pick?.lead.propertyId).toBe("p-creative-1");
  });

  it("does not build a subject_to when the offer would fall below the loan balance (no negative cash-to-seller)", () => {
    const underwaterish = {
      propertyId: "u",
      address: { line1: "u", city: "Reno", state: "NV", zip: "89509" },
      owner: { names: ["O"], entityType: "person", absentee: false },
      property: { estimatedValue: 500_000 }, // offer = 475,000
      loan: { loanType: "conventional", hasOpenLien: true, balance: 490_000, estimatedRate: 2.9 },
      signals: [],
      scores: { traditional: 0, creative: 80 },
      topSignals: [],
      creativeStructures: ["subject_to"],
    } as ScoredLead;
    expect(buildDealInput(underwaterish)).toBeNull();
  });
});
