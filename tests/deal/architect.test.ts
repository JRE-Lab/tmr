import { describe, it, expect, vi } from "vitest";
vi.mock("../../src/llm/anthropic", () => ({
  completeJson: vi.fn(async (_s: string, user: string) => ({
    offerDraft: `Offer references ${/90000|90,000/.test(user) ? "90000" : "??"}`,
    homeownerPitch: "Plain-English explanation...",
  })),
}));
import { completeJson } from "../../src/llm/anthropic";
import { dealArchitect, deterministicDealDraft } from "../../src/deal/architect";

describe("dealArchitect", () => {
  it("computes math first and passes it to the draft", async () => {
    const r = await dealArchitect({
      structure: "subject_to",
      estimatedValue: 500_000,
      mortgageBalance: 380_000,
      offerPrice: 470_000,
    });
    expect(r.math.equityToCover).toBe(90_000);
    expect(r.offerDraft).toContain("90000"); // draft built around computed number
  });

  it("returns the code-computed math unchanged even if the model echoes a different number", async () => {
    vi.mocked(completeJson).mockResolvedValueOnce({ offerDraft: "I think equity is 999999", homeownerPitch: "..." });
    const r = await dealArchitect({ structure: "subject_to", estimatedValue: 500_000, mortgageBalance: 380_000, offerPrice: 470_000 });
    expect(r.math.equityToCover).toBe(90_000); // math is authoritative, not the prose
  });

  it("rejects offer prose containing protected-class language (Fair Housing backstop)", async () => {
    vi.mocked(completeJson).mockResolvedValueOnce({ offerDraft: "ideal for a Christian family", homeownerPitch: "..." });
    await expect(dealArchitect({ structure: "subject_to", estimatedValue: 500_000, mortgageBalance: 380_000, offerPrice: 470_000 })).rejects.toThrow(/Fair Housing/i);
  });

  it("throws on an unsupported structure (never improvises a deal)", async () => {
    await expect(dealArchitect({ structure: "lease_option" } as any)).rejects.toThrow(/Unsupported/i);
  });
});

describe("deterministicDealDraft (offline fallback)", () => {
  it("echoes the computed numbers, never inventing new ones", () => {
    const d = deterministicDealDraft("subject_to", { loanBalanceTakenOver: 380_000, equityToCover: 90_000, discountToValue: 0.06 });
    expect(d.offerDraft).toContain("90,000");
    expect(d.homeownerPitch.length).toBeGreaterThan(0);
  });
});
