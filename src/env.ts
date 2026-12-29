import "dotenv/config";
import { z } from "zod";

/** Coerce common truthy/falsey env strings (and real booleans) to boolean. */
const boolish = z
  .union([z.boolean(), z.string()])
  .transform((v) =>
    typeof v === "boolean" ? v : ["1", "true", "yes", "on"].includes(v.trim().toLowerCase()),
  );

const EnvSchema = z.object({
  // Optional: unset => in-memory repo (no DB needed for tests / sandbox slice).
  DATABASE_URL: z.string().optional(),
  BATCHDATA_API_KEY: z.string().default(""),
  BATCHDATA_SANDBOX: boolish.default(true),
  // Optional: unset => deterministic offline LLM fallback.
  ANTHROPIC_API_KEY: z.string().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-6"),
  SLICE_TOP_N: z.coerce.number().int().positive().default(25),
  // Optional per-run skip-trace cost cap. Unset => trace all ranked leads (topN).
  // Each trace is a paid call, so a live run should set this to bound spend.
  SLICE_MAX_TRACES: z.coerce.number().int().positive().optional(),
  // Data source for the pipeline: "batchdata" (default) or "county" (the free
  // county-direct path — Washoe assessor + recorder). County mode has no contacts.
  TMR_DATA_SOURCE: z.enum(["batchdata", "county"]).default("batchdata"),
  WASHOE_BULK_URL: z.string().optional(), // live assessor bulk; unset => county sandbox sample
  WASHOE_RECORDER_LIVE: boolish.default(false), // use the ToS-gated live recorder search
  // Dashboard auth (opt-in). All three must be set to enable login; otherwise
  // the API is open. AUTH_PASSWORD_HASH is a scrypt hash — `npm run hash-password`.
  AUTH_USERNAME: z.string().default(""),
  AUTH_PASSWORD_HASH: z.string().default(""),
  AUTH_SECRET: z.string().default(""),
  AUTH_TTL_HOURS: z.coerce.number().positive().default(12),
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = EnvSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL || undefined,
  BATCHDATA_API_KEY: process.env.BATCHDATA_API_KEY,
  BATCHDATA_SANDBOX: process.env.BATCHDATA_SANDBOX,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
  SLICE_TOP_N: process.env.SLICE_TOP_N,
  SLICE_MAX_TRACES: process.env.SLICE_MAX_TRACES,
  TMR_DATA_SOURCE: process.env.TMR_DATA_SOURCE,
  WASHOE_BULK_URL: process.env.WASHOE_BULK_URL,
  WASHOE_RECORDER_LIVE: process.env.WASHOE_RECORDER_LIVE,
  AUTH_USERNAME: process.env.AUTH_USERNAME,
  AUTH_PASSWORD_HASH: process.env.AUTH_PASSWORD_HASH,
  AUTH_SECRET: process.env.AUTH_SECRET,
  AUTH_TTL_HOURS: process.env.AUTH_TTL_HOURS,
});

/** Auth config when fully configured (all three set), else undefined → API open. */
export function authConfig(): { username: string; passwordHash: string; secret: string; ttlSec: number } | undefined {
  if (!env.AUTH_USERNAME || !env.AUTH_PASSWORD_HASH || !env.AUTH_SECRET) return undefined;
  return {
    username: env.AUTH_USERNAME,
    passwordHash: env.AUTH_PASSWORD_HASH,
    secret: env.AUTH_SECRET,
    ttlSec: Math.round(env.AUTH_TTL_HOURS * 60 * 60),
  };
}

/** True when no Anthropic key is configured — prose uses the offline fallback. */
export const isLlmOffline = (): boolean => env.ANTHROPIC_API_KEY.length === 0;

/** True when no database is configured — the pipeline uses the in-memory repo. */
export const isDbInMemory = (): boolean => !env.DATABASE_URL;
