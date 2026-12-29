// src/db/schema.ts
// Drizzle/Postgres schema. The normalized property is stored as JSONB with a
// few promoted columns for indexing/filtering. Generate SQL with `npm run
// db:generate` and apply with `npm run db:push`.

import { pgTable, text, integer, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
import type { NormalizedProperty } from "../types/property";
import type { ScoredLead } from "../types/lead";

export const properties = pgTable("properties", {
  propertyId: text("property_id").primaryKey(),
  zip: text("zip").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  estimatedValue: integer("estimated_value"),
  data: jsonb("data").$type<NormalizedProperty>().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type PropertyRow = typeof properties.$inferSelect;

// --- Dashboard tables -------------------------------------------------------

export const runs = pgTable("runs", {
  id: text("id").primaryKey(),
  status: text("status").notNull(), // queued | running | complete | error
  dataMode: text("data_mode").notNull(),
  llmMode: text("llm_mode").notNull(),
  model: text("model").notNull(),
  farmName: text("farm_name").notNull(),
  zips: jsonb("zips").$type<string[]>().notNull(),
  scanned: integer("scanned").notNull().default(0),
  scored: integer("scored").notNull().default(0),
  contacted: integer("contacted").notNull().default(0),
  report: jsonb("report"), // ReportInput, set on completion
  error: text("error"),
  startedAt: timestamp("started_at", { mode: "string" }).notNull(),
  finishedAt: timestamp("finished_at", { mode: "string" }),
});

export const runStages = pgTable("run_stages", {
  id: text("id").primaryKey(), // `${runId}:${stage}`
  runId: text("run_id").notNull(),
  stage: text("stage").notNull(),
  status: text("status").notNull(), // pending | running | done | error
  startedAt: timestamp("started_at", { mode: "string" }),
  finishedAt: timestamp("finished_at", { mode: "string" }),
});

export const scoredLeads = pgTable("scored_leads", {
  id: text("id").primaryKey(), // `${runId}:${propertyId}`
  runId: text("run_id").notNull(),
  propertyId: text("property_id").notNull(),
  rank: integer("rank").notNull(),
  traditional: integer("traditional").notNull(),
  creative: integer("creative").notNull(),
  topSignal: text("top_signal"),
  hasPhone: boolean("has_phone").notNull().default(false),
  hasEmail: boolean("has_email").notNull().default(false),
  zip: text("zip").notNull(),
  lead: jsonb("lead").$type<ScoredLead>().notNull(),
  brief: jsonb("brief"),
  outreach: jsonb("outreach"),
  deal: jsonb("deal"),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("agent"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Outcome labels per property (persist across runs) — the first training labels.
export const outcomes = pgTable("outcomes", {
  propertyId: text("property_id").primaryKey(),
  status: text("status").notNull(), // contacted | listed | closed | dead | none
  note: text("note"),
  updatedAt: timestamp("updated_at", { mode: "string" }).notNull(),
});
