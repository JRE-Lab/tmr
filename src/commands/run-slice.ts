// src/commands/run-slice.ts
// Thin-slice orchestration. Each stage is an already-tested module; this file
// only wires them together and selects what to narrate. Pipeline:
//   load farm -> ingest (BatchData) -> normalize/persist -> score (signals +
//   dual propensity) -> rank -> top N -> skip-trace -> pick 5 brief leads
//   (>=1 insurance-distress, >=1 creative) -> briefs -> 2 outreach -> Deal
//   Architect on the top creative lead -> render report.

import { pathToFileURL } from "node:url";
import { env, isLlmOffline } from "../env";
import { loadFarm, isPlaceholderFarm } from "../config/farm";
import { preflightChecks, hasBlockers } from "./preflight";
import { BatchDataClient } from "../data/batchdata";
import { batchDataLoader, countyLoader, type PropertyLoader } from "../data/loaders";
import { createRepo } from "../db/repo";
import { buildSignalContext, familyASignals } from "../signals/family-a";
import { insuranceDistressSignal } from "../signals/insurance-distress";
import { creativeFit } from "../signals/creative-fit";
import { mlsHistorySignals } from "../signals/mls-history";
import { foreclosureSignal } from "../signals/foreclosure";
import { scoreLead, topSignals } from "../scoring/score";
import { decorrelateSignals } from "../scoring/decorrelate";
import { enrichContact } from "../enrich/skiptrace";
import { geocodeAddress } from "../enrich/geocode";
import { buildBrief } from "../intelligence/brief";
import { buildOutreach } from "../outreach/sequence";
import { dealArchitect } from "../deal/architect";
import { writeValidationReport, type ReportInput } from "../report/validation-report";
import type { NormalizedProperty } from "../types/property";
import type { ScoredLead } from "../types/lead";

const OUT_PATH = "out/validation-report.md";

/** Deterministic per-property scoring: signals + dual propensity. No LLM. */
export function scoreProperty(p: NormalizedProperty, asOf: Date): ScoredLead {
  const ctx = buildSignalContext(p, asOf);
  const familyA = familyASignals(ctx);
  const insurance = insuranceDistressSignal({
    wildfireRiskScore: p.wildfireRiskScore,
    hasMortgage: ctx.loan.hasOpenLien,
  });
  const cf = creativeFit({
    hasOpenLien: ctx.loan.hasOpenLien,
    loanType: ctx.loan.loanType,
    estimatedRate: ctx.loan.estimatedRate,
    equityPercent: ctx.equityPercent,
  });
  const mls = p.mlsHistory ? mlsHistorySignals(p.mlsHistory, asOf) : [];
  const foreclosure = foreclosureSignal(p.foreclosure, asOf);
  const rawSignals = [
    ...familyA,
    ...(insurance ? [insurance] : []),
    ...(foreclosure ? [foreclosure] : []),
    ...mls,
  ];
  const signals = decorrelateSignals(rawSignals); // discount overlapping signals
  const scores = scoreLead({ signals, creativeScore: cf.creativeScore });

  return {
    propertyId: p.propertyId,
    address: p.address,
    geo: p.geo,
    owner: {
      names: ctx.owner.names,
      entityType: ctx.owner.entityType,
      absentee: ctx.owner.absentee,
      mailingZip: ctx.owner.mailingZip,
    },
    property: {
      estimatedValue: p.estimatedValue,
      yearBuilt: p.yearBuilt,
      ownershipYears: ctx.ownershipYears,
      equityPercent: ctx.equityPercent,
      wildfireRiskScore: p.wildfireRiskScore,
    },
    loan: ctx.loan,
    signals,
    scores,
    topSignals: topSignals(signals),
    creativeStructures: cf.structures,
    comps: p.comps,
  };
}

/**
 * Choose the leads to write briefs for: ensure at least one insurance_distress
 * and at least one creative (creativeScore > 0) lead are included when present,
 * then fill the rest by traditional score.
 */
export function selectBriefLeads(leads: ScoredLead[], n = 5): ScoredLead[] {
  const byTraditional = [...leads].sort((a, b) => b.scores.traditional - a.scores.traditional);
  const picks = new Map<string, ScoredLead>();
  const insurance = leads.find((l) => l.signals.some((s) => s.key === "insurance_distress"));
  const creative = leads.find((l) => l.scores.creative > 0);
  if (insurance) picks.set(insurance.propertyId, insurance);
  if (creative) picks.set(creative.propertyId, creative);
  for (const l of byTraditional) {
    if (picks.size >= n) break;
    picks.set(l.propertyId, l);
  }
  return [...picks.values()].slice(0, n);
}

/** Build a Deal Architect input from a lead's best creative structure (or null). */
export function buildDealInput(lead: ScoredLead): any | null {
  const structures = lead.creativeStructures ?? [];
  const value = lead.property.estimatedValue;
  if (!value) return null;
  const offerPrice = Math.round((value * 0.95) / 1000) * 1000; // assumption: ~5% discount offer
  const balance = lead.loan?.balance;
  const rate = lead.loan?.estimatedRate;

  // Assumption first (a govt-backed loan is the strongest play — inherit the real
  // low rate), then wrap (high equity), then subject_to (low equity), then seller-finance.
  if (structures.includes("assumption") && balance && rate !== undefined && offerPrice > balance) {
    return { structure: "assumption", estimatedValue: value, offerPrice, mortgageBalance: balance, loanRate: rate, termYears: 30 };
  }
  if (structures.includes("wrap") && balance && rate !== undefined && offerPrice > balance) {
    // Wrap rate assumption: a 2-pt spread over the underlying note (typical wrap pricing).
    return {
      structure: "wrap",
      estimatedValue: value,
      offerPrice,
      downPayment: Math.round(value * 0.1),
      mortgageBalance: balance,
      underlyingRate: rate,
      wrapRate: Math.round((rate + 2) * 100) / 100,
      termYears: 30,
      underlyingMonthlyPayment: lead.loan?.estimatedMonthlyPayment,
    };
  }
  if (structures.includes("subject_to") && balance && offerPrice > balance) {
    // Only a clean subject_to: the offer must exceed the loan balance so there is
    // positive equity to pay the seller (never a negative cash-to-seller figure).
    return { structure: "subject_to", estimatedValue: value, mortgageBalance: balance, offerPrice };
  }
  if (structures.includes("seller_finance")) {
    return { structure: "seller_finance", price: value, downPayment: Math.round(value * 0.1), rate: 7, termYears: 30 };
  }
  return null;
}

/** Highest-creative lead that has a Deal-Architect-supported structure. */
export function pickDealLead(leads: ScoredLead[]): { lead: ScoredLead; input: any } | null {
  const candidates = [...leads].filter((l) => l.scores.creative > 0).sort((a, b) => b.scores.creative - a.scores.creative);
  for (const lead of candidates) {
    const input = buildDealInput(lead);
    if (input) return { lead, input };
  }
  return null;
}

function tagFor(lead: ScoredLead): string {
  if (lead.signals.some((s) => s.key === "insurance_distress")) return "Insurance-distress lead";
  if (lead.scores.creative > 0 && (lead.creativeStructures?.length ?? 0) > 0) return "Creative / golden-handcuffs lead";
  return "Top traditional lead";
}

export interface SliceDeps {
  client?: BatchDataClient;
  asOf?: Date;
  topN?: number;
  farmPath?: string;
  /** Per-run skip-trace cost cap (overrides env.SLICE_MAX_TRACES). */
  maxTraces?: number;
  /** Override the data source (else chosen from env.TMR_DATA_SOURCE). */
  loader?: PropertyLoader;
}

/** Choose the data source: county-direct or BatchData (default), from env. */
function defaultLoader(deps: SliceDeps): PropertyLoader {
  if (env.TMR_DATA_SOURCE === "county") {
    return countyLoader({
      ...(env.WASHOE_BULK_URL ? { bulkUrl: env.WASHOE_BULK_URL } : {}),
      recorderLive: env.WASHOE_RECORDER_LIVE,
    });
  }
  const client = deps.client ?? new BatchDataClient({ apiKey: env.BATCHDATA_API_KEY, sandbox: env.BATCHDATA_SANDBOX });
  return batchDataLoader(client, env.BATCHDATA_SANDBOX);
}

export async function runSlice(deps: SliceDeps = {}): Promise<ReportInput> {
  const farm = await loadFarm(deps.farmPath);
  const asOf = deps.asOf ?? new Date();
  const topN = deps.topN ?? env.SLICE_TOP_N;
  const highRiskZips = farm.highRiskZips;

  const loader = deps.loader ?? defaultLoader(deps);

  // Fail fast on a live BatchData run that isn't actually ready (missing key /
  // placeholder farm). County mode has its own gating and is skipped here.
  if (env.TMR_DATA_SOURCE !== "county" && !env.BATCHDATA_SANDBOX) {
    const blockers = preflightChecks({
      sandbox: false,
      hasBatchKey: env.BATCHDATA_API_KEY.length > 0,
      hasAnthropicKey: env.ANTHROPIC_API_KEY.length > 0,
      hasDatabaseUrl: Boolean(env.DATABASE_URL),
      farm,
      isPlaceholder: isPlaceholderFarm(farm),
    }).filter((c) => c.level === "error");
    if (hasBlockers(blockers)) {
      throw new Error("Live run blocked (run `npm run preflight`):\n" + blockers.map((b) => `  - ${b.message}`).join("\n"));
    }
  }

  // Ingest + normalize + enrich via the chosen source (BatchData or county-direct).
  const normalized = await loader.load(farm, asOf);

  // Persist (Postgres if configured, else in-memory).
  const repo = await createRepo(env.DATABASE_URL);
  await repo.upsertProperties(normalized);

  // Score + rank (dual propensity sum).
  const scored = normalized
    .map((p) => scoreProperty(p, asOf))
    .sort((a, b) => b.scores.traditional + b.scores.creative - (a.scores.traditional + a.scores.creative));
  const top = scored.slice(0, topN);

  // Ranked parcels may arrive without vendor lat/lng — geocode with the free
  // Census geocoder so they still pin on the map (bounded by topN). The BatchData
  // sandbox already carries synthetic geo, so the loader gates this.
  if (loader.geocodeMissing) {
    for (const lead of top) {
      if (lead.geo) continue;
      const g = await geocodeAddress({
        street: lead.address.line1,
        city: lead.address.city,
        state: lead.address.state,
        zip: lead.address.zip,
      });
      if (g) lead.geo = g;
    }
  }

  // Skip-trace the ranked set (TCPA filter inside enrichContact), bounded by the
  // per-run cost cap. Only when the source has contacts — county data does not.
  let contacted = 0;
  if (loader.skipTrace) {
    const traceLimit = deps.maxTraces ?? env.SLICE_MAX_TRACES ?? top.length;
    const toTrace = top.slice(0, traceLimit);
    if (top.length > toTrace.length) {
      // eslint-disable-next-line no-console
      console.warn(`[slice] skip-trace cost cap: tracing ${toTrace.length} of ${top.length} ranked leads (SLICE_MAX_TRACES). Raise the cap to contact more.`);
    }
    for (const lead of toTrace) {
      lead.contact = await enrichContact(loader.skipTrace, lead.propertyId, {
        street: lead.address.line1,
        city: lead.address.city,
        state: lead.address.state,
        zip: lead.address.zip,
      });
    }
    contacted = toTrace.filter((l) => (l.contact?.phones.length ?? 0) + (l.contact?.emails.length ?? 0) > 0).length;
  }

  // Narrative: 5 briefs (>=1 insurance, >=1 creative), 2 outreach, 1 deal.
  const briefLeads = selectBriefLeads(top, 5);
  const briefs = await Promise.all(
    briefLeads.map(async (lead) => ({ lead, brief: await buildBrief(lead), tag: tagFor(lead) })),
  );
  const outreach = await Promise.all(
    briefLeads.slice(0, 2).map(async (lead) => ({ lead, outreach: await buildOutreach(lead) })),
  );
  const dealPick = pickDealLead(top);
  const deal = dealPick ? { lead: dealPick.lead, result: await dealArchitect(dealPick.input) } : null;

  const dataMode = loader.mode.startsWith("batchdata")
    ? env.BATCHDATA_SANDBOX
      ? "sandbox"
      : "live"
    : loader.mode; // e.g. "county-washoe-sandbox"

  return {
    farm: { name: farm.name, zips: farm.zips, stateScope: farm.state_scope ?? [], highRiskZips },
    runDate: asOf.toISOString().slice(0, 10),
    counts: { scanned: normalized.length, scored: scored.length, contacted },
    dataMode,
    model: env.ANTHROPIC_MODEL,
    llmMode: isLlmOffline() ? "offline-deterministic" : "live",
    ranked: top,
    briefs,
    outreach,
    deal,
  };
}

export async function main(): Promise<void> {
  const input = await runSlice();
  const path = await writeValidationReport(input, OUT_PATH);
  // eslint-disable-next-line no-console
  console.log(
    `Wrote ${path} — ${input.counts.scanned} scanned, ${input.ranked.length} ranked, ${input.briefs.length} briefs, ` +
      `${input.outreach.length} outreach, ${input.deal ? 1 : 0} deal (${input.dataMode}, LLM ${input.llmMode}).`,
  );
}

// Run only when executed directly (not when imported by tests).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  });
}
