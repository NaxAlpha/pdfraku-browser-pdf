export type PdfSourceData = Blob | ArrayBuffer | Uint8Array;
export interface PdfInput {
    name: string;
    data: PdfSourceData;
}
export interface PdfOutput {
    fileName: string;
    buffer: ArrayBuffer;
    mimeType?: string;
    metadata?: Record<string, unknown>;
}
export interface PdfOperationResult {
    outputs: PdfOutput[];
    stats?: Record<string, unknown>;
}
export type ProgressStage = "reading" | "copying" | "splitting" | "rotating" | "deleting" | "cropping" | "numbering" | "compressing" | "protecting" | "unlocking" | "converting" | "rendering" | "extracting" | "zipping" | "saving";
export interface ProgressEvent {
    percent: number;
    stage: ProgressStage;
    fileName?: string;
    pageNumber?: number;
    pageCount?: number;
    outputIndex?: number;
    outputCount?: number;
    message?: string;
}
export interface OperationOptions {
    signal?: AbortSignal;
    onProgress?: (event: ProgressEvent) => void;
}
export interface PageRangeGroup {
    label: string;
    indices: number[];
}
export type SplitMode = "extract" | "single-pages" | "ranges";
export type PageRangeTarget = "all" | "selected";
export type CropMarginMode = "small" | "standard" | "large";
export type PageNumberPosition = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
export type PageNumberStyle = "plain" | "total";
export type CompressLevel = "standard" | "strong" | "quality";
export type ImagePageMode = "auto" | "portrait" | "landscape";
export type ImageMarginMode = "normal" | "narrow" | "none";
export type ImageFitMode = "fit" | "fill";
export type PdfImageFormat = "jpg" | "png";
export type PdfImageQuality = "small" | "standard" | "high";
//# sourceMappingURL=types.d.ts.map