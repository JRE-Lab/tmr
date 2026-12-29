// src/deal/math.ts
// Deterministic Deal Architect math. THE most correctness-sensitive code in the
// sprint. The LLM must NEVER touch these numbers — it only writes prose around
// the output. Pure functions, exact unit tests. A hallucinated sub-to payment or
// equity figure would destroy trust with an investor.

import { monthlyPayment } from "../loan/amortize";

export function subjectToMath(i: { estimatedValue: number; mortgageBalance: number; offerPrice: number }) {
  if (!(i.estimatedValue > 0)) throw new Error("subjectToMath: estimatedValue must be > 0");
  // equityToCover may be negative (offer below balance) — that is a real
  // "no equity / short-sale" signal the caller must handle, not an error.
  return {
    loanBalanceTakenOver: i.mortgageBalance,
    equityToCover: round2(i.offerPrice - i.mortgageBalance),
    discountToValue: round4((i.estimatedValue - i.offerPrice) / i.estimatedValue),
  };
}

export function sellerFinanceMath(i: { price: number; downPayment: number; rate: number; termYears: number }) {
  const n = i.termYears * 12;
  if (!(n > 0)) throw new Error("sellerFinanceMath: termYears must be > 0");
  const financedAmount = round2(i.price - i.downPayment);
  const monthly =
    i.rate === 0
      ? financedAmount / n
      : (financedAmount * (i.rate / 100 / 12)) / (1 - Math.pow(1 + i.rate / 100 / 12, -n));
  return { financedAmount, monthlyPayment: round2(monthly), termMonths: n };
}

/**
 * Wrap-around mortgage: the seller keeps the underlying low-rate loan in place
 * and carries a new "wrap" note to the buyer at a higher rate. The seller's
 * profit is the monthly SPREAD between what the buyer pays on the wrap and what
 * the seller still pays the underlying lender. Spread can be negative (reported
 * honestly) if the wrap rate is below the underlying.
 */
export function wrapMath(i: {
  estimatedValue: number;
  offerPrice: number;
  downPayment: number;
  mortgageBalance: number;
  underlyingRate: number;
  wrapRate: number;
  termYears: number;
  underlyingMonthlyPayment?: number;
}) {
  if (!(i.estimatedValue > 0)) throw new Error("wrapMath: estimatedValue must be > 0");
  if (!(i.termYears > 0)) throw new Error("wrapMath: termYears must be > 0");
  const wrapNoteAmount = round2(i.offerPrice - i.downPayment);
  const buyerMonthlyPayment = monthlyPayment(wrapNoteAmount, i.wrapRate, i.termYears);
  const underlyingMonthlyPayment =
    i.underlyingMonthlyPayment ?? monthlyPayment(i.mortgageBalance, i.underlyingRate, i.termYears);
  return {
    wrapNoteAmount,
    loanBalanceWrapped: i.mortgageBalance,
    buyerMonthlyPayment: round2(buyerMonthlyPayment),
    underlyingMonthlyPayment: round2(underlyingMonthlyPayment),
    monthlyRateSpread: round2(buyerMonthlyPayment - underlyingMonthlyPayment),
    discountToValue: round4((i.estimatedValue - i.offerPrice) / i.estimatedValue),
  };
}

/**
 * Loan assumption: the buyer takes over the seller's existing (FHA/VA/USDA)
 * loan at its low rate and pays the seller cash for the equity gap above the
 * assumed balance. cashToAssume can be negative (offer below balance) — reported
 * honestly, not thrown.
 */
export function assumptionMath(i: {
  estimatedValue: number;
  offerPrice: number;
  mortgageBalance: number;
  loanRate: number;
  termYears: number;
}) {
  if (!(i.estimatedValue > 0)) throw new Error("assumptionMath: estimatedValue must be > 0");
  if (!(i.termYears > 0)) throw new Error("assumptionMath: termYears must be > 0");
  return {
    assumedLoanBalance: i.mortgageBalance,
    assumedRate: i.loanRate,
    cashToAssume: round2(i.offerPrice - i.mortgageBalance),
    assumedMonthlyPayment: monthlyPayment(i.mortgageBalance, i.loanRate, i.termYears),
    discountToValue: round4((i.estimatedValue - i.offerPrice) / i.estimatedValue),
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100;
const round4 = (x: number) => Math.round(x * 10000) / 10000;
