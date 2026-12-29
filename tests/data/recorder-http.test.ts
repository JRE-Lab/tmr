import { describe, it, expect, vi } from "vitest";
import { HttpRecorderSource, type RecorderHttpConfig } from "../../src/data/recorder-http";
import { parseIcrisHtml } from "../../src/data/recorder-parse";

const HTML = `<table><tr><td>2026-03-01</td><td>NOTICE OF DEFAULT</td></tr></table>`;

function baseCfg(over: Partial<RecorderHttpConfig> = {}): RecorderHttpConfig {
  return {
    searchUrl: "https://example/recorder",
    buildRequest: (name) => ({ url: `https://example/recorder?name=${encodeURIComponent(name)}` }),
    parseDocs: parseIcrisHtml,
    minIntervalMs: 0,
    ...over,
  };
}

describe("HttpRecorderSource", () => {
  it("fetches the search page and parses recorded documents", async () => {
    const fetchImpl = vi.fn(async (_u: string) => ({ ok: true, text: async () => HTML }) as unknown as Response);
    const src = new HttpRecorderSource("Washoe", baseCfg({ fetchImpl: fetchImpl as unknown as typeof fetch }));
    const docs = await src.searchByName("Smith John");
    expect(docs).toEqual([{ type: "notice_of_default", recordedDate: "2026-03-01" }]);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain("Smith%20John");
  });

  it("throws on a non-OK response", async () => {
    const fetchImpl = (async () => ({ ok: false, status: 503, statusText: "busy" }) as unknown as Response) as unknown as typeof fetch;
    const src = new HttpRecorderSource("Washoe", baseCfg({ fetchImpl }));
    await expect(src.searchByName("x")).rejects.toThrow(/503|recorder search/i);
  });

  it("throttles between requests using the injected clock", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fetchImpl = (async () => ({ ok: true, text: async () => HTML }) as unknown as Response) as unknown as typeof fetch;
    const src = new HttpRecorderSource("Washoe", baseCfg({ minIntervalMs: 2000, nowMs: () => 1000, sleep, fetchImpl }));
    await src.searchByName("a");
    await src.searchByName("b");
    expect(sleep).toHaveBeenCalled(); // polite throttle engaged
  });
});
