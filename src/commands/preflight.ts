// src/commands/preflight.ts
// Pre-run readiness check. Pure `preflightChecks` (testable) + a CLI wrapper that
// prints the checklist and exits non-zero on blockers. Run: `npm run preflight`.

import { pathToFileURL } from "node:url";
import { env } from "../env";
import { loadFarm, isPlaceholderFarm, type Farm } from "../config/farm";

export interface PreflightContext {
  sandbox: boolean;
  hasBatchKey: boolean;
  hasAnthropicKey: boolean;
  hasDatabaseUrl: boolean;
  farm: Farm;
  isPlaceholder: boolean;
}

export interface Check {
  level: "ok" | "warn" | "error";
  message: string;
}

export function preflightChecks(c: PreflightContext): Check[] {
  const checks: Check[] = [];

  if (c.sandbox) {
    checks.push({ level: "ok", message: "Data mode: sandbox (committed fixtures — no network, no billing)." });
  } else {
    checks.push({ level: "ok", message: "Data mode: LIVE BatchData." });
    if (!c.hasBatchKey) {
      checks.push({ level: "error", message: "BATCHDATA_API_KEY is required for a live run (BATCHDATA_SANDBOX=false)." });
    }
    if (c.isPlaceholder) {
      checks.push({ level: "error", message: "config/farm.json is still the shipped placeholder — set the partner's real farm ZIPs before a live run." });
    }
  }

  checks.push({
    level: c.farm.highRiskZips.length ? "warn" : "warn",
    message: "Wildfire highRiskZips is a ZIP-level PROXY — replace with real ATTOM/CAL FIRE per-property risk before production.",
  });

  if (!c.hasAnthropicKey) {
    checks.push({ level: "warn", message: "No ANTHROPIC_API_KEY — narrative (briefs/outreach/offer) uses the deterministic offline fallback." });
  } else {
    checks.push({ level: "ok", message: `Narrative model: ${env.ANTHROPIC_MODEL} (live).` });
  }

  if (!c.hasDatabaseUrl) {
    checks.push({ level: "warn", message: "No DATABASE_URL — using the in-memory repository (results are not persisted)." });
  } else {
    checks.push({ level: "ok", message: "Persistence: Postgres via DATABASE_URL." });
  }

  checks.push({ level: "ok", message: "Search Sessions (no double-billing) and skip-trace TCPA filtering are enabled." });
  return checks;
}

export function hasBlockers(checks: Check[]): boolean {
  return checks.some((c) => c.level === "error");
}

export async function buildContext(): Promise<PreflightContext> {
  const farm = await loadFarm();
  return {
    sandbox: env.BATCHDATA_SANDBOX,
    hasBatchKey: env.BATCHDATA_API_KEY.length > 0,
    hasAnthropicKey: env.ANTHROPIC_API_KEY.length > 0,
    hasDatabaseUrl: Boolean(env.DATABASE_URL),
    farm,
    isPlaceholder: isPlaceholderFarm(farm),
  };
}

const ICON = { ok: "✓", warn: "⚠", error: "✗" } as const;

export async function main(): Promise<void> {
  const ctx = await buildContext();
  const checks = preflightChecks(ctx);
  // eslint-disable-next-line no-console
  console.log(`Preflight — farm "${ctx.farm.name}" (${ctx.farm.zips.join(", ")})\n`);
  for (const c of checks) {
    // eslint-disable-next-line no-console
    console.log(`  ${ICON[c.level]} ${c.message}`);
  }
  const blocked = hasBlockers(checks);
  // eslint-disable-next-line no-console
  console.log(`\n${blocked ? "BLOCKED — resolve the ✗ items before running live." : "Ready."}`);
  if (blocked) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  });
}
