// src/loan/rates.ts
// Freddie Mac PMMS 30-yr fixed mortgage rate, by origination month. Used to MODEL
// an owner's locked-in rate from the recorded origination date when the vendor
// doesn't supply the note rate — the input to the creative "rate-gap" score.
//
// Monthly granularity matters most across the 2021->2022 spike (a Jan-2022 loan
// and an Oct-2022 loan are very different golden-handcuffs cases). Values are
// monthly PMMS averages, APPROXIMATE — reconcile against the official series
// (FRED `MORTGAGE30US`, free) before any figure is shown as authoritative. Older
// years fall back to a yearly average; the figures here are always MODELED.

/** Monthly PMMS 30-yr fixed averages (%), keyed YYYY-MM. */
const PMMS_MONTHLY: Record<string, number> = {
  "2019-01": 4.46, "2019-02": 4.37, "2019-03": 4.27, "2019-04": 4.14, "2019-05": 4.07, "2019-06": 3.8,
  "2019-07": 3.77, "2019-08": 3.62, "2019-09": 3.61, "2019-10": 3.69, "2019-11": 3.7, "2019-12": 3.72,
  "2020-01": 3.62, "2020-02": 3.47, "2020-03": 3.45, "2020-04": 3.31, "2020-05": 3.23, "2020-06": 3.16,
  "2020-07": 3.02, "2020-08": 2.94, "2020-09": 2.89, "2020-10": 2.83, "2020-11": 2.77, "2020-12": 2.68,
  "2021-01": 2.74, "2021-02": 2.81, "2021-03": 3.08, "2021-04": 3.06, "2021-05": 2.96, "2021-06": 2.98,
  "2021-07": 2.87, "2021-08": 2.84, "2021-09": 2.9, "2021-10": 3.07, "2021-11": 3.07, "2021-12": 3.1,
  "2022-01": 3.45, "2022-02": 3.76, "2022-03": 4.17, "2022-04": 4.98, "2022-05": 5.23, "2022-06": 5.52,
  "2022-07": 5.41, "2022-08": 5.22, "2022-09": 6.11, "2022-10": 6.9, "2022-11": 6.81, "2022-12": 6.36,
  "2023-01": 6.27, "2023-02": 6.26, "2023-03": 6.54, "2023-04": 6.34, "2023-05": 6.43, "2023-06": 6.71,
  "2023-07": 6.84, "2023-08": 7.07, "2023-09": 7.2, "2023-10": 7.62, "2023-11": 7.44, "2023-12": 6.82,
  "2024-01": 6.64, "2024-02": 6.78, "2024-03": 6.82, "2024-04": 6.99, "2024-05": 7.06, "2024-06": 6.92,
  "2024-07": 6.85, "2024-08": 6.5, "2024-09": 6.18, "2024-10": 6.43, "2024-11": 6.81, "2024-12": 6.72,
  "2025-01": 6.96, "2025-02": 6.84, "2025-03": 6.65, "2025-04": 6.73, "2025-05": 6.82, "2025-06": 6.8,
  "2025-07": 6.75, "2025-08": 6.6, "2025-09": 6.5, "2025-10": 6.45, "2025-11": 6.4, "2025-12": 6.4,
  "2026-01": 6.5, "2026-02": 6.5, "2026-03": 6.45, "2026-04": 6.4, "2026-05": 6.4, "2026-06": 6.4,
};

/** Yearly PMMS 30-yr fixed averages (%), fallback for years without monthly data. */
const PMMS_ANNUAL: Record<number, number> = {
  2001: 6.97, 2002: 6.54, 2003: 5.83, 2004: 5.84, 2005: 5.87, 2006: 6.41, 2007: 6.34,
  2008: 6.03, 2009: 5.04, 2010: 4.69, 2011: 4.45, 2012: 3.66, 2013: 3.98, 2014: 4.17,
  2015: 3.85, 2016: 3.65, 2017: 3.99, 2018: 4.54, 2019: 3.94, 2020: 3.11, 2021: 2.96,
  2022: 5.34, 2023: 6.81, 2024: 6.72, 2025: 6.6, 2026: 6.5,
};

/**
 * Modeled 30-yr fixed rate for an origination date (ISO). Prefers the monthly
 * series, falls back to the yearly average, then undefined (never guesses).
 */
export function pmmsRate(originationDate: string | undefined): number | undefined {
  if (!originationDate) return undefined;
  const t = new Date(originationDate).getTime();
  if (!Number.isFinite(t)) return undefined;
  const ym = originationDate.slice(0, 7);
  if (PMMS_MONTHLY[ym] !== undefined) return PMMS_MONTHLY[ym];
  const year = Number(originationDate.slice(0, 4));
  return Number.isFinite(year) ? PMMS_ANNUAL[year] : undefined;
}
