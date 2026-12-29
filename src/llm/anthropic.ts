// src/llm/anthropic.ts
// One thin wrapper used by briefs, outreach, and offer drafting. Enforces
// JSON-only output and parses defensively (strips code fences). The model is
// env-configurable.
//
// Offline-safe: when no ANTHROPIC_API_KEY is set, callers pass a deterministic
// `fallback` so the slice still produces a complete report without a live key.
// A client can be injected for testing. The LLM only writes prose — it never
// computes a number, score, or probability anywhere in this codebase.

import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env";

export interface AnthropicLike {
  messages: {
    create(args: any): Promise<{ content: Array<{ type: string; text?: string }> }>;
  };
}

export interface CompleteJsonOpts<T> {
  /** Deterministic value returned when offline (no API key). */
  fallback?: () => T;
  /** Inject a client (tests / custom transport). Presence forces the online path. */
  client?: AnthropicLike;
}

export async function completeJson<T>(
  system: string,
  user: string,
  opts: CompleteJsonOpts<T> = {},
): Promise<T> {
  const online = opts.client !== undefined || env.ANTHROPIC_API_KEY.length > 0;
  if (!online) {
    if (opts.fallback) return opts.fallback();
    throw new Error("ANTHROPIC_API_KEY is not set and no offline fallback was provided.");
  }

  const client: AnthropicLike = opts.client ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const res = await client.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 1500,
    system: system + "\nReturn ONLY valid JSON. No prose, no markdown fences.",
    messages: [{ role: "user", content: user }],
  });
  const text = res.content
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
  const cleaned = text.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned) as T;
}
