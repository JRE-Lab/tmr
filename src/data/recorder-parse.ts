// src/data/recorder-parse.ts
// Parse a recorder search-results page into RecorderDoc[]. Recorder portals are
// HTML search UIs with no API, so this classifies each result row's document
// description and pulls its recording date. DRAFT for ICRIS (Washoe) — the row
// structure must be confirmed against the live portal — but the classifier and
// date extraction are generic and tested.

import type { RecorderDoc, RecorderDocType } from "./recorder";

export function classifyDocType(text: string): RecorderDocType {
  const t = text.toLowerCase();
  if (/notice of default|\bnod\b/.test(t)) return "notice_of_default";
  if (/lis pendens/.test(t)) return "lis_pendens";
  if (/notice of (trustee'?s? )?sale|trustee'?s? sale/.test(t)) return "notice_of_trustee_sale";
  if (/trustee'?s? deed/.test(t)) return "trustees_deed";
  if (/reconveyance/.test(t)) return "reconveyance";
  if (/deed of trust/.test(t)) return "deed_of_trust";
  if (/grant.*deed|grant bargain/.test(t)) return "grant_deed";
  return "other";
}

export function extractDate(text: string): string | undefined {
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}`;
  return undefined;
}

/** Parse an ICRIS-style HTML results table; keeps only recognized, dated rows. */
export function parseIcrisHtml(html: string): RecorderDoc[] {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  const docs: RecorderDoc[] = [];
  for (const row of rows) {
    const text = row
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    const type = classifyDocType(text);
    if (type === "other") continue;
    const recordedDate = extractDate(text);
    if (!recordedDate) continue;
    docs.push({ type, recordedDate });
  }
  return docs;
}
