import { assertNotAborted, PdfEngineError, toPdfEngineError } from "./errors";
import { loadPdfJs } from "./render";
import { parseOptionalPageRanges } from "./ranges";
import { normalizeLineEndings, readBytes, reportProgress, safeBaseName, stringToArrayBuffer } from "./utils";
function isTextItemLike(item) {
    return Boolean(item && typeof item === "object" && "str" in item && "transform" in item);
}
function groupTextItems(items) {
    const textItems = items.filter(isTextItemLike).filter((item) => item.str.trim());
    const lines = [];
    const yTolerance = 4;
    textItems.forEach((item) => {
        const x = item.transform[4] ?? 0;
        const y = item.transform[5] ?? 0;
        const width = item.width ?? Math.max(8, item.str.length * 6);
        let line = lines.find((entry) => Math.abs(entry.y - y) <= yTolerance);
        if (!line) {
            line = { y, items: [], text: "" };
            lines.push(line);
        }
        line.items.push({ text: item.str, x, width });
    });
    return lines
        .sort((a, b) => b.y - a.y)
        .map((line) => {
        const sorted = line.items.sort((a, b) => a.x - b.x);
        return {
            ...line,
            items: sorted,
            text: sorted.map((item) => item.text).join(" ").replace(/\s+/g, " ").trim()
        };
    })
        .filter((line) => line.text);
}
function plainTextFromPages(pages) {
    return normalizeLineEndings(pages
        .map((page) => {
        const body = page.lines.map((line) => line.text).filter(Boolean).join("\n");
        return [`--- Page ${page.pageNumber} ---`, body || "No embedded text was found."].join("\n");
    })
        .join("\n\n"));
}
export async function extractPdfTextLines(input, options = {}) {
    const pdfjs = await loadPdfJs();
    const loadingTask = pdfjs.getDocument({
        data: await readBytes(input),
        useSystemFonts: true
    });
    const abortLoading = () => {
        void loadingTask.destroy();
    };
    options.signal?.addEventListener("abort", abortLoading, { once: true });
    try {
        const pdf = await loadingTask.promise;
        const pageNumbers = parseOptionalPageRanges(options.ranges ?? "", pdf.numPages);
        const maxPages = options.maxPages ?? 150;
        if (pageNumbers.length > maxPages) {
            throw new PdfEngineError("too-many-outputs", "Too many pages requested for text extraction.", {
                pageCount: pageNumbers.length,
                maxPages
            });
        }
        const pages = [];
        for (let index = 0; index < pageNumbers.length; index += 1) {
            assertNotAborted(options.signal);
            const pageNumber = pageNumbers[index];
            if (pageNumber === undefined)
                continue;
            reportProgress(options, {
                percent: 8 + ((index + 1) / pageNumbers.length) * 74,
                stage: "extracting",
                pageNumber,
                pageCount: pdf.numPages
            });
            const page = await pdf.getPage(pageNumber);
            const text = await page.getTextContent();
            pages.push({ pageNumber, lines: groupTextItems(text.items) });
            page.cleanup();
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
        return pages;
    }
    catch (error) {
        throw toPdfEngineError(error, "PDF text could not be extracted.");
    }
    finally {
        options.signal?.removeEventListener("abort", abortLoading);
        await loadingTask.destroy().catch(() => undefined);
    }
}
export async function extractPdfText(input, options = {}) {
    reportProgress(options, { percent: 5, stage: "reading", fileName: input.name });
    const pages = await extractPdfTextLines(input, options);
    const text = plainTextFromPages(pages);
    const minimumUsefulTextLength = options.minimumUsefulTextLength ?? 30;
    const usefulTextLength = text.replace(/--- Page \d+ ---|No embedded text was found\.|\s/g, "").length;
    if (usefulTextLength < minimumUsefulTextLength) {
        throw new PdfEngineError("no-text", "No useful embedded text was found. Scanned PDFs need OCR.", { usefulTextLength });
    }
    reportProgress(options, { percent: 92, stage: "saving" });
    const outputs = [
        {
            fileName: `${safeBaseName(input.name)}-text.txt`,
            buffer: stringToArrayBuffer(`${text}\n`),
            mimeType: "text/plain;charset=utf-8"
        }
    ];
    return {
        text,
        pages,
        previewText: text.slice(0, 6000),
        outputs,
        stats: {
            pageCount: pages.length,
            lineCount: pages.reduce((sum, page) => sum + page.lines.length, 0),
            usefulTextLength
        }
    };
}
//# sourceMappingURL=text.js.map