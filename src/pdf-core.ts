import { PDF as LibPDF, type PermissionOptions, type SaveOptions } from "@libpdf/core";
import { EncryptedPDFError, PDFDocument, PDFImage, StandardFonts, degrees, rgb } from "pdf-lib";
import { assertNotAborted, PdfEngineError, toPdfEngineError } from "./errors";
import { parsePageRanges, uniquePageIndices } from "./ranges";
import type {
  CompressLevel,
  CropMarginMode,
  ImageFitMode,
  ImageMarginMode,
  ImagePageMode,
  OperationOptions,
  PageNumberPosition,
  PageNumberStyle,
  PageRangeTarget,
  PdfInput,
  PdfOperationResult,
  SplitMode
} from "./types";
import { a4Portrait, chunkIndices, formatBytes, readBytes, reportProgress, safeBaseName, transferableBuffer } from "./utils";

export interface MergePdfsOptions extends OperationOptions {
  outputFileName?: string;
}

export interface SplitPdfOptions extends OperationOptions {
  mode: SplitMode;
  ranges?: string;
  maxOutputs?: number;
}

export interface RotatePdfOptions extends OperationOptions {
  angle: 90 | 180 | 270;
  target?: PageRangeTarget;
  ranges?: string;
}

export interface DeletePdfPagesOptions extends OperationOptions {
  ranges: string;
}

export interface CropPdfOptions extends OperationOptions {
  target?: PageRangeTarget;
  ranges?: string;
  margin?: CropMarginMode;
}

export interface AddPageNumbersOptions extends OperationOptions {
  target?: PageRangeTarget;
  ranges?: string;
  position?: PageNumberPosition;
  style?: PageNumberStyle;
}

export interface CompressPdfOptions extends OperationOptions {
  level?: CompressLevel;
}

export interface PasswordProtectPdfOptions extends OperationOptions {
  password: string;
}

export interface UnlockPdfOptions extends OperationOptions {
  knownPassword: string;
}

export interface ImagesToPdfOptions extends OperationOptions {
  pageMode?: ImagePageMode;
  margin?: ImageMarginMode;
  fit?: ImageFitMode;
  outputFileName?: string;
}

const defaultMaxSplitOutputs = 200;

function loadError(error: unknown, action: string): PdfEngineError {
  if (error instanceof EncryptedPDFError) {
    return new PdfEngineError("encrypted-pdf", `Encrypted PDFs cannot be ${action}.`);
  }
  return toPdfEngineError(error, `PDF could not be ${action}.`);
}

async function loadPdf(input: PdfInput, action: string): Promise<PDFDocument> {
  try {
    const pdf = await PDFDocument.load(await readBytes(input));
    if (pdf.isEncrypted) {
      throw new PdfEngineError("encrypted-pdf", `Encrypted PDFs cannot be ${action}.`);
    }
    return pdf;
  } catch (error) {
    throw loadError(error, action);
  }
}

async function createPdfFromPages(sourcePdf: PDFDocument, indices: number[], options?: OperationOptions): Promise<ArrayBuffer> {
  const outputPdf = await PDFDocument.create();
  const chunks = chunkIndices(indices, 24);

  for (const chunk of chunks) {
    assertNotAborted(options?.signal);
    const copiedPages = await outputPdf.copyPages(sourcePdf, chunk);
    copiedPages.forEach((page) => outputPdf.addPage(page));
    await Promise.resolve();
  }

  return transferableBuffer(
    await outputPdf.save({
      useObjectStreams: true,
      objectsPerTick: 50
    })
  );
}

function normalizedRotation(angle: number): 0 | 90 | 180 | 270 {
  const normalized = ((angle % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) return normalized;
  return 0;
}

function marginPoints(mode: ImageMarginMode): number {
  if (mode === "none") return 0;
  if (mode === "narrow") return 18;
  return 36;
}

function cropMarginPoints(mode: CropMarginMode): number {
  if (mode === "small") return 12;
  if (mode === "large") return 36;
  return 24;
}

function targetPageIndices(pdf: PDFDocument, target: PageRangeTarget, ranges: string | undefined): number[] {
  if (target === "selected") {
    return uniquePageIndices(parsePageRanges(ranges ?? "", pdf.getPageCount()));
  }

  return pdf.getPageIndices();
}

function pageSizeForImage(image: PDFImage, mode: ImagePageMode): { width: number; height: number } {
  if (mode === "portrait") return a4Portrait;
  if (mode === "landscape") return { width: a4Portrait.height, height: a4Portrait.width };
  return image.width >= image.height ? { width: a4Portrait.height, height: a4Portrait.width } : a4Portrait;
}

function pageNumberText(style: PageNumberStyle, pageNumber: number, totalPages: number): string {
  if (style === "total") return `${pageNumber} / ${totalPages}`;
  return `${pageNumber}`;
}

function pageNumberPosition(
  position: PageNumberPosition,
  box: { x: number; y: number; width: number; height: number },
  textWidth: number,
  size: number
): { x: number; y: number } {
  const margin = 36;
  const minX = box.x + margin;
  const maxX = box.x + box.width - margin - textWidth;
  const centerX = box.x + (box.width - textWidth) / 2;
  const bottomY = box.y + margin;
  const topY = box.y + box.height - margin - size;

  if (position === "bottom-left") return { x: minX, y: bottomY };
  if (position === "bottom-right") return { x: maxX, y: bottomY };
  if (position === "top-left") return { x: minX, y: topY };
  if (position === "top-right") return { x: maxX, y: topY };
  if (position === "top-center") return { x: centerX, y: topY };
  return { x: centerX, y: bottomY };
}

function compressionSaveOptions(level: CompressLevel): SaveOptions {
  if (level === "strong") {
    return {
      compressStreams: true,
      compressionThreshold: 0,
      subsetFonts: true,
      useXRefStream: true
    };
  }

  if (level === "quality") {
    return {
      compressStreams: true,
      compressionThreshold: 1024,
      subsetFonts: false,
      useXRefStream: true
    };
  }

  return {
    compressStreams: true,
    compressionThreshold: 512,
    subsetFonts: false,
    useXRefStream: true
  };
}

function allPermissionsAllowed(): PermissionOptions {
  return {
    print: true,
    printHighQuality: true,
    modify: true,
    copy: true,
    annotate: true,
    fillForms: true,
    accessibility: true,
    assemble: true
  };
}

async function embedInputImage(pdf: PDFDocument, entry: PdfInput): Promise<PDFImage> {
  const extension = entry.name.toLowerCase().split(".").pop();
  const bytes = await readBytes(entry);

  if (extension === "jpg" || extension === "jpeg") {
    return pdf.embedJpg(bytes);
  }

  if (extension === "png") {
    return pdf.embedPng(bytes);
  }

  throw new PdfEngineError("unsupported-image", "Only JPG and PNG can be embedded directly. Normalize other image formats first.", {
    fileName: entry.name
  });
}

export async function mergePdfs(files: PdfInput[], options: MergePdfsOptions = {}): Promise<PdfOperationResult> {
  if (files.length < 2) {
    throw new PdfEngineError("empty-input", "At least two PDFs are required.");
  }

  const targetPdf = await PDFDocument.create();
  const fileProgressSpan = 78 / files.length;
  let pageCount = 0;

  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    assertNotAborted(options.signal);
    const entry = files[fileIndex];
    if (!entry) continue;
    reportProgress(options, { percent: 5 + fileIndex * fileProgressSpan, stage: "reading", fileName: entry.name });

    const sourcePdf = await loadPdf(entry, "merged");
    const indices = sourcePdf.getPageIndices();
    if (indices.length === 0) {
      throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: entry.name });
    }
    pageCount += indices.length;

    const chunks = chunkIndices(indices, 24);
    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      assertNotAborted(options.signal);
      const chunk = chunks[chunkIndex] ?? [];
      const copiedPages = await targetPdf.copyPages(sourcePdf, chunk);
      copiedPages.forEach((page) => targetPdf.addPage(page));
      const fileRatio = (chunkIndex + 1) / chunks.length;
      const percent = 5 + fileIndex * fileProgressSpan + fileRatio * fileProgressSpan;
      reportProgress(options, { percent, stage: "copying", fileName: entry.name, pageCount: indices.length });
      await Promise.resolve();
    }
  }

  reportProgress(options, { percent: 90, stage: "saving" });
  const mergedBytes = await targetPdf.save({
    useObjectStreams: true,
    objectsPerTick: 50
  });

  return {
    outputs: [
      {
        fileName: options.outputFileName ?? `${safeBaseName(files[0]?.name ?? "merged", "merged")}-merged.pdf`,
        buffer: transferableBuffer(mergedBytes),
        mimeType: "application/pdf"
      }
    ],
    stats: { fileCount: files.length, pageCount }
  };
}

export async function splitPdf(input: PdfInput, options: SplitPdfOptions): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const sourcePdf = await loadPdf(input, "split");
  const pageCount = sourcePdf.getPageCount();
  if (pageCount === 0) {
    throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: input.name });
  }

  const maxOutputs = options.maxOutputs ?? defaultMaxSplitOutputs;
  const baseName = safeBaseName(input.name, "pdf");

  if (options.mode === "single-pages") {
    if (pageCount > maxOutputs) {
      throw new PdfEngineError("too-many-outputs", "Too many output files.", { pageCount, maxOutputs });
    }

    const outputs = [];
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
      assertNotAborted(options.signal);
      reportProgress(options, {
        percent: 8 + (pageIndex / pageCount) * 86,
        stage: "splitting",
        pageNumber: pageIndex + 1,
        pageCount
      });
      outputs.push({
        fileName: `${baseName}-page-${pageIndex + 1}.pdf`,
        buffer: await createPdfFromPages(sourcePdf, [pageIndex], options),
        mimeType: "application/pdf"
      });
    }

    return { outputs, stats: { pageCount, outputCount: outputs.length, mode: options.mode } };
  }

  const groups = parsePageRanges(options.ranges ?? "", pageCount);
  if (options.mode === "extract") {
    const indices = uniquePageIndices(groups);
    reportProgress(options, { percent: 35, stage: "copying", pageCount: indices.length });
    const outputs = [
      {
        fileName: `${baseName}-pages-${groups.map((group) => group.label).join("-")}.pdf`,
        buffer: await createPdfFromPages(sourcePdf, indices, options),
        mimeType: "application/pdf"
      }
    ];
    return { outputs, stats: { pageCount, extractedPages: indices.length, outputCount: 1, mode: options.mode } };
  }

  if (groups.length > maxOutputs) {
    throw new PdfEngineError("too-many-outputs", "Too many output files.", { outputCount: groups.length, maxOutputs });
  }

  const outputs = [];
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    assertNotAborted(options.signal);
    const group = groups[groupIndex];
    if (!group) continue;
    reportProgress(options, {
      percent: 8 + (groupIndex / groups.length) * 86,
      stage: "splitting",
      outputIndex: groupIndex + 1,
      outputCount: groups.length
    });
    outputs.push({
      fileName: `${baseName}-pages-${group.label}.pdf`,
      buffer: await createPdfFromPages(sourcePdf, group.indices, options),
      mimeType: "application/pdf"
    });
  }

  return { outputs, stats: { pageCount, outputCount: outputs.length, mode: options.mode } };
}

export async function rotatePdf(input: PdfInput, options: RotatePdfOptions): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const pdf = await loadPdf(input, "rotated");
  const pageCount = pdf.getPageCount();
  if (pageCount === 0) throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: input.name });

  const indices = targetPageIndices(pdf, options.target ?? "all", options.ranges);
  indices.forEach((pageIndex, index) => {
    const page = pdf.getPage(pageIndex);
    const currentAngle = page.getRotation().angle;
    page.setRotation(degrees(normalizedRotation(currentAngle + options.angle)));
    reportProgress(options, { percent: 10 + (index / indices.length) * 78, stage: "rotating", pageNumber: pageIndex + 1, pageCount });
  });

  await Promise.resolve();
  reportProgress(options, { percent: 90, stage: "saving" });
  const bytes = await pdf.save({ useObjectStreams: true, objectsPerTick: 50 });

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-rotated.pdf`, buffer: transferableBuffer(bytes), mimeType: "application/pdf" }],
    stats: { pageCount, changedPages: indices.length, angle: options.angle }
  };
}

export async function deletePdfPages(input: PdfInput, options: DeletePdfPagesOptions): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const sourcePdf = await loadPdf(input, "edited");
  const pageCount = sourcePdf.getPageCount();
  if (pageCount === 0) throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: input.name });

  const deleteSet = new Set(uniquePageIndices(parsePageRanges(options.ranges, pageCount)));
  if (deleteSet.size === 0) {
    throw new PdfEngineError("page-range-required", "Pages to delete are required.");
  }

  if (deleteSet.size >= pageCount) {
    throw new PdfEngineError("invalid-page-range", "At least one page must remain.", { pageCount, deleteCount: deleteSet.size });
  }

  const keepIndices = sourcePdf.getPageIndices().filter((pageIndex) => !deleteSet.has(pageIndex));
  reportProgress(options, { percent: 35, stage: "deleting", pageCount });
  const buffer = await createPdfFromPages(sourcePdf, keepIndices, options);

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-pages-deleted.pdf`, buffer, mimeType: "application/pdf" }],
    stats: { pageCount, deletedPages: deleteSet.size, remainingPages: keepIndices.length }
  };
}

export async function cropPdf(input: PdfInput, options: CropPdfOptions = {}): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const pdf = await loadPdf(input, "cropped");
  const pageCount = pdf.getPageCount();
  if (pageCount === 0) throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: input.name });

  const indices = targetPageIndices(pdf, options.target ?? "all", options.ranges);
  if (indices.length === 0) {
    throw new PdfEngineError("page-range-required", "Pages to crop are required.");
  }

  const requestedMargin = cropMarginPoints(options.margin ?? "standard");
  indices.forEach((pageIndex, index) => {
    const page = pdf.getPage(pageIndex);
    const cropBox = page.getCropBox();
    const maxSafeMargin = Math.floor((Math.min(cropBox.width, cropBox.height) - 72) / 2);
    if (maxSafeMargin < 1) {
      throw new PdfEngineError("invalid-page-range", "Page crop box is too small to crop safely.", { pageNumber: pageIndex + 1 });
    }

    const margin = Math.min(requestedMargin, maxSafeMargin);
    page.setCropBox(cropBox.x + margin, cropBox.y + margin, cropBox.width - margin * 2, cropBox.height - margin * 2);
    reportProgress(options, { percent: 10 + (index / indices.length) * 78, stage: "cropping", pageNumber: pageIndex + 1, pageCount });
  });

  await Promise.resolve();
  reportProgress(options, { percent: 90, stage: "saving" });
  const bytes = await pdf.save({ useObjectStreams: true, objectsPerTick: 50 });

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-cropped.pdf`, buffer: transferableBuffer(bytes), mimeType: "application/pdf" }],
    stats: { pageCount, changedPages: indices.length, margin: options.margin ?? "standard" }
  };
}

export async function addPageNumbers(input: PdfInput, options: AddPageNumbersOptions = {}): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const pdf = await loadPdf(input, "numbered");
  const pageCount = pdf.getPageCount();
  if (pageCount === 0) throw new PdfEngineError("empty-pdf", "PDF has no pages.", { fileName: input.name });

  const indices = targetPageIndices(pdf, options.target ?? "all", options.ranges);
  if (indices.length === 0) {
    throw new PdfEngineError("page-range-required", "Pages to number are required.");
  }

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = 11;
  const style = options.style ?? "plain";
  const position = options.position ?? "bottom-center";

  indices.forEach((pageIndex, index) => {
    const page = pdf.getPage(pageIndex);
    const text = pageNumberText(style, pageIndex + 1, pageCount);
    const textWidth = font.widthOfTextAtSize(text, size);
    const cropBox = page.getCropBox();
    const { x, y } = pageNumberPosition(position, cropBox, textWidth, size);
    page.drawText(text, {
      x,
      y,
      size,
      font,
      color: rgb(0.07, 0.09, 0.16),
      opacity: 0.78
    });
    reportProgress(options, { percent: 10 + (index / indices.length) * 78, stage: "numbering", pageNumber: pageIndex + 1, pageCount });
  });

  await Promise.resolve();
  reportProgress(options, { percent: 90, stage: "saving" });
  const bytes = await pdf.save({ useObjectStreams: true, objectsPerTick: 50 });

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-page-numbers.pdf`, buffer: transferableBuffer(bytes), mimeType: "application/pdf" }],
    stats: { pageCount, changedPages: indices.length, position, style }
  };
}

export async function compressPdf(input: PdfInput, options: CompressPdfOptions = {}): Promise<PdfOperationResult> {
  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const originalBytes = await readBytes(input);
  const pdf = await LibPDF.load(originalBytes);

  if (pdf.isEncrypted) {
    throw new PdfEngineError("encrypted-pdf", "Encrypted PDFs cannot be compressed.");
  }

  const level = options.level ?? "standard";
  reportProgress(options, { percent: 35, stage: "compressing", fileName: input.name });
  const optimizedBytes = await pdf.save(compressionSaveOptions(level));
  const reductionBytes = originalBytes.byteLength - optimizedBytes.byteLength;
  const reductionPercent = Math.max(0, (reductionBytes / Math.max(1, originalBytes.byteLength)) * 100);

  reportProgress(options, { percent: 92, stage: "saving" });
  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-compressed.pdf`, buffer: transferableBuffer(optimizedBytes), mimeType: "application/pdf" }],
    stats: {
      level,
      originalSize: originalBytes.byteLength,
      outputSize: optimizedBytes.byteLength,
      reductionBytes,
      reductionPercent,
      originalSizeLabel: formatBytes(originalBytes.byteLength),
      outputSizeLabel: formatBytes(optimizedBytes.byteLength)
    }
  };
}

export async function passwordProtectPdf(input: PdfInput, options: PasswordProtectPdfOptions): Promise<PdfOperationResult> {
  if (!options.password) {
    throw new PdfEngineError("invalid-password", "Password is required.");
  }

  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const bytes = await readBytes(input);
  const pdf = await LibPDF.load(bytes);

  if (pdf.isEncrypted) {
    throw new PdfEngineError("encrypted-pdf", "PDF is already encrypted.");
  }

  reportProgress(options, { percent: 45, stage: "protecting", fileName: input.name });
  pdf.setProtection({
    userPassword: options.password,
    ownerPassword: options.password,
    algorithm: "AES-256",
    permissions: allPermissionsAllowed()
  });

  reportProgress(options, { percent: 88, stage: "saving" });
  const protectedBytes = await pdf.save({
    compressStreams: true,
    useXRefStream: true
  });

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-protected.pdf`, buffer: transferableBuffer(protectedBytes), mimeType: "application/pdf" }],
    stats: { algorithm: "AES-256" }
  };
}

export async function unlockPdf(input: PdfInput, options: UnlockPdfOptions): Promise<PdfOperationResult> {
  if (!options.knownPassword) {
    throw new PdfEngineError("invalid-password", "Known password is required.");
  }

  reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
  const bytes = await readBytes(input);
  let pdf: Awaited<ReturnType<typeof LibPDF.load>>;

  try {
    pdf = await LibPDF.load(bytes, { credentials: options.knownPassword });
  } catch {
    throw new PdfEngineError("invalid-password", "Password is incorrect or the encryption format is unsupported.");
  }

  if (!pdf.isEncrypted) {
    throw new PdfEngineError("invalid-password", "PDF does not appear to be password protected.");
  }

  if (!pdf.isAuthenticated) {
    const authentication = pdf.authenticate(options.knownPassword);
    if (!authentication.authenticated) {
      throw new PdfEngineError("invalid-password", "Password is incorrect or the encryption format is unsupported.");
    }
  }

  reportProgress(options, { percent: 45, stage: "unlocking", fileName: input.name });
  try {
    pdf.removeProtection();
  } catch {
    throw new PdfEngineError("permission-denied", "This password cannot remove PDF protection.");
  }

  reportProgress(options, { percent: 88, stage: "saving" });
  const unlockedBytes = await pdf.save({
    compressStreams: true,
    useXRefStream: true
  });

  return {
    outputs: [{ fileName: `${safeBaseName(input.name)}-unlocked.pdf`, buffer: transferableBuffer(unlockedBytes), mimeType: "application/pdf" }],
    stats: { unlocked: true }
  };
}

export async function imagesToPdf(files: PdfInput[], options: ImagesToPdfOptions = {}): Promise<PdfOperationResult> {
  if (files.length === 0) {
    throw new PdfEngineError("empty-input", "At least one image is required.");
  }

  const pdf = await PDFDocument.create();
  const margin = marginPoints(options.margin ?? "normal");
  const pageMode = options.pageMode ?? "auto";
  const fit = options.fit ?? "fit";

  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    assertNotAborted(options.signal);
    const entry = files[fileIndex];
    if (!entry) continue;
    reportProgress(options, { percent: 5 + (fileIndex / files.length) * 82, stage: "reading", fileName: entry.name });
    const image = await embedInputImage(pdf, entry);
    const pageSize = pageSizeForImage(image, pageMode);
    const availableWidth = Math.max(1, pageSize.width - margin * 2);
    const availableHeight = Math.max(1, pageSize.height - margin * 2);
    const scale = fit === "fill" ? Math.max(availableWidth / image.width, availableHeight / image.height) : Math.min(availableWidth / image.width, availableHeight / image.height);
    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    const page = pdf.addPage([pageSize.width, pageSize.height]);
    page.drawImage(image, {
      x: (pageSize.width - drawWidth) / 2,
      y: (pageSize.height - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight
    });
    reportProgress(options, { percent: 10 + ((fileIndex + 1) / files.length) * 78, stage: "converting", fileName: entry.name });
    await Promise.resolve();
  }

  reportProgress(options, { percent: 92, stage: "saving" });
  const bytes = await pdf.save({
    useObjectStreams: true,
    objectsPerTick: 50
  });
  const baseName = files.length === 1 ? safeBaseName(files[0]?.name ?? "image") : `${safeBaseName(files[0]?.name ?? "images")}-images`;

  return {
    outputs: [
      {
        fileName: options.outputFileName ?? `${baseName}.pdf`,
        buffer: transferableBuffer(bytes),
        mimeType: "application/pdf"
      }
    ],
    stats: { imageCount: files.length, pageMode, margin: options.margin ?? "normal", fit }
  };
}
