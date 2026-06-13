import type { OperationOptions, PdfInput, ProgressEvent } from "./types";
export declare const a4Portrait: {
    width: number;
    height: number;
};
export declare const a4Landscape: {
    width: number;
    height: number;
};
export declare function reportProgress(options: OperationOptions | undefined, event: ProgressEvent): void;
export declare function readBytes(input: PdfInput): Promise<Uint8Array>;
export declare function transferableBuffer(bytes: Uint8Array): ArrayBuffer;
export declare function safeBaseName(fileName: string, fallback?: string): string;
export declare function extensionOfName(fileName: string): string;
export declare function renameWithExtension(fileName: string, extension: string): string;
export declare function formatBytes(bytes: number): string;
export declare function chunkIndices(indices: number[], size: number): number[][];
export declare function canvasPixelLimit(): number;
export declare function imagePixelLimit(): number;
export declare function scaleToPixelLimit(width: number, height: number, limit: number): number;
export declare function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob>;
export declare function stringToArrayBuffer(value: string): ArrayBuffer;
export declare function uint8ArrayToArrayBuffer(value: Uint8Array): ArrayBuffer;
export declare function normalizeLineEndings(value: string): string;
//# sourceMappingURL=utils.d.ts.map