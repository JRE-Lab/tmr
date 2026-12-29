import { describe, it, expect } from "vitest";
import { selectDailyPicks, leadPriority } from "../../src/picks/daily";
import type { ScoredLead } from "../../src/types/lead";

const L = (id: string, t: number, c: number, contact = true): ScoredLead => ({
  propertyId: id,
  address: { line1: id, city: "Reno", state: "NV", zip: "89509" },
  owner: { names: ["O"], entityType: "person", absentee: false },
  property: {},
  signals: [],
  scores: { traditional: t, creative: c },
  topSignals: [],
  contact: contact ? { phones: ["+17750000000"], emails: [], dncFiltered: false } : undefined,
});

describe("selectDailyPicks", () => {
  it("returns up to 5 and flags the top 3 as primary", () => {
    const picks = selectDailyPicks([L("a", 90, 0), L("b", 80, 0), L("c", 70, 0), L("d", 60, 0), L("e", 50, 0), L("f", 40, 0), L("g", 30, 0)]);
    expect(picks.map((p) => p.lead.propertyId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(picks.filter((p) => p.primary).map((p) => p.lead.propertyId)).toEqual(["a", "b", "c"]);
  });

  it("dedupes the same property across multiple runs of the day", () => {
    const picks = selectDailyPicks([L("a", 90, 0), L("b", 80, 0), L("a", 90, 0)]);
    expect(picks.map((p) => p.lead.propertyId)).toEqual(["a", "b"]);
  });

  it("ranks a golden-handcuffs lead by its best axis (creative), not the sum", () => {
    const picks = selectDailyPicks([L("distress", 70, 0), L("golden", 0, 80)]);
    expect(picks[0]!.lead.propertyId).toBe("golden"); // 80 > 70
  });

  it("breaks ties toward a lead strong on both axes", () => {
    const picks = selectDailyPicks([L("single", 80, 0), L("dual", 80, 80)]);
    expect(picks[0]!.lead.propertyId).toBe("dual");
  });

  it("surfaces a strong lead even without contact, but flags it not-contactable", () => {
    const picks = selectDailyPicks([L("x", 90, 0, false)]);
    expect(picks[0]!.contactable).toBe(false);
  });

  it("returns all when fewer than 5 exist", () => {
    const picks = selectDailyPicks([L("a", 50, 0)]);
    expect(picks).toHaveLength(1);
    expect(picks[0]!.primary).toBe(true);
  });

  it("leadPriority is the max axis plus a small dual bonus", () => {
    expect(leadPriority(L("g", 0, 80))).toBe(80);
    expect(leadPriority(L("d", 80, 80))).toBeGreaterThan(80);
  });
});
