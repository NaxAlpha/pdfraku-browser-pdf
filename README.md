# @pdfraku/browser-pdf

Browser-native PDF engine extracted from [PDFラク](https://pdfraku.com). It is designed for people building privacy-preserving PDF tools that run inside the user's browser.

The package is not published to npm yet. It is currently used by PDFラク through a local Git checkout while the public API stabilizes.

## Goals

- Run common PDF tasks in the browser without uploading files to a server.
- Provide framework-agnostic TypeScript functions.
- Support progress callbacks, cancellation, batching, and browser memory limits.
- Keep UI, localization, routing, and SEO outside the engine.

## Current Scope

- Merge PDFs.
- Split or extract PDF pages.
- Rotate PDF pages.
- Delete PDF pages.
- Crop visible PDF page bounds.
- Add numeric page numbers.
- Basic structural PDF compression.
- Add or remove password protection when supported by the browser engine and user credentials.
- Convert JPG/PNG images into a PDF.
- Normalize common browser image formats for PDF conversion.
- Render PDF pages to JPG/PNG.
- Extract embedded selectable text from PDFs.

OCR and Office conversion are intentionally not part of the first core API. They need heavier dependencies, model assets, and stricter quality disclaimers, so they should become optional modules later.

## Install From Local Checkout

```json
{
  "dependencies": {
    "@pdfraku/browser-pdf": "file:../pdfraku-browser-pdf"
  }
}
```

## Example

```ts
import { mergePdfs } from "@pdfraku/browser-pdf";

const result = await mergePdfs(files, {
  signal: abortController.signal,
  onProgress(event) {
    console.log(event.percent, event.stage);
  }
});

const merged = result.outputs[0];
```

## Development

```bash
bun install
bun run qa
```

## License

MIT
