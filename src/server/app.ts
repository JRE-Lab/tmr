// src/server/app.ts
// Fastify API over the engine. Reads persisted run data and serves the JSON the
// dashboard needs. The engine stays the source of truth: scores come from the
// stored ScoredLead, the breakdown from scoreBreakdown(), picks from
// selectDailyPicks(), band/quadrant from interpret — no recomputation here.

import Fastify, { type FastifyInstance } from "fastify";
import type { RunStore } from "../db/runs";
import type { ScoredLead } from "../types/lead";
import { runIntoStore } from "./seed";
import { verifyPassword } from "../auth/password";
import { signToken, verifyToken } from "../auth/token";
import { scoreBreakdown } from "../scoring/breakdown";
import { leadQuality } from "../scoring/quality";
import { selectDailyPicks } from "../picks/daily";
import { computeMovers } from "../picks/movers";
import { InMemoryOutcomeStore, isOutcomeStatus, type OutcomeStore } from "../outcomes/store";
import { calibrate } from "../calibration/calibrate";
import {
  TRADITIONAL_BANDS,
  CREATIVE_LEVELS,
  QUADRANTS,
  quadrant,
  classifyTraditional,
  classifyCreative,
  type QuadrantKey,
} from "../scoring/interpret";

function pickView(lead: ScoredLead, priority: number, primary: boolean, contactable: boolean) {
  return {
    propertyId: lead.propertyId,
    address: lead.address,
    owner: lead.owner.names.join(" & ") || "unknown",
    traditional: lead.scores.traditional,
    creative: lead.scores.creative,
    topSignal: lead.topSignals[0] ?? null,
    priority,
    primary,
    contactable,
    phones: lead.contact?.phones ?? [],
    emails: lead.contact?.emails ?? [],
  };
}

/** Single-operator credentials. When omitted, the API is fully open (dev/sandbox). */
export interface AuthConfig {
  username: string;
  passwordHash: string; // scrypt$… (see src/auth/password.ts)
  secret: string; // HMAC signing secret for session tokens
  ttlSec?: number; // token lifetime; default 12h
}

export interface ServerCtx {
  store: RunStore;
  runId: string;
  outcomes?: OutcomeStore;
  /** Trigger a run; returns the new runId. Defaults to running the pipeline into the store. */
  runFarm?: () => Promise<string>;
  /** Enable login + bearer-token protection. Omit to leave the API open. */
  auth?: AuthConfig;
}

const nowSec = () => Math.floor(Date.now() / 1000);

export function buildServer(ctx: ServerCtx): FastifyInstance {
  const app = Fastify({ logger: false });
  const store = ctx.store;
  const outcomes = ctx.outcomes ?? new InMemoryOutcomeStore();
  const runFarm = ctx.runFarm ?? (async () => (await runIntoStore(ctx.store, new Date().toISOString())).runId);

  // --- Auth (opt-in) --------------------------------------------------------
  // /api/health and /api/login stay public; static assets (non-/api) are never
  // gated so the login page itself can load. Everything else needs a token.
  if (ctx.auth) {
    const auth = ctx.auth;
    const ttl = auth.ttlSec ?? 12 * 60 * 60;

    app.post("/api/login", async (req, reply) => {
      const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
      const u = typeof body.username === "string" ? body.username : "";
      const p = typeof body.password === "string" ? body.password : "";
      if (u !== auth.username || !verifyPassword(p, auth.passwordHash)) {
        reply.code(401);
        return { error: "invalid credentials" };
      }
      return { token: signToken(u, auth.secret, ttl, nowSec()), expiresIn: ttl, user: u };
    });

    app.addHook("onRequest", async (req, reply) => {
      const path = req.url.split("?")[0]!;
      if (!path.startsWith("/api")) return; // SPA assets / index.html
      if (path === "/api/health" || path === "/api/login") return; // public
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
      if (!token || !verifyToken(token, auth.secret, nowSec())) {
        reply.code(401).send({ error: "unauthorized" });
      }
    });
  }

  app.get("/api/health", async () => ({ ok: true }));

  app.post("/api/runs", async () => {
    const runId = await runFarm();
    ctx.runId = runId; // switch the dashboard to the fresh run
    const run = await store.getRun(runId);
    return {
      ok: true,
      runId,
      counts: run ? { scanned: run.scanned, scored: run.scored, contacted: run.contacted } : null,
      startedAt: run?.startedAt ?? null,
    };
  });

  app.get("/api/overview", async () => {
    const run = await store.getRun(ctx.runId);
    const recs = await store.getScoredLeads(ctx.runId);
    const leads = recs.map((r) => r.lead);

    const mix: Record<QuadrantKey, number> = { golden_handcuffs: 0, hot_both: 0, distress_retail: 0, cold: 0 };
    for (const l of leads) mix[quadrant(l.scores.traditional, l.scores.creative)] += 1;

    const picks = selectDailyPicks(leads).map((p) => pickView(p.lead, p.priority, p.primary, p.contactable));

    return {
      run: run && {
        id: run.id,
        dataMode: run.dataMode,
        llmMode: run.llmMode,
        model: run.model,
        farmName: run.farmName,
        zips: run.zips,
        startedAt: run.startedAt,
      },
      counts: run ? { scanned: run.scanned, scored: run.scored, contacted: run.contacted } : { scanned: 0, scored: 0, contacted: 0 },
      scatter: leads.map((l) => ({
        propertyId: l.propertyId,
        address: l.address,
        estimatedValue: l.property.estimatedValue ?? null,
        traditional: l.scores.traditional,
        creative: l.scores.creative,
        topSignal: l.topSignals[0] ?? null,
        quadrant: quadrant(l.scores.traditional, l.scores.creative),
      })),
      quadrantMix: mix,
      picks,
      guide: { traditionalBands: TRADITIONAL_BANDS, creativeLevels: CREATIVE_LEVELS, quadrants: QUADRANTS },
    };
  });

  app.get("/api/leads", async () => {
    const recs = await store.getScoredLeads(ctx.runId);
    const outById = new Map((await outcomes.all()).map((o) => [o.propertyId, o.status]));
    return recs.map((r) => ({
      propertyId: r.propertyId,
      rank: r.rank,
      lat: r.lead.geo?.lat ?? null,
      lng: r.lead.geo?.lng ?? null,
      outcome: outById.get(r.propertyId) ?? null,
      confidence: leadQuality(r.lead).confidence,
      address: r.lead.address,
      owner: r.lead.owner.names.join(" & ") || "unknown",
      entityType: r.lead.owner.entityType,
      traditional: r.traditional,
      creative: r.creative,
      topSignal: r.topSignal ?? null,
      structures: r.lead.creativeStructures ?? [],
      hasPhone: r.hasPhone,
      hasEmail: r.hasEmail,
      estimatedValue: r.lead.property.estimatedValue ?? null,
      band: classifyTraditional(r.traditional).key,
      creativeLevel: classifyCreative(r.creative).key,
      quadrant: quadrant(r.traditional, r.creative),
    }));
  });

  app.get("/api/leads/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const rec = await store.getScoredLead(ctx.runId, id);
    if (!rec) {
      reply.code(404);
      return { error: "lead not found" };
    }
    return {
      lead: rec.lead,
      breakdown: scoreBreakdown(rec.lead),
      quality: leadQuality(rec.lead),
      outcome: (await outcomes.get(id)) ?? null,
      contact: rec.lead.contact ?? null,
      comps: rec.lead.comps ?? [],
      brief: rec.brief ?? null,
      outreach: rec.outreach ?? null,
      deal: rec.deal ?? null,
    };
  });

  app.post("/api/leads/:id/outcome", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as { status?: unknown; note?: unknown };
    if (!isOutcomeStatus(body.status)) {
      reply.code(400);
      return { error: "invalid status", allowed: ["none", "contacted", "listed", "closed", "dead"] };
    }
    const note = typeof body.note === "string" ? body.note : undefined;
    await outcomes.record(id, body.status, note);
    return { ok: true, outcome: await outcomes.get(id) };
  });

  app.get("/api/picks", async () => {
    const recs = await store.getScoredLeads(ctx.runId);
    return selectDailyPicks(recs.map((r) => r.lead)).map((p) => pickView(p.lead, p.priority, p.primary, p.contactable));
  });

  // Movers: what changed between the two most recent runs (score deltas + newly
  // fired signals). Empty until at least two runs exist.
  app.get("/api/movers", async () => {
    const runs = await store.listRuns(); // newest-first
    if (runs.length < 2) return { from: null, to: runs[0]?.id ?? null, movers: [] };
    const [latestRun, priorRun] = runs;
    const [latest, prior] = await Promise.all([
      store.getScoredLeads(latestRun!.id),
      store.getScoredLeads(priorRun!.id),
    ]);
    return { from: priorRun!.id, to: latestRun!.id, movers: computeMovers(latest, prior) };
  });

  // Calibration: does the (rule-based) score actually predict outcomes? Reports
  // conversion lift by band once enough labels exist. The engine does NOT yet
  // retrain on this — it's the measurement that tells us when/where to.
  app.get("/api/calibration", async () => {
    const recs = await store.getScoredLeads(ctx.runId);
    const outById = new Map((await outcomes.all()).map((o) => [o.propertyId, o.status]));
    return calibrate(recs.map((r) => ({ traditional: r.traditional, creative: r.creative, outcome: outById.get(r.propertyId) ?? null })));
  });

  return app;
}
