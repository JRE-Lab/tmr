// src/intelligence/brief.ts
// Assembles a deterministic facts object from the ScoredLead (code), then asks
// Claude to write the narrative. The LLM receives ONLY facts the code already
// established — it never invents figures, names, or events. Offline, a
// deterministic fallback writes the same brief from those facts.

import { completeJson } from "../llm/anthropic";
import { assertNoProtectedClass } from "../compliance/fair-housing";
import type { ScoredLead } from "../types/lead";

export interface Brief {
  whyNow: string;
  ownerStory: string;
  recommendedApproach: string;
  suggestedStructure: string;
  openingScript: string;
  riskFlags: string[];
}

const SYSTEM = `You are a real-estate prospecting analyst writing a one-page lead brief for a listing agent.
Be factual and concise. Use ONLY the facts provided; do not invent figures, names, or events.
Do not reference any protected class (race, religion, familial status, national origin, sex, disability) or any proxy for one.
Output JSON: { whyNow, ownerStory, recommendedApproach, suggestedStructure, openingScript, riskFlags }`;

function factsFor(lead: ScoredLead) {
  return {
    address: lead.address,
    ownerType: lead.owner?.entityType ?? "unknown",
    absentee: lead.owner?.absentee ?? false,
    ownershipYears: lead.property?.ownershipYears,
    equityPercent: lead.property?.equityPercent,
    estimatedValue: lead.property?.estimatedValue,
    loan: lead.loan,
    signals: (lead.signals ?? []).map((s) => ({ label: s.label, evidence: s.evidence })),
    scores: lead.scores,
    creativeStructures: lead.creativeStructures ?? [],
    topSignals: lead.topSignals ?? [],
    comps: lead.comps ?? [],
  };
}

export async function buildBrief(lead: ScoredLead): Promise<Brief> {
  const facts = factsFor(lead);
  const brief = await completeJson<Brief>(SYSTEM, `Write the brief from these facts:\n${JSON.stringify(facts, null, 2)}`, {
    fallback: () => deterministicBrief(lead),
  });
  // Fair Housing backstop on LLM-written prose.
  assertNoProtectedClass("brief", brief.whyNow, brief.ownerStory, brief.recommendedApproach, brief.openingScript, ...brief.riskFlags);
  return brief;
}

/** Deterministic, no-LLM brief built straight from the lead's facts. */
export function deterministicBrief(lead: ScoredLead): Brief {
  const facts = factsFor(lead);
  const topSignal = facts.signals[0];
  const structure = facts.creativeStructures[0];

  const whyNow = topSignal
    ? `${topSignal.label}: ${topSignal.evidence}`
    : `Owner profile and equity position make this a timely conversation (traditional score ${lead.scores?.traditional ?? 0}/100).`;

  const tenure = facts.ownershipYears !== undefined ? `~${facts.ownershipYears} years` : "an unknown period";
  const absentee = facts.absentee ? "owns from out of the area" : "occupies the home";
  const ownerStory = `${facts.ownerType === "person" ? "Individual owner" : facts.ownerType.toUpperCase() + " owner"} who ${absentee}; held for ${tenure}${
    facts.equityPercent !== undefined ? ` with an estimated ${facts.equityPercent}% equity` : ""
  }.`;

  const recommendedApproach = facts.absentee
    ? "Lead with a low-pressure, options-first message (mail + a follow-up call); absentee owners respond to convenience and net-proceeds clarity."
    : "Warm, neighborhood-credible outreach; reference local comps and offer a no-obligation valuation.";

  const suggestedStructure = structure ?? "traditional_listing";
  const structureLine =
    structure === "subject_to"
      ? " You may be able to take over the existing low-rate loan — ask how their current payment feels versus today's rates."
      : structure === "assumption"
        ? " Their government-backed loan may be assumable at its low rate — a real differentiator for a buyer."
        : structure === "seller_finance"
          ? " With no mortgage, they could carry the note for steady monthly income and tax deferral."
          : structure === "wrap"
            ? " A wrap around their low-rate loan could bridge price and terms."
            : "";

  const openingScript = `Hi, is this ${facts.ownerType === "person" ? lead.owner?.names?.[0] ?? "the owner" : "the owner"}? I'm a local agent working ${
    lead.address?.city ?? "your area"
  }. I'm reaching out to a few owners on your street — no pressure at all.${structureLine} Would you be open to a quick, no-obligation chat about what your home could sell for today?`;

  const riskFlags: string[] = [];
  if (lead.contact?.dncFiltered) riskFlags.push("Some phone numbers were removed for DNC; prefer mail/email or confirm consent before calling.");
  if (facts.ownerType === "trust" || facts.ownerType === "llc") riskFlags.push(`Owner is a ${facts.ownerType.toUpperCase()} — confirm the authorized signer before discussing terms.`);
  if (lead.loan?.estimatedRate !== undefined) riskFlags.push("Loan rate/payment are MODELED estimates — confirm against the actual note before quoting numbers.");

  return { whyNow, ownerStory, recommendedApproach, suggestedStructure, openingScript, riskFlags };
}
