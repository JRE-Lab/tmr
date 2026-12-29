// src/db/client.ts
// One memoized Postgres connection + Drizzle db shared by every Pg store (runs,
// outcomes), so a process opens a single pool rather than one per store. Also
// owns boot-time schema creation: idempotent CREATE TABLE IF NOT EXISTS DDL that
// matches src/db/schema.ts, so a fresh Postgres volume is usable without a
// separate migration step (the single-container deploy has no migrate pipeline).

import { runs, runStages, scoredLeads, outcomes, properties, users } from "./schema";

const schema = { runs, runStages, scoredLeads, outcomes, properties, users };

let cached: { url: string; sql: PgSql; db: unknown } | undefined;

// Minimal structural type for the postgres-js tagged-template client we use.
type PgSql = ((...args: unknown[]) => Promise<unknown>) & { unsafe: (q: string) => Promise<unknown> };

export async function getDb(databaseUrl: string): Promise<{ sql: PgSql; db: unknown }> {
  if (cached && cached.url === databaseUrl) return cached;
  const [{ drizzle }, postgresMod] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("postgres"),
  ]);
  const sql = (postgresMod.default as unknown as (u: string, o?: unknown) => PgSql)(databaseUrl, { max: 5 });
  const db = drizzle(sql as never, { schema });
  cached = { url: databaseUrl, sql, db };
  return cached;
}

const DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS properties (
     property_id text PRIMARY KEY, zip text NOT NULL, city text NOT NULL, state text NOT NULL,
     estimated_value integer, data jsonb NOT NULL, updated_at timestamp NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS runs (
     id text PRIMARY KEY, status text NOT NULL, data_mode text NOT NULL, llm_mode text NOT NULL,
     model text NOT NULL, farm_name text NOT NULL, zips jsonb NOT NULL,
     scanned integer NOT NULL DEFAULT 0, scored integer NOT NULL DEFAULT 0, contacted integer NOT NULL DEFAULT 0,
     report jsonb, error text, started_at timestamp NOT NULL, finished_at timestamp)`,
  `CREATE TABLE IF NOT EXISTS run_stages (
     id text PRIMARY KEY, run_id text NOT NULL, stage text NOT NULL, status text NOT NULL,
     started_at timestamp, finished_at timestamp)`,
  `CREATE TABLE IF NOT EXISTS scored_leads (
     id text PRIMARY KEY, run_id text NOT NULL, property_id text NOT NULL, rank integer NOT NULL,
     traditional integer NOT NULL, creative integer NOT NULL, top_signal text,
     has_phone boolean NOT NULL DEFAULT false, has_email boolean NOT NULL DEFAULT false, zip text NOT NULL,
     lead jsonb NOT NULL, brief jsonb, outreach jsonb, deal jsonb)`,
  `CREATE TABLE IF NOT EXISTS users (
     id text PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL,
     role text NOT NULL DEFAULT 'agent', created_at timestamp NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS outcomes (
     property_id text PRIMARY KEY, status text NOT NULL, note text, updated_at timestamp NOT NULL)`,
];

/** Create any missing tables. Idempotent; safe to run on every boot. */
export async function ensureSchema(databaseUrl: string): Promise<void> {
  const { sql } = await getDb(databaseUrl);
  for (const stmt of DDL) await sql.unsafe(stmt);
}
