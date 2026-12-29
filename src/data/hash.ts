// src/data/hash.ts
// Tiny stable string hash shared by the deterministic sandbox generators (MLS
// histories, foreclosure stages). FNV-1a so the same id always yields the same
// synthetic data — no Math.random, reproducible across runs.

/** FNV-1a 32-bit hash of a string -> unsigned int. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
