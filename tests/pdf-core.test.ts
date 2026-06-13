import { describe, expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { addPageNumbers, deletePdfPages, imagesToPdf, mergePdfs, rotatePdf, splitPdf, type PdfInput } from "../src";

async function samplePdf(name: string, pages: number): Promise<PdfInput> {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) {
    pdf.addPage([120, 120]);
  }
  return {
    name,
    data: await pdf.save()
  };
}

async function pageCount(buffer: ArrayBuffer): Promise<number> {
  const pdf = await PDFDocument.load(buffer);
  return pdf.getPageCount();
}

describe("PDF core operations", () => {
  test("merges PDFs", async () => {
    const result = await mergePdfs([await samplePdf("a.pdf", 1), await samplePdf("b.pdf", 2)]);
    expect(result.outputs).toHaveLength(1);
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(3);
  });

  test("extracts selected pages", async () => {
    const result = await splitPdf(await samplePdf("source.pdf", 4), { mode: "extract", ranges: "2-3" });
    expect(result.outputs).toHaveLength(1);
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(2);
  });

  test("deletes pages while keeping at least one page", async () => {
    const result = await deletePdfPages(await samplePdf("source.pdf", 4), { ranges: "2-4" });
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(1);
  });

  test("rotates pages and preserves page count", async () => {
    const result = await rotatePdf(await samplePdf("source.pdf", 2), { angle: 90 });
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(2);
  });

  test("adds numeric page numbers", async () => {
    const result = await addPageNumbers(await samplePdf("source.pdf", 2));
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(2);
  });

  test("creates a PDF from PNG images", async () => {
    const onePixelPng = Uint8Array.from([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31,
      21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 15, 4, 0, 9, 251, 3, 253, 160, 117, 219,
      199, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130
    ]);
    const result = await imagesToPdf([{ name: "pixel.png", data: onePixelPng }]);
    expect(await pageCount(result.outputs[0]!.buffer)).toBe(1);
  });
});
