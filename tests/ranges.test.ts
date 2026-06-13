import { describe, expect, test } from "bun:test";
import { PdfEngineError, parseOptionalPageRanges, parsePageRanges, uniquePageIndices } from "../src";

describe("page range parsing", () => {
  test("parses ranges into zero-based groups", () => {
    expect(parsePageRanges("1-3, 5", 8)).toEqual([
      { label: "1-3", indices: [0, 1, 2] },
      { label: "5", indices: [4] }
    ]);
  });

  test("deduplicates page indices while preserving first-seen order", () => {
    const groups = parsePageRanges("1-3,2,5", 8);
    expect(uniquePageIndices(groups)).toEqual([0, 1, 2, 4]);
  });

  test("returns all one-based pages for optional blank range", () => {
    expect(parseOptionalPageRanges("", 4)).toEqual([1, 2, 3, 4]);
  });

  test("rejects out-of-range pages", () => {
    expect(() => parsePageRanges("2-9", 4)).toThrow(PdfEngineError);
  });
});
