// src/compliance/fair-housing.ts
// Shared Fair Housing backstop. Code-level check that LLM-written prose (briefs,
// outreach, offer drafts) contains no protected-class or proxy language. This is
// a backstop, NOT a substitute for human review — it catches obvious violations
// before any copy reaches an agent or a recipient.

export const BANNED_TERMS: RegExp[] = [
  /\bchristian\b/i,
  /\bjewish\b/i,
  /\bmuslim\b/i,
  /\bcatholic\b/i,
  /\bfamily-friendly\b/i,
  /\bno kids\b/i,
  /\bperfect for (a )?(family|couple|single)\b/i,
  /\b(race|religion|national origin|gender|ethnicity|familial status)\b/i,
  // Stem match: a trailing \b after "disab" would never fire (e.g. "disability"
  // has no boundary between "disab" and "ility"). Match the stem instead.
  /\bdisab/i,
];

/**
 * Throws if any provided text contains protected-class / proxy language.
 * @param label which artifact is being checked (for the error message)
 */
export function assertNoProtectedClass(label: string, ...texts: string[]): void {
  for (const t of texts) {
    if (!t) continue;
    for (const re of BANNED_TERMS) {
      if (re.test(t)) throw new Error(`Fair Housing: protected-class/proxy language detected in ${label} (${re}).`);
    }
  }
}
