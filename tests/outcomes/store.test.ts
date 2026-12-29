import { describe, it, expect } from "vitest";
import { InMemoryOutcomeStore, OUTCOME_STATUSES } from "../../src/outcomes/store";

describe("InMemoryOutcomeStore", () => {
  it("records and reads back an outcome", async () => {
    const s = new InMemoryOutcomeStore();
    await s.record("p1", "contacted", "left a voicemail", "2026-06-18T10:00:00Z");
    const o = await s.get("p1");
    expect(o?.status).toBe("contacted");
    expect(o?.note).toBe("left a voicemail");
  });

  it("overwrites with the latest status", async () => {
    const s = new InMemoryOutcomeStore();
    await s.record("p1", "contacted", undefined, "2026-06-18T10:00:00Z");
    await s.record("p1", "listed", undefined, "2026-06-18T12:00:00Z");
    expect((await s.get("p1"))?.status).toBe("listed");
  });

  it("returns undefined for an unlabeled property", async () => {
    expect(await new InMemoryOutcomeStore().get("nope")).toBeUndefined();
  });

  it("lists all labels (the model's first training signal)", async () => {
    const s = new InMemoryOutcomeStore();
    await s.record("p1", "closed", undefined, "2026-06-18T10:00:00Z");
    await s.record("p2", "dead", undefined, "2026-06-18T11:00:00Z");
    expect((await s.all()).map((o) => o.propertyId).sort()).toEqual(["p1", "p2"]);
  });

  it("exposes the valid status set", () => {
    expect(OUTCOME_STATUSES).toContain("contacted");
    expect(OUTCOME_STATUSES).toContain("dead");
  });
});
