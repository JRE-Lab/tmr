// src/server/seed.ts
// Runs the pipeline and persists it into a RunStore. `runIntoStore` is the
// reusable runner the API's "Run farm" button calls; `seedFromSandbox` wraps it
// to populate a fresh in-memory store at boot (no DB / no keys needed).

import { runSlice } from "../commands/run-slice";
import { InMemoryRunStore, type RunStore } from "../db/runs";
import type { ReportInput } from "../report/validation-report";

export async function runIntoStore(store: RunStore, startedAt: string, asOf?: Date): Promise<{ runId: string; report: ReportInput }> {
  // topN high so the dashboard shows the whole farm (not just the report's top 25).
  const report = await runSlice({ ...(asOf ? { asOf } : {}), topN: 1000 });
  const runId = `run-${report.runDate}`;

  await store.createRun({
    id: runId,
    status: "complete",
    dataMode: report.dataMode,
    llmMode: report.llmMode,
    model: report.model,
    farmName: report.farm.name,
    zips: report.farm.zips,
    scanned: report.counts.scanned,
    scored: report.counts.scored,
    contacted: report.counts.contacted,
    report,
    startedAt,
    finishedAt: startedAt,
  });

  await store.saveScoredLeads(
    report.ranked.map((lead, i) => ({
      runId,
      propertyId: lead.propertyId,
      rank: i + 1,
      traditional: lead.scores.traditional,
      creative: lead.scores.creative,
      topSignal: lead.topSignals[0],
      hasPhone: (lead.contact?.phones.length ?? 0) > 0,
      hasEmail: (lead.contact?.emails.length ?? 0) > 0,
      zip: lead.address.zip,
      lead,
      brief: report.briefs.find((b) => b.lead.propertyId === lead.propertyId)?.brief,
      outreach: report.outreach.find((o) => o.lead.propertyId === lead.propertyId)?.outreach,
      deal: report.deal && report.deal.lead.propertyId === lead.propertyId ? report.deal.result : undefined,
    })),
  );

  return { runId, report };
}

export async function seedFromSandbox(asOf?: Date): Promise<{ store: InMemoryRunStore; runId: string; report: ReportInput }> {
  const store = new InMemoryRunStore();
  const startedAt = asOf ? asOf.toISOString() : nowIso();
  const { runId, report } = await runIntoStore(store, startedAt, asOf);
  return { store, runId, report };
}

/**
 * Boot the dashboard against any RunStore: if it already holds runs (data
 * survived a restart, e.g. Postgres), reuse the latest; otherwise seed a fresh
 * sandbox run. Returns the runId the dashboard should show. Outcome labels live
 * in a separate store and persist regardless.
 */
export async function bootstrapStore(store: RunStore, startedAt: string, asOf?: Date): Promise<string> {
  const existing = await store.listRuns();
  if (existing.length > 0) return existing[0]!.id; // listRuns is newest-first
  const { runId } = await runIntoStore(store, startedAt, asOf);
  return runId;
}

function nowIso(): string {
  return new Date().toISOString();
}
