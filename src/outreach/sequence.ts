// src/outreach/sequence.ts
// Generates mail/SMS/email drafts tailored to the lead's top signal and
// structure. Compliance is enforced by code-level checks on the OUTPUT, not
// trusted to the model. Offline, a deterministic (compliant) fallback is used.
//
// Quiet-hours (8am-9pm recipient TZ) and per-tenant National DNC scrubbing are
// enforced at SEND time, not draft time — out of scope for this sprint (no real
// sends), but noted in the report.

import { completeJson } from "../llm/anthropic";
import { assertNoProtectedClass } from "../compliance/fair-housing";
import type { ScoredLead } from "../types/lead";
import { buildCadence, type Cadence } from "./cadence";

export interface Outreach {
  directMail: string;
  sms: string;
  email: string;
  /** The scheduled multi-step plan, branched by quadrant (draft/plan only). */
  cadence?: Cadence;
}

export function assertCompliant(o: Outreach) {
  if (!/stop/i.test(o.sms)) throw new Error("SMS missing opt-out (TCPA): must include STOP instructions.");
  assertNoProtectedClass("outreach", o.directMail, o.sms, o.email);
}

const SYSTEM = `You write real-estate seller outreach for a licensed agent. Tone: warm, brief, factual.
Hard rules: SMS MUST include "Reply STOP to opt out." Never reference or imply any protected class or preference
(familial status, religion, race, national origin, sex, disability) or any proxy. No false urgency or guarantees.
Output JSON: { directMail, sms, email }`;

export async function buildOutreach(lead: ScoredLead): Promise<Outreach> {
  const ctx = {
    topSignal: lead.topSignals?.[0],
    suggestedStructures: (lead.signals ?? []).map((s) => s.label),
    city: lead.address?.city,
  };
  const o = await completeJson<Outreach>(SYSTEM, `Write a 3-channel sequence for this lead:\n${JSON.stringify(ctx)}`, {
    fallback: () => deterministicOutreach(lead),
  });
  assertCompliant(o);
  // The channel bodies above are the content; the cadence is the schedule —
  // a deterministic, quadrant-branched multi-step plan layered on top.
  return { ...o, cadence: buildCadence(lead) };
}

/** Deterministic, compliant-by-construction outreach used when offline. */
export function deterministicOutreach(lead: ScoredLead): Outreach {
  const city = lead.address?.city ?? "your area";
  const structure = lead.creativeStructures?.[0];
  const topSignal = lead.topSignals?.[0];

  // Signal-aware hooks take precedence — factual and low-pressure (no urgency,
  // no protected-class language). Fall back to structure, then a generic hook.
  const signalHook =
    topSignal === "insurance_distress"
      ? "If rising home-insurance costs in our area are on your mind, there may be options worth knowing about."
      : topSignal === "estate_owned"
        ? "If you're handling a property as part of an estate, I can help make a sale simple and low-stress."
        : topSignal === "pre_foreclosure"
          ? "If you're weighing your options on the home, it can help to know what a sale could look like."
          : undefined;

  const hook =
    signalHook ??
    (structure === "subject_to" || structure === "wrap"
      ? "You may have options that don't require giving up your current low mortgage rate."
      : structure === "assumption"
        ? "Your loan may be assumable — that can be a real advantage when it's time to sell."
        : structure === "seller_finance"
          ? "Owning free and clear opens up flexible sale options, including steady monthly income."
          : "I help neighbors understand what their home could sell for in today's market.");

  const directMail =
    `Hello,\n\nI'm a licensed real-estate agent working here in ${city}. I'm reaching out to a few owners nearby — ` +
    `no pressure and no obligation. ${hook}\n\nIf you're even a little curious what your home could sell for today, ` +
    `I'd be glad to put together a free, no-strings valuation. You can reach me anytime.\n\nWarmly,\nYour local agent`;

  const sms =
    `Hi, it's a local ${city} real-estate agent. ${hook} ` +
    `Open to a quick, no-obligation home value estimate? Reply STOP to opt out.`;

  const email =
    `Subject: A no-obligation look at your ${city} home's value\n\n` +
    `Hello,\n\nI'm a licensed agent working in ${city}. ${hook} ` +
    `If helpful, I can send a free, no-obligation estimate of what your home could sell for today — just reply and I'll put it together.\n\n` +
    `No pressure either way.\n\nBest,\nYour local agent\n\n(Reply STOP to opt out of further messages.)`;

  return { directMail, sms, email };
}
