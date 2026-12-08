import { describe, expect, it } from "vitest";
import { cellText, guessColumns, parseCsv, parseDate, parseType, toImportRows, TEMPLATE_CSV } from "@/lib/import/parse";

describe("parseCsv", () => {
  it("reads quoted fields, doubled quotes, newlines in quotes and CRLF", () => {
    expect(parseCsv('Name,Note\r\n"Joshi, Kunal","said ""hi""\nthen left"\r\nAmit,ok\r\n')).toEqual([
      ["Name", "Note"],
      ["Joshi, Kunal", 'said "hi"\nthen left'],
      ["Amit", "ok"],
    ]);
  });
  it("detects semicolon and tab separators, drops a BOM and blank lines", () => {
    expect(parseCsv("﻿Name;Phone\n\nA;1\n")).toEqual([["Name", "Phone"], ["A", "1"]]);
    expect(parseCsv("Name\tPhone\nA\t1")).toEqual([["Name", "Phone"], ["A", "1"]]);
  });
  it("parses the template", () => {
    expect(parseCsv(TEMPLATE_CSV)).toHaveLength(3);
  });
});

describe("guessColumns", () => {
  it("guesses common gym sheet headers", () => {
    expect(guessColumns(["Sr No", "Member Name", "Mobile No", "Plan", "Trainer", "Joining Date", "Expiry Date"])).toEqual({
      name: 1, phone: 2, status: 3, trainer: 4, joined: 5, endsOn: 6,
    });
  });
  it("doesn't give one column to two fields", () => {
    const m = guessColumns(["Name", "Contact"]);
    expect(m).toEqual({ name: 0, phone: 1 });
  });
  it("matches 'Membership end date' to the end date, not the type", () => {
    expect(guessColumns(["Name", "Phone", "Membership end date"]).endsOn).toBe(2);
  });
});

describe("cells and rows", () => {
  it("turns spreadsheet dates and numbers into text", () => {
    expect(cellText(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01-05");
    expect(cellText(9822041187)).toBe("9822041187");
    expect(cellText(null)).toBe("");
  });
  it("numbers rows as the sheet does and skips empty ones", () => {
    const rows = toImportRows([["Priya", "98220 41187"], ["", ""], ["Amit", "9028177415"]], { name: 0, phone: 1 });
    expect(rows).toEqual([{ row: 2, name: "Priya", phone: "98220 41187" }, { row: 4, name: "Amit", phone: "9028177415" }]);
  });
});

describe("parseDate (day first)", () => {
  it.each([
    ["05/01/2026", "2026-01-05"],
    ["5-1-26", "2026-01-05"],
    ["05.01.2026", "2026-01-05"],
    ["2026-01-05", "2026-01-05"],
    ["5 Jan 2026", "2026-01-05"],
    ["5-January-2026", "2026-01-05"],
    ["Jan 5 2026", null],
    ["31/02/2026", null],
    ["13/13/2026", null],
    ["soon", null],
  ])("%s → %s", (input, out) => {
    expect(parseDate(input)).toBe(out);
  });
});

describe("parseType", () => {
  it.each([
    ["", { status: "active", track: null }],
    ["PT", { status: "active", track: "pt" }],
    ["Personal Training", { status: "active", track: "pt" }],
    ["Trial", { status: "trial", track: null }],
    ["enquiry", { status: "enquiry", track: null }],
    ["Quarterly", { status: "active", track: null }],
    ["Member", { status: "active", track: null }],
    ["zumba", null],
  ])("%s", (input, out) => {
    expect(parseType(input)).toEqual(out);
  });
});
