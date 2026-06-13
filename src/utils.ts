import type { OperationOptions, PdfInput, ProgressEvent } from "./types";

export const a4Portrait = { width: 595.28, height: 841.89 };
export const a4Landscape = { width: 841.89, height: 595.28 };

export function reportProgress(options: OperationOptions | undefined, event: ProgressEvent): void {
  options?.onProgress?.({
    ...event,
    percent: Math.max(0, Math.min(100, Math.round(event.percent)))
  });
}

export async function readBytes(input: PdfInput): Promise<Uint8Array> {
  if (input.data instanceof Uint8Array) return input.data;
  if (input.data instanceof ArrayBuffer) return new Uint8Array(input.data);
  return new Uint8Array(await input.data.arrayBuffer());
}

export function transferableBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function safeBaseName(fileName: string, fallback = "file"): string {
  return (fileName.replace(/\.[a-z0-9]{1,8}$/i, "") || fallback).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 48) || fallback;
}

export function extensionOfName(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

export function renameWithExtension(fileName: string, extension: string): string {
  return `${safeBaseName(fileName)}${extension}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

export function chunkIndices(indices: number[], size: number): number[][] {
  const chunks: number[][] = [];
  for (let index = 0; index < indices.length; index += size) {
    chunks.push(indices.slice(index, index + size));
  }
  return chunks;
}

export function canvasPixelLimit(): number {
  if (typeof window === "undefined") return 16_000_000;
  return window.innerWidth <= 700 ? 6_500_000 : 16_000_000;
}

export function imagePixelLimit(): number {
  if (typeof window === "undefined") return 20_000_000;
  return window.innerWidth <= 700 ? 8_000_000 : 20_000_000;
}

export function scaleToPixelLimit(width: number, height: number, limit: number): number {
  const pixels = Math.max(1, width * height);
  if (pixels <= limit) return 1;
  return Math.sqrt(limit / pixels);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas export failed."));
      },
      type,
      quality
    );
  });
}

export function stringToArrayBuffer(value: string): ArrayBuffer {
  return new TextEncoder().encode(value).buffer;
}

export function uint8ArrayToArrayBuffer(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

export function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
