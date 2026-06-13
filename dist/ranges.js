import { PdfEngineError } from "./errors";
export function parsePageRanges(input, pageCount) {
    const normalized = input.replace(/\s+/g, "");
    if (!normalized) {
        throw new PdfEngineError("page-range-required", "Page range is required.", { pageCount });
    }
    return normalized.split(",").map((token) => {
        if (!token) {
            throw new PdfEngineError("invalid-page-range", "Page range contains an empty item.", { input });
        }
        const match = token.match(/^(\d+)(?:-(\d+))?$/);
        if (!match) {
            throw new PdfEngineError("invalid-page-range", "Page range format is invalid.", { token, input });
        }
        const start = Number.parseInt(match[1] ?? "", 10);
        const end = match[2] ? Number.parseInt(match[2], 10) : start;
        if (start < 1 || end < 1 || start > end) {
            throw new PdfEngineError("invalid-page-range", "Page range order is invalid.", { token, start, end });
        }
        if (end > pageCount) {
            throw new PdfEngineError("page-out-of-range", "Page range exceeds PDF page count.", { token, end, pageCount });
        }
        const indices = [];
        for (let pageNumber = start; pageNumber <= end; pageNumber += 1) {
            indices.push(pageNumber - 1);
        }
        return {
            label: start === end ? `${start}` : `${start}-${end}`,
            indices
        };
    });
}
export function parseOptionalPageRanges(input, pageCount) {
    const normalized = input.replace(/\s+/g, "");
    if (!normalized)
        return Array.from({ length: pageCount }, (_, index) => index + 1);
    return uniquePageIndices(parsePageRanges(normalized, pageCount)).map((index) => index + 1);
}
export function uniquePageIndices(groups) {
    const seen = new Set();
    const indices = [];
    groups.forEach((group) => {
        group.indices.forEach((index) => {
            if (seen.has(index))
                return;
            seen.add(index);
            indices.push(index);
        });
    });
    return indices;
}
//# sourceMappingURL=ranges.js.map