import { describe, it, expect } from "vitest";
import { InMemoryRunStore, type RunRecord, type ScoredLeadRecord } from "../../src/db/runs";
import type { ScoredLead } from "../../src/types/lead";

const lead = (id: string): ScoredLead => ({
  propertyId: id,
  address: { line1: id, city: "Reno", state: "NV", zip: "89509" },
  owner: { names: ["O"], entityType: "person", absentee: false },
  property: {},
  signals: [],
  scores: { traditional: 50, creative: 0 },
  topSignals: [],
});

const run = (id: string, startedAt: string, over: Partial<RunRecord> = {}): RunRecord => ({
  id,
  status: "running",
  dataMode: "sandbox",
  llmMode: "offline-deterministic",
  model: "claude-sonnet-4-6",
  farmName: "F",
  zips: ["89509"],
  scanned: 0,
  scored: 0,
  contacted: 0,
  startedAt,
  ...over,
});

const rec = (runId: string, propertyId: string, rank: number, over: Partial<ScoredLeadRecord> = {}): ScoredLeadRecord => ({
  runId,
  propertyId,
  rank,
  traditional: 50,
  creative: 0,
  hasPhone: false,
  hasEmail: false,
  zip: "89509",
  lead: lead(propertyId),
  ...over,
});

describe("InMemoryRunStore", () => {
  it("creates, gets, and lists runs newest-first", async () => {
    const s = new InMemoryRunStore();
    await s.createRun(run("r1", "2026-06-17T10:00:00Z"));
    await s.createRun(run("r2", "2026-06-17T11:00:00Z"));
    expect((await s.getRun("r1"))?.id).toBe("r1");
    expect((await s.listRuns()).map((r) => r.id)).toEqual(["r2", "r1"]);
  });

  it("updates a run (status/counts/report/finishedAt)", async () => {
    const s = new InMemoryRunStore();
    await s.createRun(run("r1", "2026-06-17T10:00:00Z"));
    await s.updateRun("r1", { status: "complete", scanned: 14, scored: 14, contacted: 13, finishedAt: "2026-06-17T10:05:00Z" });
    const r = await s.getRun("r1");
    expect(r?.status).toBe("complete");
    expect(r?.scanned).toBe(14);
    expect(r?.finishedAt).toBe("2026-06-17T10:05:00Z");
  });

  it("saves scored leads and returns them by rank ascending", async () => {
    const s = new InMemoryRunStore();
    await s.saveScoredLeads([rec("r1", "b", 2, { traditional: 30 }), rec("r1", "a", 1, { traditional: 80, hasEmail: true })]);
    const out = await s.getScoredLeads("r1");
    expect(out.map((l) => l.propertyId)).toEqual(["a", "b"]);
    expect((await s.getScoredLead("r1", "a"))?.traditional).toBe(80);
  });

  it("scopes scored leads by run", async () => {
    const s = new InMemoryRunStore();
    await s.saveScoredLeads([rec("r1", "a", 1)]);
    await s.saveScoredLeads([rec("r2", "c", 1)]);
    expect((await s.getScoredLeads("r1")).length).toBe(1);
    expect(await s.getScoredLead("r2", "a")).toBeUndefined();
  });

  it("tracks run stages and returns them in insertion order", async () => {
    const s = new InMemoryRunStore();
    await s.upsertStage({ runId: "r1", stage: "ingest", status: "running", startedAt: "2026-06-17T10:00:00Z" });
    await s.upsertStage({ runId: "r1", stage: "ingest", status: "done", finishedAt: "2026-06-17T10:00:05Z" });
    await s.upsertStage({ runId: "r1", stage: "score", status: "running" });
    const stages = await s.getStages("r1");
    expect(stages.map((x) => x.stage)).toEqual(["ingest", "score"]);
    expect(stages[0]!.status).toBe("done");
    expect(stages[0]!.finishedAt).toBe("2026-06-17T10:00:05Z");
  });
});
