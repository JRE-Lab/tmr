import { describe, it, expect } from "vitest";
import { deriveForeclosure, deriveOrigination } from "../../src/data/recorder-derive";
import type { RecorderDoc } from "../../src/data/recorder";

const doc = (type: RecorderDoc["type"], recordedDate: string): RecorderDoc => ({ type, recordedDate });

describe("deriveForeclosure", () => {
  it("returns the most recent active foreclosure stage", () => {
    const f = deriveForeclosure([doc("notice_of_default", "2026-01-10"), doc("notice_of_trustee_sale", "2026-04-01")]);
    expect(f).toEqual({ stage: "notice_of_sale", recordedDate: "2026-04-01" });
  });

  it("maps a notice of default to the nod stage", () => {
    expect(deriveForeclosure([doc("notice_of_default", "2026-02-01")])).toEqual({ stage: "nod", recordedDate: "2026-02-01" });
  });

  it("treats a completed trustee's deed as resolved (no active foreclosure)", () => {
    const f = deriveForeclosure([doc("notice_of_default", "2025-06-01"), doc("trustees_deed", "2025-10-01")]);
    expect(f).toBeUndefined();
  });

  it("returns undefined when there are no foreclosure recordings", () => {
    expect(deriveForeclosure([doc("grant_deed", "2020-01-01"), doc("deed_of_trust", "2020-01-01")])).toBeUndefined();
  });
});

describe("deriveOrigination", () => {
  it("returns the latest deed-of-trust recording date as the origination proxy", () => {
    expect(deriveOrigination([doc("deed_of_trust", "2015-03-01"), doc("deed_of_trust", "2021-07-15")])).toBe("2021-07-15");
  });

  it("returns undefined when the loan was reconveyed (paid off / free and clear)", () => {
    expect(deriveOrigination([doc("deed_of_trust", "2018-05-01"), doc("reconveyance", "2023-02-01")])).toBeUndefined();
  });

  it("returns undefined when there is no deed of trust", () => {
    expect(deriveOrigination([doc("grant_deed", "2019-01-01")])).toBeUndefined();
  });
});
