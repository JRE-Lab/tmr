// src/outcomes/store.ts
// Outcome labels: the agent's "what happened" on a lead (contacted / listed /
// closed / dead). These are property-level (persist across runs) and are the
// FIRST training labels for moving the score from hand-weighted to learned.

export const OUTCOME_STATUSES = ["none", "contacted", "listed", "closed", "dead"] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];

export function isOutcomeStatus(x: unknown): x is OutcomeStatus {
  return typeof x === "string" && (OUTCOME_STATUSES as readonly string[]).includes(x);
}

export interface OutcomeRecord {
  propertyId: string;
  status: OutcomeStatus;
  note?: string;
  updatedAt: string;
}

export interface OutcomeStore {
  record(propertyId: string, status: OutcomeStatus, note?: string, updatedAt?: string): Promise<void>;
  get(propertyId: string): Promise<OutcomeRecord | undefined>;
  all(): Promise<OutcomeRecord[]>;
}

export class InMemoryOutcomeStore implements OutcomeStore {
  private map = new Map<string, OutcomeRecord>();

  async record(propertyId: string, status: OutcomeStatus, note?: string, updatedAt?: string): Promise<void> {
    this.map.set(propertyId, { propertyId, status, note, updatedAt: updatedAt ?? new Date().toISOString() });
  }
  async get(propertyId: string): Promise<OutcomeRecord | undefined> {
    return this.map.get(propertyId);
  }
  async all(): Promise<OutcomeRecord[]> {
    return [...this.map.values()];
  }
}

// --- Postgres-backed outcome store -----------------------------------------
// These are THE training labels, so they must survive a container restart. Keyed
// by propertyId (one label per property, latest wins), upserted into `outcomes`.

import { eq } from "drizzle-orm";
import { outcomes as outcomesTable } from "../db/schema";
import { getDb } from "../db/client";

type DrizzleDb = { insert: (t: unknown) => any; select: (c?: unknown) => any };

function fromOutcomeRow(row: { propertyId: string; status: string; note: string | null; updatedAt: string }): OutcomeRecord {
  return { propertyId: row.propertyId, status: row.status as OutcomeStatus, note: row.note ?? undefined, updatedAt: row.updatedAt };
}

export class PgOutcomeStore implements OutcomeStore {
  constructor(private db: DrizzleDb) {}

  async record(propertyId: string, status: OutcomeStatus, note?: string, updatedAt?: string): Promise<void> {
    const row = { propertyId, status, note: note ?? null, updatedAt: updatedAt ?? new Date().toISOString() };
    await this.db
      .insert(outcomesTable)
      .values(row)
      .onConflictDoUpdate({ target: outcomesTable.propertyId, set: { status: row.status, note: row.note, updatedAt: row.updatedAt } });
  }
  async get(propertyId: string): Promise<OutcomeRecord | undefined> {
    const rows = await this.db.select().from(outcomesTable).where(eq(outcomesTable.propertyId, propertyId));
    return rows[0] ? fromOutcomeRow(rows[0]) : undefined;
  }
  async all(): Promise<OutcomeRecord[]> {
    const rows = await this.db.select().from(outcomesTable);
    return rows.map(fromOutcomeRow);
  }
}

export async function createOutcomeStore(databaseUrl?: string): Promise<OutcomeStore> {
  if (!databaseUrl) return new InMemoryOutcomeStore();
  const { db } = await getDb(databaseUrl);
  return new PgOutcomeStore(db as unknown as DrizzleDb);
}
