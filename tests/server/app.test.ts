import { describe, it, expect, beforeAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../../src/server/app";
import { InMemoryRunStore, type ScoredLeadRecord } from "../../src/db/runs";
import type { ScoredLead } from "../../src/types/lead";

function lead(id: string, t: number, c: number, contact = true): ScoredLead {
  return {
    propertyId: id,
    address: { line1: `${id} St`, city: "Reno", state: "NV", zip: "89509" },
    owner: { names: ["Owner"], entityType: "person", absentee: true },
    property: { estimatedValue: 500_000 },
    signals: [
      { key: "high_equity", label: "High equity", weight: 1.0, evidence: "100% equity" },
      { key: "absentee_owner", label: "Absentee owner", weight: 0.5, evidence: "mails elsewhere" },
    ],
    scores: { traditional: t, creative: c },
    topSignals: ["high_equity"],
    creativeStructures: c > 0 ? ["seller_finance"] : [],
    contact: contact ? { phones: ["+17755550101"], emails: ["o@e.com"], dncFiltered: false } : undefined,
  };
}

function rec(id: string, rank: number, t: number, c: number, contact = true, runId = "r1"): ScoredLeadRecord {
  const l = lead(id, t, c, contact);
  return { runId, propertyId: id, rank, traditional: t, creative: c, topSignal: "high_equity", hasPhone: contact, hasEmail: contact, zip: "89509", lead: l };
}

let app: FastifyInstance;

beforeAll(async () => {
  const store = new InMemoryRunStore();
  await store.createRun({ id: "r1", status: "complete", dataMode: "sandbox", llmMode: "offline-deterministic", model: "m", farmName: "Test Farm", zips: ["89509"], scanned: 2, scored: 2, contacted: 1, startedAt: "2026-06-17T00:00:00Z" });
  await store.saveScoredLeads([rec("a", 1, 90, 50), rec("b", 2, 40, 80, false)]);
  app = buildServer({ store, runId: "r1" });
  await app.ready();
});

const json = (r: { payload: string }) => JSON.parse(r.payload);

describe("buildServer", () => {
  it("GET /api/health is ok", async () => {
    const r = await app.inject({ method: "GET", url: "/api/health" });
    expect(r.statusCode).toBe(200);
    expect(json(r).ok).toBe(true);
  });

  it("GET /api/overview returns counts, scatter, picks and the score guide", async () => {
    const o = json(await app.inject({ method: "GET", url: "/api/overview" }));
    expect(o.counts.scanned).toBe(2);
    expect(o.scatter).toHaveLength(2);
    expect(o.picks.length).toBeGreaterThan(0);
    expect(o.guide.traditionalBands.length).toBeGreaterThan(0);
    expect(o.quadrantMix).toHaveProperty("golden_handcuffs");
  });

  it("GET /api/leads lists ranked leads with score bands", async () => {
    const leads = json(await app.inject({ method: "GET", url: "/api/leads" }));
    expect(leads.map((l: any) => l.propertyId)).toEqual(["a", "b"]);
    expect(leads[0].band).toBe("hot"); // traditional 90
  });

  it("GET /api/leads/:id returns the lead + authoritative breakdown + contact", async () => {
    const d = json(await app.inject({ method: "GET", url: "/api/leads/a" }));
    expect(d.breakdown.traditional.factors.length).toBeGreaterThan(0);
    expect(d.breakdown.traditional.factors[0].points).toBe(30); // high_equity weight 1.0 * 30
    expect(d.contact.phones).toContain("+17755550101");
  });

  it("GET /api/leads/:id 404s for an unknown lead", async () => {
    const r = await app.inject({ method: "GET", url: "/api/leads/zzz" });
    expect(r.statusCode).toBe(404);
  });

  it("GET /api/picks returns the daily call list with primary flags", async () => {
    const picks = json(await app.inject({ method: "GET", url: "/api/picks" }));
    expect(picks.length).toBeGreaterThan(0);
    expect(picks[0]).toHaveProperty("primary");
  });

  it("POST /api/runs triggers a run and switches the dashboard to it", async () => {
    const store2 = new InMemoryRunStore();
    await store2.createRun({ id: "r1", status: "complete", dataMode: "sandbox", llmMode: "off", model: "m", farmName: "F", zips: ["89509"], scanned: 1, scored: 1, contacted: 0, startedAt: "2026-06-17T00:00:00Z" });
    await store2.saveScoredLeads([rec("a", 1, 90, 0)]);
    let ran = false;
    const app2 = buildServer({
      store: store2,
      runId: "r1",
      runFarm: async () => {
        ran = true;
        await store2.createRun({ id: "r2", status: "complete", dataMode: "sandbox", llmMode: "off", model: "m", farmName: "F", zips: ["89509"], scanned: 1, scored: 1, contacted: 1, startedAt: "2026-06-17T12:00:00Z" });
        await store2.saveScoredLeads([rec("z", 1, 30, 0, true, "r2")]);
        return "r2";
      },
    });
    await app2.ready();
    const r = await app2.inject({ method: "POST", url: "/api/runs" });
    expect(r.statusCode).toBe(200);
    expect(ran).toBe(true);
    const leads = json(await app2.inject({ method: "GET", url: "/api/leads" }));
    expect(leads.map((l: any) => l.propertyId)).toEqual(["z"]); // now serving the new run
  });

  it("POST /api/leads/:id/outcome records a label and reflects it on the lead", async () => {
    const post = await app.inject({ method: "POST", url: "/api/leads/a/outcome", headers: { "content-type": "application/json" }, payload: JSON.stringify({ status: "contacted", note: "vm" }) });
    expect(post.statusCode).toBe(200);
    const d = json(await app.inject({ method: "GET", url: "/api/leads/a" }));
    expect(d.outcome.status).toBe("contacted");
  });

  it("rejects an invalid outcome status", async () => {
    const r = await app.inject({ method: "POST", url: "/api/leads/a/outcome", headers: { "content-type": "application/json" }, payload: JSON.stringify({ status: "banana" }) });
    expect(r.statusCode).toBe(400);
  });
});
