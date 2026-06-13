import { assertNotAborted, PdfEngineError } from "./errors";
import { canvasToBlob, extensionOfName, imagePixelLimit, renameWithExtension, reportProgress, scaleToPixelLimit } from "./utils";
export async function blobToImage(blob, signal) {
    assertNotAborted(signal);
    if ("createImageBitmap" in window) {
        try {
            return await createImageBitmap(blob, { imageOrientation: "from-image" });
        }
        catch {
            // Fall back to an HTMLImageElement below.
        }
    }
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new PdfEngineError("unsupported-image", "The browser could not decode this image."));
        };
        image.src = url;
    });
}
async function rasterImageToJpegFile(file, signal) {
    const image = await blobToImage(file, signal);
    const width = "naturalWidth" in image ? image.naturalWidth : image.width;
    const height = "naturalHeight" in image ? image.naturalHeight : image.height;
    if (!width || !height) {
        throw new PdfEngineError("unsupported-image", "Image dimensions could not be read.", { fileName: file.name });
    }
    const scale = scaleToPixelLimit(width, height, imagePixelLimit());
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context)
        throw new PdfEngineError("unsupported-browser", "Canvas is not available in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    if ("close" in image && typeof image.close === "function")
        image.close();
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
    canvas.width = 0;
    canvas.height = 0;
    return new File([blob], renameWithExtension(file.name, ".jpg"), { type: "image/jpeg" });
}
async function heicToJpegFile(file, signal) {
    const { heicTo } = await import("heic-to");
    assertNotAborted(signal);
    const blob = await heicTo({
        blob: file,
        type: "image/jpeg",
        quality: 0.9
    });
    assertNotAborted(signal);
    return new File([blob], renameWithExtension(file.name, ".jpg"), { type: "image/jpeg" });
}
export async function normalizeImageFilesForPdf(files, options = {}) {
    const normalized = [];
    for (let index = 0; index < files.length; index += 1) {
        assertNotAborted(options.signal);
        const file = files[index];
        if (!file)
            continue;
        const extension = extensionOfName(file.name);
        reportProgress(options, { percent: 3 + (index / Math.max(1, files.length)) * 28, stage: "reading", fileName: file.name });
        if (extension === ".jpg" || extension === ".jpeg" || extension === ".png") {
            normalized.push(file);
        }
        else if (extension === ".heic" || extension === ".heif") {
            reportProgress(options, { percent: 5 + (index / Math.max(1, files.length)) * 28, stage: "converting", fileName: file.name });
            normalized.push(await heicToJpegFile(file, options.signal));
        }
        else if ([".webp", ".avif", ".gif", ".bmp"].includes(extension)) {
            reportProgress(options, { percent: 5 + (index / Math.max(1, files.length)) * 28, stage: "converting", fileName: file.name });
            normalized.push(await rasterImageToJpegFile(file, options.signal));
        }
        else {
            throw new PdfEngineError("unsupported-image", "Unsupported image format.", { fileName: file.name, extension });
        }
        await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    return normalized;
}
//# sourceMappingURL=images.js.map