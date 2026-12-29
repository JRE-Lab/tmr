import { describe, it, expect, vi } from "vitest";
vi.mock("../../src/llm/anthropic", () => ({
  completeJson: vi.fn(async () => ({
    whyNow: "Pre-foreclosure filed 30 days ago.",
    ownerStory: "Long-time owner, out of state.",
    recommendedApproach: "Empathetic call, lead with options.",
    suggestedStructure: "subject_to",
    openingScript: "Hi, is this ...",
    riskFlags: [],
  })),
}));
import { completeJson } from "../../src/llm/anthropic";
import { buildBrief, deterministicBrief } from "../../src/intelligence/brief";
import type { ScoredLead } from "../../src/types/lead";

const lead = { propertyId: "p1", topSignals: ["pre_foreclosure", "absentee"], scores: { traditional: 78, creative: 80 } } as ScoredLead;

describe("buildBrief", () => {
  it("returns a structured brief with the required fields", async () => {
    const b = await buildBrief(lead);
    expect(b.whyNow).toBeTruthy();
    expect(b.openingScript).toBeTruthy();
    expect(b).toHaveProperty("suggestedStructure");
  });

  it("passes the lead's real facts to the model (not an empty prompt)", async () => {
    vi.mocked(completeJson).mockClear();
    await buildBrief(lead);
    const userPayload = vi.mocked(completeJson).mock.calls[0]?.[1] ?? "";
    expect(userPayload).toContain("pre_foreclosure");
  });

  it("rejects a brief whose prose contains protected-class language (Fair Housing backstop)", async () => {
    vi.mocked(completeJson).mockResolvedValueOnce({
      whyNow: "great for a Christian family",
      ownerStory: "x",
      recommendedApproach: "x",
      suggestedStructure: "subject_to",
      openingScript: "x",
      riskFlags: [],
    });
    await expect(buildBrief(lead)).rejects.toThrow(/Fair Housing/i);
  });

  it("does not throw on a sparse lead (defensive fact assembly)", async () => {
    await expect(buildBrief({ propertyId: "p", topSignals: [], scores: { traditional: 0, creative: 0 } } as unknown as ScoredLead)).resolves.toBeTruthy();
  });
});

describe("deterministicBrief (offline fallback)", () => {
  it("produces a complete brief from facts with no LLM", () => {
    const full = {
      propertyId: "p2",
      address: { line1: "1 A", city: "Reno", state: "NV", zip: "89511" },
      owner: { names: ["Jane Doe"], entityType: "person", absentee: true },
      property: { ownershipYears: 22, equityPercent: 40, estimatedValue: 800_000 },
      loan: { loanType: "conventional", hasOpenLien: true, estimatedRate: 2.9 },
      signals: [{ key: "insurance_distress", label: "Wildfire-insurance pressure", weight: 0.8, evidence: "high risk + mortgage" }],
      scores: { traditional: 60, creative: 80 },
      topSignals: ["insurance_distress"],
      creativeStructures: ["subject_to"],
    } as ScoredLead;
    const b = deterministicBrief(full);
    expect(b.whyNow.length).toBeGreaterThan(0);
    expect(b.openingScript.length).toBeGreaterThan(0);
    expect(b.suggestedStructure).toBe("subject_to");
  });
});
