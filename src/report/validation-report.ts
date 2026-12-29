// src/report/validation-report.ts
// Renders out/validation-report.md, structured to answer the partner's go/no-go
// questions. Pure string assembly over already-computed inputs.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ScoredLead } from "../types/lead";
import type { Brief } from "../intelligence/brief";
import type { Outreach } from "../outreach/sequence";
import type { DealArchitectResult } from "../deal/architect";

export interface ReportInput {
  farm: { name: string; zips: string[]; stateScope: string[]; highRiskZips: string[] };
  runDate: string;
  counts: { scanned: number; scored: number; contacted: number };
  dataMode: string; // "sandbox" | "live" | "county-washoe-sandbox" | …
  model: string;
  llmMode: "live" | "offline-deterministic";
  ranked: ScoredLead[];
  briefs: Array<{ lead: ScoredLead; brief: Brief; tag: string }>;
  outreach: Array<{ lead: ScoredLead; outreach: Outreach }>;
  deal: { lead: ScoredLead; result: DealArchitectResult } | null;
}

const usd = (n?: number) => (n === undefined ? "—" : `$${Math.round(n).toLocaleString("en-US")}`);
const yn = (b: boolean) => (b ? "✓" : "—");
const addr = (l: ScoredLead) => `${l.address.line1}, ${l.address.city} ${l.address.zip}`;

export function renderValidationReport(input: ReportInput): string {
  const lines: string[] = [];

  // 1. Header
  lines.push(`# TMR Validation Report — ${input.farm.name}`);
  lines.push("");
  lines.push(`- **Run date:** ${input.runDate}`);
  lines.push(`- **Farm:** ${input.farm.zips.join(", ")} (scope: ${input.farm.stateScope.join(", ")})`);
  lines.push(`- **Wildfire high-risk ZIPs (proxy):** ${input.farm.highRiskZips.join(", ")}`);
  lines.push(`- **Data mode:** ${input.dataMode}${input.dataMode === "sandbox" ? " (committed fixtures — no billing)" : " (live BatchData)"}`);
  lines.push(`- **Narrative model:** ${input.model} (${input.llmMode})`);
  lines.push(`- **Counts:** ${input.counts.scanned} scanned · ${input.counts.scored} scored · ${input.counts.contacted} skip-traced`);
  lines.push("");

  // 2. Ranked table
  lines.push("## 1) Ranked likely-seller list");
  lines.push("");
  lines.push("| # | Address | Est. value | Traditional | Creative | Top signal | Phone | Email | Structures |");
  lines.push("|--:|---------|----------:|:-----------:|:--------:|------------|:-----:|:-----:|------------|");
  input.ranked.forEach((l, i) => {
    const phone = (l.contact?.phones?.length ?? 0) > 0;
    const email = (l.contact?.emails?.length ?? 0) > 0;
    const structures = l.creativeStructures?.length ? l.creativeStructures.join(", ") : "—";
    lines.push(
      `| ${i + 1} | ${addr(l)} | ${usd(l.property.estimatedValue)} | ${l.scores.traditional} | ${l.scores.creative} | ${l.topSignals[0] ?? "—"} | ${yn(phone)} | ${yn(email)} | ${structures} |`,
    );
  });
  lines.push("");

  // 3. Intelligence briefs
  lines.push("## 2) Intelligence briefs");
  lines.push("");
  input.briefs.forEach(({ lead, brief, tag }, i) => {
    lines.push(`### Brief ${i + 1} — ${tag}`);
    lines.push(`**${addr(lead)}** · owner: ${lead.owner.names.join(" & ") || "unknown"} (${lead.owner.entityType}) · scores: traditional ${lead.scores.traditional} / creative ${lead.scores.creative}`);
    lines.push("");
    lines.push(`- **Why now:** ${brief.whyNow}`);
    lines.push(`- **Owner story:** ${brief.ownerStory}`);
    lines.push(`- **Recommended approach:** ${brief.recommendedApproach}`);
    lines.push(`- **Suggested structure:** ${brief.suggestedStructure}`);
    lines.push(`- **Opening script:** "${brief.openingScript}"`);
    if (brief.riskFlags.length) lines.push(`- **Risk flags:** ${brief.riskFlags.join("; ")}`);
    const phones = lead.contact?.phones ?? [];
    const emails = lead.contact?.emails ?? [];
    lines.push(`- **Contact:** ${phones.length ? phones.join(", ") : "no reachable phone"}${lead.contact?.dncFiltered ? " (DNC-filtered)" : ""}${emails.length ? ` · ${emails.join(", ")}` : ""}`);
    if (lead.comps?.length) {
      lines.push(`- **Recent comps:** ${lead.comps.map((c) => `${c.address} — ${usd(c.soldPrice)} (${c.soldDate})`).join("; ")}`);
    }
    lines.push("");
  });

  // 4. Outreach samples
  lines.push("## 3) Outreach samples");
  lines.push("");
  lines.push("_Compliance: SMS carries a STOP opt-out. Quiet-hours (8am–9pm recipient TZ) and per-tenant National DNC scrubbing are enforced at **send** time (not in this sprint — no real sends were made)._");
  lines.push("");
  input.outreach.forEach(({ lead, outreach }, i) => {
    lines.push(`### Sample ${i + 1} — ${addr(lead)}`);
    lines.push("**Direct mail**");
    lines.push("");
    lines.push("```");
    lines.push(outreach.directMail);
    lines.push("```");
    lines.push("**SMS**");
    lines.push("");
    lines.push("```");
    lines.push(outreach.sms);
    lines.push("```");
    lines.push("**Email**");
    lines.push("");
    lines.push("```");
    lines.push(outreach.email);
    lines.push("```");
    lines.push("");
  });

  // 5. Deal Architect
  lines.push("## 4) Deal Architect");
  lines.push("");
  if (input.deal) {
    const { lead, result } = input.deal;
    lines.push(`**${addr(lead)}** · structure: \`${result.structure}\``);
    lines.push("");
    lines.push("| Metric | Value |");
    lines.push("|--------|------:|");
    for (const [k, v] of Object.entries(result.math)) {
      const display = k.toLowerCase().includes("discount") || k.toLowerCase().includes("rate") ? `${Math.round(v * 1000) / 10}%` : usd(v);
      lines.push(`| ${k} | ${display} |`);
    }
    lines.push("");
    lines.push("**Offer draft**");
    lines.push("");
    lines.push("```");
    lines.push(result.offerDraft);
    lines.push("```");
    lines.push("**Homeowner pitch**");
    lines.push("");
    lines.push("```");
    lines.push(result.homeownerPitch);
    lines.push("```");
    lines.push("");
    lines.push("_All figures above are computed by tested code (`src/deal/math.ts`); the prose is wrapped around them — the model never computed a number._");
  } else {
    lines.push("_No supported creative structure surfaced in this run._");
  }
  lines.push("");

  // 6. Questions for the partner (go/no-go)
  lines.push("## 5) Questions for the partner (go/no-go)");
  lines.push("");
  lines.push("1. Does this ranked list beat your manual MLS + sphere list? **Which 3 would you actually call this week?**");
  lines.push("2. Are these contacts ones you didn't already have?");
  lines.push("3. Is each \"why now\" credible?");
  lines.push("4. The creative lead — is it a deal you'd pursue, and could you have found it manually?");
  lines.push("5. What's missing that would make this a clear daily-use upgrade?");
  lines.push("");

  // 6b. Going live (readiness + compliance)
  lines.push("## 6) Going live — readiness & compliance");
  lines.push("");
  lines.push("**What flips for the live run:**");
  lines.push("- Set `BATCHDATA_SANDBOX=false` and provide a live `BATCHDATA_API_KEY`.");
  lines.push("- Replace `config/farm.json` `zips` with the partner's real farm ZIPs, and `highRiskZips` with real ATTOM/CAL FIRE per-property wildfire risk (the current list is a proxy — do not ship it to production).");
  lines.push("- Set `ANTHROPIC_API_KEY` to generate live narrative (this run used the deterministic offline fallback); optionally set `DATABASE_URL` to persist to Postgres.");
  lines.push("- Search Sessions are already used during ingest so a parcel is never billed twice; skip-trace TCPA filtering is already on (DNC numbers dropped before any number reaches the agent).");
  lines.push("");
  lines.push("**Compliance checklist (must hold before any real send — no sends were made in this sprint):**");
  lines.push("- Skip-trace returns TCPA-filtered numbers; per-tenant internal + National DNC scrub before contact (a subscription cannot be shared across tenants).");
  lines.push("- Calls/texts only 8am–9pm in the recipient's timezone; SMS carries an opt-out; honor universal revocation.");
  lines.push("- CA & WA: extra unsolicited-text limits; CA two-party recording consent.");
  lines.push("- Fair Housing: signals and copy are property-/equity-based only — no protected-class targeting or proxy (the banned-terms check is a backstop, not a substitute for review).");
  lines.push("- FCRA: marketing use only; no eligibility decisions.");
  lines.push("- Data: licensed sources only, never scraped; confirm the vendor license permits resale/redistribution of derived leads in a multi-tenant SaaS before commercial launch.");
  lines.push("");

  // 7. Footer
  lines.push("---");
  lines.push(`_Record answers in \`docs/research/${input.runDate}-validation-cycle.md\`; converted outcomes become the first labels for the regional model._`);
  lines.push("");

  return lines.join("\n");
}

export async function writeValidationReport(input: ReportInput, outPath: string): Promise<string> {
  const md = renderValidationReport(input);
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, md, "utf8");
  return outPath;
}
