// src/deal/architect.ts
// Calls the pure math (Task 16), then asks Claude to draft the offer + homeowner
// pitch AROUND the already-computed numbers. The LLM never recomputes or adds a
// figure. Offline, a deterministic draft is used that echoes the same numbers.

import { completeJson } from "../llm/anthropic";
import { assertNoProtectedClass } from "../compliance/fair-housing";
import { subjectToMath, sellerFinanceMath, wrapMath, assumptionMath } from "./math";

export interface DealDraft {
  offerDraft: string;
  homeownerPitch: string;
}

export interface DealArchitectResult extends DealDraft {
  structure: string;
  math: Record<string, number>;
}

const SYSTEM = `You draft a respectful creative-finance offer and a plain-English homeowner explanation.
Use ONLY the computed numbers given. Do NOT change, recompute, or add figures. Not legal advice.
Output JSON: { offerDraft, homeownerPitch }`;

export async function dealArchitect(i: any): Promise<DealArchitectResult> {
  let math: Record<string, number>;
  if (i.structure === "subject_to") math = subjectToMath(i) as any;
  else if (i.structure === "seller_finance") math = sellerFinanceMath(i) as any;
  else if (i.structure === "wrap") math = wrapMath(i) as any;
  else if (i.structure === "assumption") math = assumptionMath(i) as any;
  else throw new Error(`Unsupported structure: ${i.structure}`);

  const draft = await completeJson<DealDraft>(
    SYSTEM,
    `Structure: ${i.structure}. Computed numbers (use exactly): ${JSON.stringify(math)}`,
    { fallback: () => deterministicDealDraft(i.structure, math) },
  );
  // Fair Housing backstop on LLM-written prose. `math` is returned unchanged —
  // the spread is `draft` (prose only) so the model can never overwrite a figure.
  assertNoProtectedClass("offer draft", draft.offerDraft, draft.homeownerPitch);
  return { structure: i.structure, math, ...draft };
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Deterministic offer + pitch built strictly from the computed math (offline). */
export function deterministicDealDraft(structure: string, math: Record<string, number>): DealDraft {
  if (structure === "subject_to") {
    const balance = math.loanBalanceTakenOver ?? 0;
    const equity = math.equityToCover ?? 0;
    const discountPct = Math.round((math.discountToValue ?? 0) * 1000) / 10;
    if (equity <= 0) {
      return {
        offerDraft:
          `Proposed structure: Subject-To (no-equity case).\n` +
          `• Existing loan balance to be taken over: ${usd(balance)}.\n` +
          `• The offer does not exceed the loan balance, so there is no cash-to-seller; this is short-sale / lender-approval territory.\n` +
          `Confirm the exact payoff and discuss lender approval before proceeding.`,
        homeownerPitch:
          `In plain terms: the home's likely value is close to (or below) what's owed, so a buyer would take over the ` +
          `${usd(balance)} loan with little or no cash to you. That can still relieve you of the payment, but it usually ` +
          `needs the lender's sign-off. Not legal advice — we'd document everything and you'd have your own advisors review it.`,
      };
    }
    return {
      offerDraft:
        `Proposed structure: Subject-To.\n` +
        `• Buyer takes title and continues payments on the existing loan balance of ${usd(balance)}.\n` +
        `• Cash to seller to cover equity: ${usd(equity)}.\n` +
        `• Offer reflects an estimated ${discountPct}% discount to current value.\n` +
        `These figures are computed estimates; confirm the exact payoff with the lender before closing.`,
      homeownerPitch:
        `In plain terms: a buyer would keep your current mortgage in place and simply take over the ${usd(balance)} ` +
        `balance, paying you ${usd(equity)} for your equity. You walk away from the monthly payment, and the loan's ` +
        `existing (likely low) rate stays put — which is often what makes a fair price possible. This isn't legal ` +
        `advice; we'd put everything in writing and you'd have your own attorney review it.`,
    };
  }
  if (structure === "seller_finance") {
    const financed = math.financedAmount ?? 0;
    const monthly = math.monthlyPayment ?? 0;
    const months = math.termMonths ?? 0;
    return {
      offerDraft:
        `Proposed structure: Seller Financing.\n` +
        `• Amount financed by seller: ${usd(financed)}.\n` +
        `• Buyer's monthly principal & interest: ${usd(monthly)} for ${months} months.\n` +
        `These figures are computed estimates; final terms to be confirmed in the note.`,
      homeownerPitch:
        `In plain terms: instead of taking all your money at closing, you'd act like the bank — the buyer pays you ` +
        `about ${usd(monthly)} a month on ${usd(financed)} financed. That can mean steady monthly income and ` +
        `potential tax advantages from spreading out the gain. Not legal or tax advice — we'd document it properly ` +
        `and you'd have your own advisors review it.`,
    };
  }
  if (structure === "wrap") {
    const wrapNote = math.wrapNoteAmount ?? 0;
    const balance = math.loanBalanceWrapped ?? 0;
    const buyerPmt = math.buyerMonthlyPayment ?? 0;
    const spread = math.monthlyRateSpread ?? 0;
    return {
      offerDraft:
        `Proposed structure: Wrap-Around Mortgage.\n` +
        `• Your existing ${usd(balance)} loan stays in place; a new wrap note of ${usd(wrapNote)} is carried to the buyer.\n` +
        `• Buyer pays ${usd(buyerPmt)}/mo on the wrap; you continue paying your underlying loan.\n` +
        `• Estimated monthly spread to you: ${usd(spread)}.\n` +
        `These are computed estimates; confirm your loan's due-on-sale terms and exact payoff before proceeding.`,
      homeownerPitch:
        `In plain terms: you keep your current low-rate loan and "wrap" a new, slightly higher-rate loan around it for ` +
        `the buyer. They pay you ${usd(buyerPmt)} a month, you keep paying your existing lender, and you pocket the ` +
        `difference (about ${usd(spread)}/mo) plus your equity over time. This isn't legal advice — wraps need careful ` +
        `documentation and a look at your loan's due-on-sale clause, and you'd have your own attorney review it.`,
    };
  }
  if (structure === "assumption") {
    const balance = math.assumedLoanBalance ?? 0;
    const rate = math.assumedRate ?? 0;
    const cash = math.cashToAssume ?? 0;
    const pmt = math.assumedMonthlyPayment ?? 0;
    return {
      offerDraft:
        `Proposed structure: Loan Assumption.\n` +
        `• Buyer assumes your existing ${usd(balance)} loan at its ${rate}% rate (payment ${usd(pmt)}/mo).\n` +
        `• Cash to you for equity above the loan: ${usd(cash)}.\n` +
        `These are computed estimates; assumption requires servicer approval — confirm the loan is assumable and the exact payoff.`,
      homeownerPitch:
        `In plain terms: because your loan is government-backed, a qualified buyer can formally take it over at your ` +
        `low ${rate}% rate and pay you ${usd(cash)} for your equity. That low rate is exactly what lets a buyer pay a ` +
        `fair price today. Not legal advice — the loan servicer has to approve the assumption, and you'd have your own ` +
        `advisors review everything.`,
    };
  }
  throw new Error(`Unsupported structure: ${structure}`);
}
