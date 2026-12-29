// src/loan/estimate.ts
// Loan modeling. Produces the `loan` block on a ScoredLead plus equityPercent.
// IMPORTANT: every figure here is MODELED, not authoritative — the rate may be
// inferred from origination vintage and the payment is a 30-yr amortization
// estimate. These feed creative-fit and the Deal Architect, which present them
// as estimates the agent must confirm against the actual note.

import type { NormalizedProperty } from "../types/property";
import type { ScoredLead } from "../types/lead";
import { pmmsRate } from "./rates";
import { monthlyPayment, remainingBalance, monthsElapsed } from "./amortize";

export interface LoanEstimate {
  loan: NonNullable<ScoredLead["loan"]>;
  equityPercent?: number;
}

type LoanType = NonNullable<ScoredLead["loan"]>["loanType"];

function normalizeLoanType(raw?: string): LoanType {
  if (!raw) return "unknown";
  const s = raw.toLowerCase();
  if (s.includes("fha")) return "fha";
  if (/\bva\b|veteran/.test(s)) return "va";
  if (s.includes("usda")) return "usda";
  if (s.includes("conv")) return "conventional";
  return "unknown";
}

export function estimateLoan(p: NormalizedProperty, asOf: Date = new Date()): LoanEstimate {
  // Primary lien = the largest balance (fallback: first).
  const liens = [...p.liens].sort(
    (a, b) => (b.estimatedBalance ?? b.originalAmount ?? 0) - (a.estimatedBalance ?? a.originalAmount ?? 0),
  );
  const primary = liens[0];

  // Rate: prefer the vendor's note rate; else model from the origination month via PMMS.
  const estimatedRate = primary?.interestRate ?? pmmsRate(primary?.recordingDate);

  // Balance: prefer the vendor's estimated balances; else forward-amortize the
  // primary lien from its origination amount/rate/date (a far better estimate
  // than the original amount). Only the primary is modeled this way.
  const vendorBalance = liens.reduce((sum, l) => sum + (l.estimatedBalance ?? 0), 0);
  let balance = vendorBalance;
  if (vendorBalance === 0 && primary?.originalAmount && estimatedRate !== undefined && primary.recordingDate) {
    const months = monthsElapsed(primary.recordingDate, asOf);
    if (months !== undefined) balance = remainingBalance(primary.originalAmount, estimatedRate, months);
  }
  const balanceKnown = balance > 0;
  // A recorder-revealed deed of trust (recordingDate, but no amount/balance) is an
  // OPEN loan of unknown balance — count it as open so it isn't mislabeled
  // free-and-clear. The amount lives in the paid document image, not the free index.
  const recorderOpenLien = liens.some(
    (l) => Boolean(l.recordingDate) && l.estimatedBalance === undefined && l.originalAmount === undefined,
  );
  const hasOpenLien = liens.length > 0 && (balanceKnown || recorderOpenLien);

  const principalForPayment = primary?.originalAmount ?? balance;
  const estimatedMonthlyPayment =
    hasOpenLien && estimatedRate !== undefined && principalForPayment > 0
      ? monthlyPayment(principalForPayment, estimatedRate)
      : undefined;

  let equityPercent: number | undefined;
  if (p.estimatedValue !== undefined && p.estimatedValue > 0) {
    equityPercent =
      hasOpenLien && !balanceKnown
        ? undefined // open loan, unknown balance — don't claim an equity figure
        : Math.max(0, Math.min(100, Math.round(((p.estimatedValue - balance) / p.estimatedValue) * 100)));
  }

  const loanType = normalizeLoanType(primary?.loanType);
  return {
    loan: {
      balance: balanceKnown ? balance : undefined,
      estimatedRate,
      estimatedMonthlyPayment,
      loanType,
      hasOpenLien,
      assumable: hasOpenLien && (loanType === "fha" || loanType === "va" || loanType === "usda"),
    },
    equityPercent,
  };
}
