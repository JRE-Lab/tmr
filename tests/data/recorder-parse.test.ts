import { describe, it, expect } from "vitest";
import { classifyDocType, extractDate, parseIcrisHtml } from "../../src/data/recorder-parse";

describe("classifyDocType", () => {
  it("maps recorder document descriptions to canonical types", () => {
    expect(classifyDocType("NOTICE OF DEFAULT")).toBe("notice_of_default");
    expect(classifyDocType("Notice of Trustee's Sale")).toBe("notice_of_trustee_sale");
    expect(classifyDocType("TRUSTEE'S DEED UPON SALE")).toBe("trustees_deed");
    expect(classifyDocType("Deed of Trust")).toBe("deed_of_trust");
    expect(classifyDocType("Full Reconveyance")).toBe("reconveyance");
    expect(classifyDocType("Grant Bargain Sale Deed")).toBe("grant_deed");
    expect(classifyDocType("ucc financing statement")).toBe("other");
  });
});

describe("extractDate", () => {
  it("parses ISO and US date formats to ISO", () => {
    expect(extractDate("recorded 2026-03-01")).toBe("2026-03-01");
    expect(extractDate("07/15/2021 doc")).toBe("2021-07-15");
    expect(extractDate("no date here")).toBeUndefined();
  });
});

describe("parseIcrisHtml", () => {
  it("extracts recognized recorded documents from an HTML result table", () => {
    const html = `<table>
      <tr><th>Date</th><th>Type</th><th>Party</th></tr>
      <tr><td>2026-03-01</td><td>NOTICE OF DEFAULT</td><td>SMITH JOHN</td></tr>
      <tr><td>07/15/2021</td><td>DEED OF TRUST</td><td>SMITH JOHN</td></tr>
      <tr><td>2019-01-01</td><td>UCC STATEMENT</td><td>X</td></tr>
    </table>`;
    const docs = parseIcrisHtml(html);
    expect(docs).toEqual([
      { type: "notice_of_default", recordedDate: "2026-03-01" },
      { type: "deed_of_trust", recordedDate: "2021-07-15" },
    ]);
  });

  it("returns an empty list for a no-results page", () => {
    expect(parseIcrisHtml("<html><body>No records found.</body></html>")).toEqual([]);
  });
});
