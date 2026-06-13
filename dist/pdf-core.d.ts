import type { CompressLevel, CropMarginMode, ImageFitMode, ImageMarginMode, ImagePageMode, OperationOptions, PageNumberPosition, PageNumberStyle, PageRangeTarget, PdfInput, PdfOperationResult, SplitMode } from "./types";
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
export declare function mergePdfs(files: PdfInput[], options?: MergePdfsOptions): Promise<PdfOperationResult>;
export declare function splitPdf(input: PdfInput, options: SplitPdfOptions): Promise<PdfOperationResult>;
export declare function rotatePdf(input: PdfInput, options: RotatePdfOptions): Promise<PdfOperationResult>;
export declare function deletePdfPages(input: PdfInput, options: DeletePdfPagesOptions): Promise<PdfOperationResult>;
export declare function cropPdf(input: PdfInput, options?: CropPdfOptions): Promise<PdfOperationResult>;
export declare function addPageNumbers(input: PdfInput, options?: AddPageNumbersOptions): Promise<PdfOperationResult>;
export declare function compressPdf(input: PdfInput, options?: CompressPdfOptions): Promise<PdfOperationResult>;
export declare function passwordProtectPdf(input: PdfInput, options: PasswordProtectPdfOptions): Promise<PdfOperationResult>;
export declare function unlockPdf(input: PdfInput, options: UnlockPdfOptions): Promise<PdfOperationResult>;
export declare function imagesToPdf(files: PdfInput[], options?: ImagesToPdfOptions): Promise<PdfOperationResult>;
//# sourceMappingURL=pdf-core.d.ts.map