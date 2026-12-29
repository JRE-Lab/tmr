import { describe, it, expect, vi } from "vitest";
vi.mock("../../src/llm/anthropic", () => ({
  completeJson: vi.fn(async () => ({
    directMail: "Hi NAME, I work in your neighborhood...",
    sms: "Hi, it's a local agent re: your home. Reply STOP to opt out.",
    email: "Subject: Your home\n\nHello...",
  })),
}));
import { buildOutreach, assertCompliant, deterministicOutreach } from "../../src/outreach/sequence";
import type { ScoredLead } from "../../src/types/lead";

describe("outreach compliance", () => {
  it("SMS must contain an opt-out", async () => {
    const o = await buildOutreach({} as any);
    expect(() => assertCompliant(o)).not.toThrow();
    expect(o.sms.toLowerCase()).toContain("stop");
  });
  it("rejects protected-class language", () => {
    expect(() =>
      assertCompliant({ directMail: "perfect for a Christian family", sms: "x STOP", email: "y" }),
    ).toThrow(/protected/i);
  });
  it("rejects an SMS with no opt-out", () => {
    expect(() => assertCompliant({ directMail: "ok", sms: "no opt out here", email: "ok" })).toThrow(/opt-out|TCPA/i);
  });
});

describe("deterministicOutreach (offline fallback)", () => {
  it("is compliant by construction (opt-out present, no protected-class language)", () => {
    const lead = {
      address: { line1: "1 A", city: "Reno", state: "NV", zip: "89511" },
      topSignals: ["insurance_distress"],
      signals: [{ key: "insurance_distress", label: "Wildfire-insurance pressure", weight: 0.8, evidence: "e" }],
      creativeStructures: ["subject_to"],
    } as ScoredLead;
    const o = deterministicOutreach(lead);
    expect(() => assertCompliant(o)).not.toThrow();
    expect(o.sms.toLowerCase()).toContain("stop");
  });

  it("tailors the hook to the top signal (insurance) while staying compliant", () => {
    const lead = {
      address: { line1: "1 A", city: "Reno", state: "NV", zip: "89511" },
      topSignals: ["insurance_distress"],
      signals: [{ key: "insurance_distress", label: "Wildfire-insurance pressure", weight: 0.8, evidence: "e" }],
    } as ScoredLead;
    const o = deterministicOutreach(lead);
    expect(o.directMail.toLowerCase()).toContain("insurance");
    expect(() => assertCompliant(o)).not.toThrow();
  });
});
