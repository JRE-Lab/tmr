// src/outreach/cadence.ts
// Multi-step outreach cadence: an ordered, scheduled sequence of touches branched
// by the lead's quadrant (the dual-axis read is a better branch key than any
// single-score CRM). golden_handcuffs leads get a creative-finance track that
// leads with the rate-preservation angle; distress_retail gets a list-and-sell
// track; strong-on-both gets a tight priority track; cold gets a slow nurture.
// Pure — this is the SCHEDULE; per-channel message bodies come from
// buildOutreach (and SMS bodies still carry the STOP opt-out via assertCompliant).
// Draft/plan only — nothing is sent here (send-time gating is a separate layer).

import type { ScoredLead } from "../types/lead";
import { quadrant, type QuadrantKey } from "../scoring/interpret";

export type CadenceTrack = "creative_finance" | "list_and_sell" | "priority_both" | "nurture";
export type CadenceChannel = "mail" | "email" | "sms" | "call";

export interface CadenceStep {
  step: number;
  offsetDays: number;
  channel: CadenceChannel;
  purpose: string;
}

export interface Cadence {
  track: CadenceTrack;
  quadrant: QuadrantKey;
  steps: CadenceStep[];
}

const TRACK_BY_QUADRANT: Record<QuadrantKey, CadenceTrack> = {
  golden_handcuffs: "creative_finance",
  distress_retail: "list_and_sell",
  hot_both: "priority_both",
  cold: "nurture",
};

type Step = Omit<CadenceStep, "step">;

const TRACKS: Record<CadenceTrack, Step[]> = {
  creative_finance: [
    { offsetDays: 0, channel: "mail", purpose: "Intro: options that preserve the existing low mortgage rate (subject-to / assumption)" },
    { offsetDays: 3, channel: "email", purpose: "Explain how keeping the current rate in place enables a fair price" },
    { offsetDays: 7, channel: "sms", purpose: "Light touch — open to a quick chat about creative options?" },
    { offsetDays: 14, channel: "call", purpose: "Discuss which structure fits and rough numbers" },
  ],
  list_and_sell: [
    { offsetDays: 0, channel: "mail", purpose: "Free, no-obligation valuation offer" },
    { offsetDays: 4, channel: "sms", purpose: "Quick: want a current value estimate?" },
    { offsetDays: 9, channel: "email", purpose: "Comps + what the home could net in today's market" },
    { offsetDays: 16, channel: "call", purpose: "Talk timing and a listing plan" },
  ],
  priority_both: [
    { offsetDays: 0, channel: "call", purpose: "Priority lead (strong on both axes) — lead with a direct call" },
    { offsetDays: 2, channel: "mail", purpose: "Recap + valuation in writing" },
    { offsetDays: 6, channel: "email", purpose: "Two paths: list now, or a rate-preserving creative structure" },
    { offsetDays: 10, channel: "sms", purpose: "Friendly check-in" },
  ],
  nurture: [
    { offsetDays: 0, channel: "mail", purpose: "Soft intro + local market snapshot" },
    { offsetDays: 21, channel: "email", purpose: "Periodic, no-pressure value check-in" },
    { offsetDays: 60, channel: "email", purpose: "Stay-in-touch market update" },
  ],
};

export function buildCadence(lead: ScoredLead): Cadence {
  const q = quadrant(lead.scores?.traditional ?? 0, lead.scores?.creative ?? 0);
  const track = TRACK_BY_QUADRANT[q];
  const steps = TRACKS[track].map((s, i) => ({ step: i + 1, ...s }));
  return { track, quadrant: q, steps };
}
