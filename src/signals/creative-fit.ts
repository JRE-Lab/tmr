// src/signals/creative-fit.ts
// The "golden handcuffs" inversion: a low-rate owner is a WEAK traditional lead
// but a STRONG creative lead. Returns the best-fit creative structure(s) and a
// creativeScore contribution. Pure function — no LLM, no network.

export type CreativeStructure = "seller_finance" | "assumption" | "subject_to" | "wrap";

const LOW_RATE = 4.5; // pandemic-era "locked-in" threshold; tune later
const DEFAULT_MARKET_RATE = 7.0; // current ~30yr fixed; wire to a live/env value later
const GAP_CAP = 4.5; // a rate gap >= this is "maximally locked in"

/**
 * Creative-finance fit. Returns the best-fit structure(s) and a CONTINUOUS
 * creativeScore: when a low locked-in rate is present, the score scales with the
 * MAGNITUDE of the rate gap (market rate - owner rate) — a 2.6% loan in a 7%
 * market is a far stronger sub-to than a 4.4% one. `rateGap` is surfaced so the
 * score-breakdown panel can show why. Free-and-clear (no rate to inherit) scores
 * at the mid "fits" level.
 */
export function creativeFit(input: {
  hasOpenLien: boolean;
  loanType: "conventional" | "fha" | "va" | "usda" | "unknown";
  estimatedRate?: number;
  equityPercent?: number;
  marketRate?: number;
}): { structures: CreativeStructure[]; creativeScore: number; rateGap?: number } {
  const { hasOpenLien, loanType, estimatedRate, equityPercent } = input;
  const marketRate = input.marketRate ?? DEFAULT_MARKET_RATE;
  const structures: CreativeStructure[] = [];
  const lowRate = estimatedRate !== undefined && estimatedRate <= LOW_RATE;
  const lowRateLockIn = lowRate && hasOpenLien;

  if (!hasOpenLien) structures.push("seller_finance");
  if (lowRate && (loanType === "fha" || loanType === "va" || loanType === "usda")) structures.push("assumption");
  // subject_to vs wrap is gated on equity. NEVER guess: when equity is unknown we
  // leave the specific lien structure unresolved (the lock-in opportunity below
  // still scores) rather than silently defaulting to 0% equity -> subject_to.
  if (lowRateLockIn && equityPercent !== undefined) {
    structures.push(equityPercent <= 35 ? "subject_to" : "wrap");
  }

  // A low-rate lock-in IS a creative lead even when equity is unknown and no
  // specific structure could be named — score it from the rate gap regardless.
  const hasCreativeAngle = structures.length > 0 || lowRateLockIn;
  let creativeScore = 0;
  let rateGap: number | undefined;
  if (hasCreativeAngle) {
    if (lowRate && estimatedRate !== undefined) {
      rateGap = Math.round(Math.max(0, marketRate - estimatedRate) * 100) / 100;
      // 55 base for any locked-in rate, + up to 45 scaled by how deep the lock-in is.
      creativeScore = Math.min(100, Math.round(55 + 45 * Math.min(1, rateGap / GAP_CAP)));
    } else {
      creativeScore = 50; // a structure fits, but there's no rate to inherit
    }
  }
  return { structures: [...new Set(structures)], creativeScore, rateGap };
}
