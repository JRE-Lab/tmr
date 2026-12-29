// src/db/runs.ts
// Persistence for dashboard runs + scored leads + per-stage progress. Behind a
// single RunStore interface: InMemoryRunStore backs tests and the no-DB path;
// PgRunStore is the Drizzle/Postgres implementation. Mirrors src/db/repo.ts.

import { eq, sql } from "drizzle-orm";
import type { ScoredLead } from "../types/lead";
import { runs, runStages, scoredLeads } from "./schema";
import { getDb } from "./client";

export interface RunRecord {
  id: string;
  status: "queued" | "running" | "complete" | "error";
  dataMode: string;
  llmMode: string;
  model: string;
  farmName: string;
  zips: string[];
  scanned: number;
  scored: number;
  contacted: number;
  report?: unknown;
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface ScoredLeadRecord {
  runId: string;
  propertyId: string;
  rank: number;
  traditional: number;
  creative: number;
  topSignal?: string;
  hasPhone: boolean;
  hasEmail: boolean;
  zip: string;
  lead: ScoredLead;
  brief?: unknown;
  outreach?: unknown;
  deal?: unknown;
}

export interface StageRecord {
  runId: string;
  stage: string;
  status: "pending" | "running" | "done" | "error";
  startedAt?: string;
  finishedAt?: string;
}

export interface RunStore {
  createRun(r: RunRecord): Promise<void>;
  updateRun(id: string, patch: Partial<RunRecord>): Promise<void>;
  getRun(id: string): Promise<RunRecord | undefined>;
  listRuns(): Promise<RunRecord[]>;
  saveScoredLeads(records: ScoredLeadRecord[]): Promise<void>;
  getScoredLeads(runId: string): Promise<ScoredLeadRecord[]>;
  getScoredLead(runId: string, propertyId: string): Promise<ScoredLeadRecord | undefined>;
  upsertStage(s: StageRecord): Promise<void>;
  getStages(runId: string): Promise<StageRecord[]>;
}

export class InMemoryRunStore implements RunStore {
  private runsById = new Map<string, RunRecord>();
  private leads = new Map<string, ScoredLeadRecord>(); // `${runId}:${propertyId}`
  private stages = new Map<string, StageRecord>(); // `${runId}:${stage}`
  private stageOrder: string[] = [];

  async createRun(r: RunRecord): Promise<void> {
    this.runsById.set(r.id, { ...r });
  }
  async updateRun(id: string, patch: Partial<RunRecord>): Promise<void> {
    const cur = this.runsById.get(id);
    if (cur) this.runsById.set(id, { ...cur, ...patch });
  }
  async getRun(id: string): Promise<RunRecord | undefined> {
    const r = this.runsById.get(id);
    return r ? { ...r } : undefined;
  }
  async listRuns(): Promise<RunRecord[]> {
    return [...this.runsById.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }
  async saveScoredLeads(records: ScoredLeadRecord[]): Promise<void> {
    for (const r of records) this.leads.set(`${r.runId}:${r.propertyId}`, { ...r });
  }
  async getScoredLeads(runId: string): Promise<ScoredLeadRecord[]> {
    return [...this.leads.values()].filter((l) => l.runId === runId).sort((a, b) => a.rank - b.rank);
  }
  async getScoredLead(runId: string, propertyId: string): Promise<ScoredLeadRecord | undefined> {
    return this.leads.get(`${runId}:${propertyId}`);
  }
  async upsertStage(s: StageRecord): Promise<void> {
    const key = `${s.runId}:${s.stage}`;
    if (!this.stages.has(key)) this.stageOrder.push(key);
    const cur = this.stages.get(key);
    this.stages.set(key, { ...cur, ...s });
  }
  async getStages(runId: string): Promise<StageRecord[]> {
    return this.stageOrder
      .map((k) => this.stages.get(k)!)
      .filter((s) => s.runId === runId);
  }
}

type DrizzleDb = { insert: (t: any) => any; select: (c?: any) => any; update: (t: any) => any };

export class PgRunStore implements RunStore {
  constructor(private db: DrizzleDb) {}

  async createRun(r: RunRecord): Promise<void> {
    const row = toRunRow(r);
    // Run ids are date-based, so re-running the farm same day re-uses the id —
    // upsert (matching the in-memory overwrite semantics) instead of throwing.
    await this.db.insert(runs).values(row).onConflictDoUpdate({ target: runs.id, set: row });
  }
  async updateRun(id: string, patch: Partial<RunRecord>): Promise<void> {
    await this.db.update(runs).set(toRunRow(patch as RunRecord, true)).where(eq(runs.id, id));
  }
  async getRun(id: string): Promise<RunRecord | undefined> {
    const rows = await this.db.select().from(runs).where(eq(runs.id, id));
    return rows[0] ? fromRunRow(rows[0]) : undefined;
  }
  async listRuns(): Promise<RunRecord[]> {
    const rows = await this.db.select().from(runs);
    return rows.map(fromRunRow).sort((a: RunRecord, b: RunRecord) => b.startedAt.localeCompare(a.startedAt));
  }
  async saveScoredLeads(records: ScoredLeadRecord[]): Promise<void> {
    if (!records.length) return;
    const rows = records.map((r) => ({ id: `${r.runId}:${r.propertyId}`, ...r }));
    await this.db
      .insert(scoredLeads)
      .values(rows)
      .onConflictDoUpdate({
        target: scoredLeads.id,
        set: {
          rank: sql`excluded.rank`,
          traditional: sql`excluded.traditional`,
          creative: sql`excluded.creative`,
          topSignal: sql`excluded.top_signal`,
          hasPhone: sql`excluded.has_phone`,
          hasEmail: sql`excluded.has_email`,
          lead: sql`excluded.lead`,
          brief: sql`excluded.brief`,
          outreach: sql`excluded.outreach`,
          deal: sql`excluded.deal`,
        },
      });
  }
  async getScoredLeads(runId: string): Promise<ScoredLeadRecord[]> {
    const rows = await this.db.select().from(scoredLeads).where(eq(scoredLeads.runId, runId));
    return rows.map(stripId).sort((a: ScoredLeadRecord, b: ScoredLeadRecord) => a.rank - b.rank);
  }
  async getScoredLead(runId: string, propertyId: string): Promise<ScoredLeadRecord | undefined> {
    const rows = await this.db.select().from(scoredLeads).where(eq(scoredLeads.id, `${runId}:${propertyId}`));
    return rows[0] ? stripId(rows[0]) : undefined;
  }
  async upsertStage(s: StageRecord): Promise<void> {
    await this.db
      .insert(runStages)
      .values({ id: `${s.runId}:${s.stage}`, ...s })
      .onConflictDoUpdate({ target: runStages.id, set: { status: s.status, startedAt: s.startedAt, finishedAt: s.finishedAt } });
  }
  async getStages(runId: string): Promise<StageRecord[]> {
    const rows = await this.db.select().from(runStages).where(eq(runStages.runId, runId));
    return rows.map(({ id, ...rest }: any) => rest as StageRecord);
  }
}

function toRunRow(r: Partial<RunRecord>, partial = false): any {
  const row: any = { ...r };
  if (!partial) row.id = r.id;
  return row;
}
function fromRunRow(row: any): RunRecord {
  return { ...row, report: row.report ?? undefined, finishedAt: row.finishedAt ?? undefined, error: row.error ?? undefined };
}
function stripId({ id, ...rest }: any): ScoredLeadRecord {
  return rest as ScoredLeadRecord;
}

export async function createRunStore(databaseUrl?: string): Promise<RunStore> {
  if (!databaseUrl) return new InMemoryRunStore();
  const { db } = await getDb(databaseUrl);
  return new PgRunStore(db as unknown as DrizzleDb);
}
