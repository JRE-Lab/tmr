import { describe, it, expect } from "vitest";
import { bootstrapStore } from "../../src/server/seed";
import { InMemoryRunStore } from "../../src/db/runs";

const ASOF = new Date("2026-06-18T00:00:00Z");

describe("bootstrapStore (persistence: seed only when empty)", () => {
  it("seeds the farm when the store is empty", async () => {
    const store = new InMemoryRunStore();
    const runId = await bootstrapStore(store, ASOF.toISOString(), ASOF);
    expect(runId).toBeTruthy();
    expect((await store.listRuns()).length).toBe(1);
    expect((await store.getScoredLeads(runId)).length).toBeGreaterThan(0);
  });

  it("reuses the existing run instead of re-seeding when data already persists", async () => {
    const store = new InMemoryRunStore();
    const first = await bootstrapStore(store, ASOF.toISOString(), ASOF);
    // A later boot (different asOf) must NOT create a second run — data survived.
    const second = await bootstrapStore(store, "2026-07-01T00:00:00Z", new Date("2026-07-01T00:00:00Z"));
    expect(second).toBe(first);
    expect((await store.listRuns()).length).toBe(1);
  });
});
