import type { OperationOptions, PdfInput, PdfOperationResult } from "./types";
export interface PdfTextLine {
    y: number;
    items: Array<{
        text: string;
        x: number;
        width: number;
    }>;
    text: string;
}
export interface ExtractPdfTextOptions extends OperationOptions {
    ranges?: string;
    maxPages?: number;
    minimumUsefulTextLength?: number;
}
export interface ExtractPdfTextResult extends PdfOperationResult {
    text: string;
    pages: Array<{
        pageNumber: number;
        lines: PdfTextLine[];
    }>;
    previewText: string;
}
export declare function extractPdfTextLines(input: PdfInput, options?: ExtractPdfTextOptions): Promise<Array<{
    pageNumber: number;
    lines: PdfTextLine[];
}>>;
export declare function extractPdfText(input: PdfInput, options?: ExtractPdfTextOptions): Promise<ExtractPdfTextResult>;
//# sourceMappingURL=text.d.ts.map