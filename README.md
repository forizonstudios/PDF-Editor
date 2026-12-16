# PDF Editor

A **100% private, client-side PDF toolkit** — like iLovePDF, but better: zero server uploads, zero file size limits, zero watermarks, and instant local processing right in your browser.

## Features

- **Merge PDF** — Combine multiple PDFs in any order.
- **Split PDF** — Extract custom page ranges (`1-3, 5, 8-10`) or burst every page into individual PDFs (auto-zipped).
- **Organize Pages** — Visual page thumbnail grid to reorder, rotate, or delete individual pages.
- **Rotate PDF** — Rotate all pages 90°, 180°, or 270°.
- **PDF to Images** — Render PDF pages as high-resolution PNG or JPEG images (individual downloads + ZIP).
- **Images to PDF** — Convert JPG, PNG, and WebP images into a clean PDF with configurable page size & margins.
- **Watermark PDF** — Stamp custom text watermarks with font size, opacity, angle, and color controls.
- **Page Numbers** — Add customizable page numbering (`1, 2, 3` or `Page 1 of N`) in multiple positions.
- **Optimize PDF** — Rebuild document structure with compressed object streams locally.

## Privacy Guarantee

Every operation runs locally in your browser using `pdf-lib`, `pdfjs-dist`, and `jszip`. Your files never leave your device.

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
