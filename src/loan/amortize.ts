// src/loan/amortize.ts
// Pure fixed-rate amortization math. Used to MODEL a current loan balance by
// forward-amortizing from the origination amount/rate/date when the vendor's
// estimated balance is missing — a far better estimate than the original amount.
// Every figure produced from these is MODELED, never authoritative.

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Level monthly payment for a fully-amortizing fixed-rate loan. */
export function monthlyPayment(principal: number, annualRatePct: number, termYears = 30): number {
  const n = termYears * 12;
  if (annualRatePct === 0) return round2(principal / n);
  const r = annualRatePct / 100 / 12;
  return round2((principal * r) / (1 - Math.pow(1 + r, -n)));
}

/** Remaining principal after `paymentsMade` level payments (clamped to [0, term]). */
export function remainingBalance(
  principal: number,
  annualRatePct: number,
  paymentsMade: number,
  termYears = 30,
): number {
  const n = termYears * 12;
  const p = Math.max(0, Math.min(n, paymentsMade));
  if (annualRatePct === 0) return round2(principal * (1 - p / n));
  const r = annualRatePct / 100 / 12;
  const x = Math.pow(1 + r, n);
  const xp = Math.pow(1 + r, p);
  return round2((principal * (x - xp)) / (x - 1));
}

/** Whole months elapsed between an ISO origination date and `asOf` (>= 0). */
export function monthsElapsed(originationDate: string, asOf: Date): number | undefined {
  const t = new Date(originationDate).getTime();
  if (!Number.isFinite(t)) return undefined;
  const months = (asOf.getTime() - t) / ((365.25 / 12) * 24 * 60 * 60 * 1000);
  return Math.max(0, Math.round(months));
}
