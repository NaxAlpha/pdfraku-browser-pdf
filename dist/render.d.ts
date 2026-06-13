import type { OperationOptions, PdfImageFormat, PdfImageQuality, PdfInput, PdfOperationResult } from "./types";
export interface RenderPdfPagesOptions extends OperationOptions {
    format: PdfImageFormat;
    quality?: PdfImageQuality;
    target?: "all" | "selected";
    ranges?: string;
    maxPages?: number;
    zipMultiple?: boolean;
}
export declare function loadPdfJs(): Promise<typeof import("pdfjs-dist")>;
export declare function renderPdfPages(input: PdfInput, options: RenderPdfPagesOptions): Promise<PdfOperationResult>;
//# sourceMappingURL=render.d.ts.map