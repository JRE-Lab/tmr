import { describe, it, expect, beforeAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer, type AuthConfig } from "../../src/server/app";
import { InMemoryRunStore, type ScoredLeadRecord } from "../../src/db/runs";
import type { ScoredLead } from "../../src/types/lead";
import { hashPassword } from "../../src/auth/password";

function rec(id: string, rank: number, t: number, c: number): ScoredLeadRecord {
  const lead: ScoredLead = {
    propertyId: id,
    address: { line1: `${id} St`, city: "Reno", state: "NV", zip: "89509" },
    owner: { names: ["Owner"], entityType: "person", absentee: true },
    property: { estimatedValue: 500_000 },
    signals: [{ key: "high_equity", label: "High equity", weight: 1.0, evidence: "100% equity" }],
    scores: { traditional: t, creative: c },
    topSignals: ["high_equity"],
  };
  return { runId: "r1", propertyId: id, rank, traditional: t, creative: c, topSignal: "high_equity", hasPhone: false, hasEmail: false, zip: "89509", lead };
}

async function storeWithRun(): Promise<InMemoryRunStore> {
  const store = new InMemoryRunStore();
  await store.createRun({ id: "r1", status: "complete", dataMode: "sandbox", llmMode: "off", model: "m", farmName: "F", zips: ["89509"], scanned: 1, scored: 1, contacted: 0, startedAt: "2026-06-17T00:00:00Z" });
  await store.saveScoredLeads([rec("a", 1, 90, 50)]);
  return store;
}

const json = (r: { payload: string }) => JSON.parse(r.payload);
const auth: AuthConfig = { username: "admin", passwordHash: hashPassword("letmein"), secret: "unit-secret", ttlSec: 3600 };

describe("auth enabled", () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = buildServer({ store: await storeWithRun(), runId: "r1", auth });
    await app.ready();
  });

  it("leaves /api/health public", async () => {
    expect((await app.inject({ method: "GET", url: "/api/health" })).statusCode).toBe(200);
  });

  it("blocks a protected route without a token", async () => {
    const r = await app.inject({ method: "GET", url: "/api/leads" });
    expect(r.statusCode).toBe(401);
  });

  it("rejects bad credentials at /api/login", async () => {
    const r = await app.inject({ method: "POST", url: "/api/login", headers: { "content-type": "application/json" }, payload: JSON.stringify({ username: "admin", password: "nope" }) });
    expect(r.statusCode).toBe(401);
  });

  it("issues a token for good credentials and that token unlocks protected routes", async () => {
    const login = await app.inject({ method: "POST", url: "/api/login", headers: { "content-type": "application/json" }, payload: JSON.stringify({ username: "admin", password: "letmein" }) });
    expect(login.statusCode).toBe(200);
    const token = json(login).token as string;
    expect(token).toBeTruthy();

    const ok = await app.inject({ method: "GET", url: "/api/leads", headers: { authorization: `Bearer ${token}` } });
    expect(ok.statusCode).toBe(200);
    expect(json(ok)).toHaveLength(1);
  });

  it("rejects a garbage bearer token", async () => {
    const r = await app.inject({ method: "GET", url: "/api/leads", headers: { authorization: "Bearer not.a.token" } });
    expect(r.statusCode).toBe(401);
  });
});

describe("auth disabled (no config) stays fully open", () => {
  it("serves protected routes without any token", async () => {
    const app = buildServer({ store: await storeWithRun(), runId: "r1" });
    await app.ready();
    expect((await app.inject({ method: "GET", url: "/api/leads" })).statusCode).toBe(200);
    // login route does not exist when auth is disabled
    expect((await app.inject({ method: "POST", url: "/api/login" })).statusCode).toBe(404);
  });
});
