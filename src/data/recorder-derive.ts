// src/data/recorder-derive.ts
// Pure derivations from a property's recorded-document index. Turn the free
// recorder rows into the two facts TMR needs: the current foreclosure stage and
// the deed-of-trust origination date. No I/O.

import type { ForeclosureStage } from "../types/property";
import type { RecorderDoc, RecorderDocType } from "./recorder";

const STAGE_OF: Partial<Record<RecorderDocType, ForeclosureStage>> = {
  notice_of_default: "nod",
  lis_pendens: "lis_pendens",
  notice_of_trustee_sale: "notice_of_sale",
};

const FORECLOSURE_TYPES: RecorderDocType[] = [
  "notice_of_default",
  "lis_pendens",
  "notice_of_trustee_sale",
  "trustees_deed",
];

const byDateDesc = (a: RecorderDoc, b: RecorderDoc) =>
  new Date(b.recordedDate).getTime() - new Date(a.recordedDate).getTime();

/**
 * The current ACTIVE foreclosure stage, or undefined. The most recent
 * foreclosure-process recording wins; a trustee's deed means the sale already
 * happened (resolved — the current owner is the buyer), so it is NOT active.
 */
export function deriveForeclosure(docs: RecorderDoc[]): { stage: ForeclosureStage; recordedDate: string } | undefined {
  const proc = docs.filter((d) => FORECLOSURE_TYPES.includes(d.type)).sort(byDateDesc);
  const latest = proc[0];
  if (!latest) return undefined;
  if (latest.type === "trustees_deed") return undefined; // sale completed
  const stage = STAGE_OF[latest.type];
  return stage ? { stage, recordedDate: latest.recordedDate } : undefined;
}

/**
 * The deed-of-trust origination date (rate-gap proxy), or undefined when there is
 * no open DoT — including when a later reconveyance shows the loan was paid off.
 */
export function deriveOrigination(docs: RecorderDoc[]): string | undefined {
  const dots = docs.filter((d) => d.type === "deed_of_trust").sort(byDateDesc);
  const latestDot = dots[0];
  if (!latestDot) return undefined;
  const reconveyedAfter = docs.some(
    (d) => d.type === "reconveyance" && new Date(d.recordedDate).getTime() >= new Date(latestDot.recordedDate).getTime(),
  );
  return reconveyedAfter ? undefined : latestDot.recordedDate;
}
