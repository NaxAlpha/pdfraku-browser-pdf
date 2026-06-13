import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { assertNotAborted, PdfEngineError, toPdfEngineError } from "./errors";
import { parsePageRanges, uniquePageIndices } from "./ranges";
import type { OperationOptions, PdfImageFormat, PdfImageQuality, PdfInput, PdfOperationResult } from "./types";
import { canvasPixelLimit, canvasToBlob, readBytes, reportProgress, safeBaseName } from "./utils";

export interface RenderPdfPagesOptions extends OperationOptions {
  format: PdfImageFormat;
  quality?: PdfImageQuality;
  target?: "all" | "selected";
  ranges?: string;
  maxPages?: number;
  zipMultiple?: boolean;
}

let pdfJsLoad: Promise<typeof import("pdfjs-dist")> | undefined;

export function loadPdfJs(): Promise<typeof import("pdfjs-dist")> {
  pdfJsLoad ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
    return pdfjs as typeof import("pdfjs-dist");
  });
  return pdfJsLoad;
}

function selectedPdfImageIndices(pageCount: number, target: "all" | "selected", ranges: string | undefined): number[] {
  if (target === "all") {
    return Array.from({ length: pageCount }, (_, index) => index);
  }

  return uniquePageIndices(parsePageRanges(ranges ?? "", pageCount));
}

function pdfImageRenderSettings(quality: PdfImageQuality, format: PdfImageFormat): { scale: number; jpegQuality?: number } {
  if (quality === "high") return format === "jpg" ? { scale: 2.1, jpegQuality: 0.92 } : { scale: 2.1 };
  if (quality === "small") return format === "jpg" ? { scale: 1.15, jpegQuality: 0.72 } : { scale: 1.15 };
  return format === "jpg" ? { scale: 1.55, jpegQuality: 0.84 } : { scale: 1.55 };
}

function clampRenderScale(page: PDFPageProxy, requestedScale: number): number {
  const viewport = page.getViewport({ scale: 1 });
  const maxPixels = canvasPixelLimit();
  const maxScale = Math.sqrt(maxPixels / Math.max(1, viewport.width * viewport.height));
  return Math.max(0.7, Math.min(requestedScale, maxScale));
}

async function renderPdfPageToBlob(
  page: PDFPageProxy,
  format: PdfImageFormat,
  quality: PdfImageQuality,
  signal?: AbortSignal
): Promise<Blob> {
  const settings = pdfImageRenderSettings(quality, format);
  const scale = clampRenderScale(page, settings.scale);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d", { alpha: format === "png" });
  if (!context) throw new PdfEngineError("unsupported-browser", "Canvas is not available in this browser.");

  assertNotAborted(signal);
  context.save();
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
  const renderTask = page.render({
    canvas,
    canvasContext: context,
    viewport,
    background: "#ffffff"
  });
  signal?.addEventListener("abort", () => renderTask.cancel(), { once: true });
  await renderTask.promise;
  assertNotAborted(signal);
  const blob = await canvasToBlob(canvas, format === "jpg" ? "image/jpeg" : "image/png", settings.jpegQuality);
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  await new Promise((resolve) => window.setTimeout(resolve, 0));
  return blob;
}

export async function renderPdfPages(input: PdfInput, options: RenderPdfPagesOptions): Promise<PdfOperationResult> {
  const baseName = safeBaseName(input.name);
  const quality = options.quality ?? "standard";
  const target = options.target ?? "all";
  const maxPages = options.maxPages ?? 120;
  reportProgress(options, { percent: 2, stage: "reading", fileName: input.name });

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: await readBytes(input),
    useSystemFonts: true
  });
  let destroyedByAbort = false;
  const abortLoading = (): void => {
    destroyedByAbort = true;
    void loadingTask.destroy();
  };
  options.signal?.addEventListener("abort", abortLoading, { once: true });

  let pdf: PDFDocumentProxy | undefined;
  try {
    pdf = await loadingTask.promise;
    assertNotAborted(options.signal);

    const indices = selectedPdfImageIndices(pdf.numPages, target, options.ranges);
    if (indices.length === 0) {
      throw new PdfEngineError("page-range-required", "Pages to render are required.");
    }

    if (indices.length > maxPages) {
      throw new PdfEngineError("too-many-outputs", "Too many pages requested.", { pageCount: indices.length, maxPages });
    }

    const extension = options.format === "jpg" ? "jpg" : "png";
    const mimeType = options.format === "jpg" ? "image/jpeg" : "image/png";
    const rendered: Array<{ fileName: string; blob: Blob }> = [];

    for (let outputIndex = 0; outputIndex < indices.length; outputIndex += 1) {
      assertNotAborted(options.signal);
      const pageIndex = indices[outputIndex];
      if (pageIndex === undefined) continue;
      const pageNumber = pageIndex + 1;
      reportProgress(options, {
        percent: 8 + (outputIndex / indices.length) * 76,
        stage: "rendering",
        pageNumber,
        pageCount: pdf.numPages,
        outputIndex: outputIndex + 1,
        outputCount: indices.length
      });
      const page = await pdf.getPage(pageNumber);
      const blob = await renderPdfPageToBlob(page, options.format, quality, options.signal);
      rendered.push({
        fileName: `${baseName}-page-${pageNumber}.${extension}`,
        blob
      });
    }

    assertNotAborted(options.signal);
    if (rendered.length === 1 || options.zipMultiple === false) {
      reportProgress(options, { percent: 96, stage: "saving" });
      const outputs = [];
      for (const output of rendered) {
        outputs.push({ fileName: output.fileName, buffer: await output.blob.arrayBuffer(), mimeType });
      }
      return { outputs, stats: { pageCount: pdf.numPages, outputCount: outputs.length, format: options.format, quality } };
    }

    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    rendered.forEach((output) => zip.file(output.fileName, output.blob));
    reportProgress(options, { percent: 88, stage: "zipping" });
    const zipBuffer = await zip.generateAsync(
      {
        type: "arraybuffer",
        compression: "DEFLATE",
        compressionOptions: { level: 6 }
      },
      (metadata: { percent: number }) => {
        if (!options.signal?.aborted) reportProgress(options, { percent: 88 + metadata.percent * 0.1, stage: "zipping" });
      }
    );

    assertNotAborted(options.signal);
    return {
      outputs: [
        {
          fileName: `${baseName}-${options.format}-pages.zip`,
          buffer: zipBuffer,
          mimeType: "application/zip"
        }
      ],
      stats: { pageCount: pdf.numPages, outputCount: rendered.length, format: options.format, quality, zipped: true }
    };
  } catch (error) {
    throw toPdfEngineError(error, "PDF pages could not be rendered.");
  } finally {
    options.signal?.removeEventListener("abort", abortLoading);
    if (!destroyedByAbort) {
      await loadingTask.destroy().catch(() => undefined);
    }
  }
}
