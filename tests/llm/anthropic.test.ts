import { describe, it, expect, vi } from "vitest";
import { completeJson } from "../../src/llm/anthropic";

const fakeClient = (text: string) => ({
  messages: { create: vi.fn(async () => ({ content: [{ type: "text", text }] })) },
});

describe("completeJson", () => {
  it("parses fenced JSON from the model response (online path via injected client)", async () => {
    const out = await completeJson<{ ok: boolean }>("system", "user", {
      client: fakeClient('```json\n{"ok":true}\n```') as any,
    });
    expect(out.ok).toBe(true);
  });

  it("parses bare JSON (no code fences) too", async () => {
    const out = await completeJson<{ n: number }>("s", "u", { client: fakeClient('{"n":42}') as any });
    expect(out.n).toBe(42);
  });

  it("returns the offline fallback when no API key is configured", async () => {
    const out = await completeJson<{ ok: boolean }>("s", "u", { fallback: () => ({ ok: true }) });
    expect(out.ok).toBe(true);
  });

  it("throws offline when no fallback is provided (never silently fabricates)", async () => {
    await expect(completeJson("s", "u")).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });
});
