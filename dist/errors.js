export class PdfEngineError extends Error {
    code;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = "PdfEngineError";
        this.code = code;
        this.details = details;
    }
}
export function isAbortError(error) {
    return error instanceof DOMException && error.name === "AbortError";
}
export function assertNotAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException("Operation aborted.", "AbortError");
    }
}
export function toPdfEngineError(error, fallbackMessage = "PDF operation failed.") {
    if (error instanceof PdfEngineError)
        return error;
    if (isAbortError(error))
        return new PdfEngineError("abort", "Operation aborted.");
    if (error instanceof Error)
        return new PdfEngineError("unknown", error.message || fallbackMessage);
    return new PdfEngineError("unknown", fallbackMessage);
}
//# sourceMappingURL=errors.js.map