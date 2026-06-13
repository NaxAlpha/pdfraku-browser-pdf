export type PdfEngineErrorCode =
  | "abort"
  | "empty-input"
  | "invalid-page-range"
  | "page-range-required"
  | "page-out-of-range"
  | "encrypted-pdf"
  | "empty-pdf"
  | "too-many-outputs"
  | "unsupported-image"
  | "unsupported-browser"
  | "invalid-password"
  | "permission-denied"
  | "no-text"
  | "unknown";

export class PdfEngineError extends Error {
  readonly code: PdfEngineErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: PdfEngineErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "PdfEngineError";
    this.code = code;
    this.details = details;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Operation aborted.", "AbortError");
  }
}

export function toPdfEngineError(error: unknown, fallbackMessage = "PDF operation failed."): PdfEngineError {
  if (error instanceof PdfEngineError) return error;
  if (isAbortError(error)) return new PdfEngineError("abort", "Operation aborted.");
  if (error instanceof Error) return new PdfEngineError("unknown", error.message || fallbackMessage);
  return new PdfEngineError("unknown", fallbackMessage);
}
