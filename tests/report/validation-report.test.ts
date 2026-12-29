import { describe, it, expect } from "vitest";
import { renderValidationReport, type ReportInput } from "../../src/report/validation-report";
import type { ScoredLead } from "../../src/types/lead";

const lead = (id: string, t: number, c: number, sig: string): ScoredLead => ({
  propertyId: id,
  address: { line1: `${id} Main St`, city: "Reno", state: "NV", zip: "89511" },
  owner: { names: ["Owner"], entityType: "person", absentee: true },
  property: { estimatedValue: 800_000, equityPercent: 35, ownershipYears: 20 },
  loan: { loanType: "conventional", hasOpenLien: true, balance: 500_000, estimatedRate: 2.9 },
  signals: [{ key: sig, label: sig, weight: 0.8, evidence: "evidence text" }],
  scores: { traditional: t, creative: c },
  topSignals: [sig],
  contact: { phones: ["+17755550101"], emails: ["o@e.com"], dncFiltered: false },
  comps: [{ address: "99 Comp Way", soldPrice: 815_000, soldDate: "2026-02-01" }],
});

const input: ReportInput = {
  farm: { name: "Test Farm", zips: ["89511"], stateScope: ["NV"], highRiskZips: ["89511"] },
  runDate: "2026-06-17",
  counts: { scanned: 14, scored: 14, contacted: 5 },
  dataMode: "sandbox",
  model: "claude-sonnet-4-6",
  llmMode: "offline-deterministic",
  ranked: [lead("p-ins-1", 80, 30, "insurance_distress"), lead("p-cre-1", 20, 80, "creative_fit")],
  briefs: [
    { lead: lead("p-ins-1", 80, 30, "insurance_distress"), tag: "Insurance-distress lead", brief: { whyNow: "High wildfire risk with a mortgage.", ownerStory: "Long-time absentee owner.", recommendedApproach: "Empathetic, options-first.", suggestedStructure: "traditional_listing", openingScript: "Hi, is this the owner?", riskFlags: [] } },
    { lead: lead("p-cre-1", 20, 80, "creative_fit"), tag: "Creative / golden-handcuffs lead", brief: { whyNow: "Locked-in 2.9% rate.", ownerStory: "Owner-occupant.", recommendedApproach: "Lead with subject-to.", suggestedStructure: "subject_to", openingScript: "Hi there.", riskFlags: ["Modeled rate"] } },
  ],
  outreach: [
    { lead: lead("p-ins-1", 80, 30, "insurance_distress"), outreach: { directMail: "Hello, local agent...", sms: "Hi, local agent. Reply STOP to opt out.", email: "Subject: Your home\n\nHi..." } },
  ],
  deal: {
    lead: lead("p-cre-1", 20, 80, "creative_fit"),
    result: { structure: "subject_to", math: { loanBalanceTakenOver: 500_000, equityToCover: 90_000, discountToValue: 0.06 }, offerDraft: "Take over $500,000...", homeownerPitch: "In plain terms..." },
  },
};

describe("renderValidationReport", () => {
  const md = renderValidationReport(input);

  it("includes a ranked table header", () => {
    expect(md).toMatch(/\|\s*Address\s*\|/);
    expect(md).toContain("Traditional");
    expect(md).toContain("Creative");
  });

  it("has a 'Why now' line for each brief", () => {
    const whyNowCount = (md.match(/Why now/gi) ?? []).length;
    expect(whyNowCount).toBeGreaterThanOrEqual(2);
  });

  it("labels an insurance-distress brief and a creative brief", () => {
    expect(md).toContain("Insurance-distress lead");
    expect(md).toContain("Creative / golden-handcuffs lead");
  });

  it("shows the SMS with its opt-out", () => {
    expect(md.toLowerCase()).toContain("stop");
  });

  it("renders the Deal Architect computed math", () => {
    expect(md).toContain("subject_to");
    expect(md).toMatch(/90,?000/);
  });

  it("ends with a 'Questions for the partner' go/no-go section", () => {
    expect(md).toContain("Questions for the partner");
  });

  it("notes the data mode and model", () => {
    expect(md).toContain("sandbox");
    expect(md).toContain("claude-sonnet-4-6");
  });

  it("shows estimated value in the ranked table and recent comps under briefs", () => {
    expect(md).toContain("800,000"); // est. value column
    expect(md).toContain("99 Comp Way"); // comps surfaced in the brief
  });

  it("includes a going-live readiness + compliance section", () => {
    expect(md).toContain("Going live");
    expect(md).toMatch(/BATCHDATA_SANDBOX/);
    expect(md).toMatch(/TCPA|DNC/);
    expect(md).toMatch(/Fair Housing/i);
  });
});
