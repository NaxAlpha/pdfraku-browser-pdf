export type PdfEngineErrorCode = "abort" | "empty-input" | "invalid-page-range" | "page-range-required" | "page-out-of-range" | "encrypted-pdf" | "empty-pdf" | "too-many-outputs" | "unsupported-image" | "unsupported-browser" | "invalid-password" | "permission-denied" | "no-text" | "unknown";
export declare class PdfEngineError extends Error {
    readonly code: PdfEngineErrorCode;
    readonly details: Record<string, unknown> | undefined;
    constructor(code: PdfEngineErrorCode, message: string, details?: Record<string, unknown>);
}
export declare function isAbortError(error: unknown): boolean;
export declare function assertNotAborted(signal?: AbortSignal): void;
export declare function toPdfEngineError(error: unknown, fallbackMessage?: string): PdfEngineError;
//# sourceMappingURL=errors.d.ts.map