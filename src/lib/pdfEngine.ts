import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import type { PageThumb, ProcessResult } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function getPdfPageCount(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

export async function renderPdfThumbnails(
  file: File,
  scale = 0.45,
  onProgress?: (current: number, total: number) => void
): Promise<PageThumb[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const thumbs: PageThumb[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    }
    thumbs.push({
      id: `page-${i}-${crypto.randomUUID().slice(0, 6)}`,
      originalIndex: i - 1,
      rotation: 0,
      deleted: false,
      dataUrl: canvas.toDataURL('image/jpeg', 0.8),
      width: viewport.width,
      height: viewport.height,
    });
    onProgress?.(i, pdf.numPages);
  }

  await loadingTask.destroy();
  return thumbs;
}

export async function mergePdfs(files: File[]): Promise<ProcessResult> {
  const merged = await PDFDocument.create();
  let totalOriginal = 0;

  for (const file of files) {
    totalOriginal += file.size;
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copiedPages = await merged.copyPages(src, src.getPageIndices());
    copiedPages.forEach((p) => merged.addPage(p));
  }

  const outBytes = await merged.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  return {
    blob,
    filename: 'merged.pdf',
    summary: `Merged ${files.length} files into ${merged.getPageCount()} pages.`,
    originalSize: totalOriginal,
    outputSize: blob.size,
  };
}

export function parsePageRanges(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(startStr, 10));
      const end = Math.min(maxPages, parseInt(endStr, 10));
      if (!isNaN(start) && !isNaN(end) && start <= end) {
        for (let i = start; i <= end; i++) result.add(i - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (!isNaN(n) && n >= 1 && n <= maxPages) {
        result.add(n - 1);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

export async function splitPdf(
  file: File,
  mode: 'range' | 'all',
  rangeText: string
): Promise<ProcessResult> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const baseName = file.name.replace(/\.pdf$/i, '');

  if (mode === 'range') {
    const indices = parsePageRanges(rangeText, totalPages);
    if (indices.length === 0) {
      throw new Error(`No valid pages found in "${rangeText}". Document has ${totalPages} pages.`);
    }
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    const outBytes = await out.save({ useObjectStreams: true });
    const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${baseName}-extracted.pdf`,
      summary: `Extracted ${indices.length} of ${totalPages} pages.`,
      originalSize: file.size,
      outputSize: blob.size,
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < totalPages; i++) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(src, [i]);
    single.addPage(page);
    const outBytes = await single.save({ useObjectStreams: true });
    zip.file(`${baseName}-page-${String(i + 1).padStart(3, '0')}.pdf`, outBytes);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: `${baseName}-split-pages.zip`,
    summary: `Split into ${totalPages} individual PDFs inside a ZIP archive.`,
    originalSize: file.size,
    outputSize: zipBlob.size,
  };
}

export async function organizePdf(file: File, pages: PageThumb[]): Promise<ProcessResult> {
  const active = pages.filter((p) => !p.deleted);
  if (active.length === 0) {
    throw new Error('You cannot export an empty PDF. Keep at least one page.');
  }

  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();

  for (const item of active) {
    const [copied] = await out.copyPages(src, [item.originalIndex]);
    if (item.rotation !== 0) {
      const current = copied.getRotation().angle;
      copied.setRotation(degrees((current + item.rotation) % 360));
    }
    out.addPage(copied);
  }

  const outBytes = await out.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');
  return {
    blob,
    filename: `${baseName}-organized.pdf`,
    summary: `Saved ${active.length} organized page${active.length === 1 ? '' : 's'}.`,
    originalSize: file.size,
    outputSize: blob.size,
  };
}

export async function rotatePdf(file: File, angle: number): Promise<ProcessResult> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  for (const page of pages) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + angle) % 360));
  }
  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');
  return {
    blob,
    filename: `${baseName}-rotated.pdf`,
    summary: `Rotated all ${pages.length} pages by ${angle}°.`,
    originalSize: file.size,
    outputSize: blob.size,
  };
}

export async function pdfToImages(
  file: File,
  format: 'png' | 'jpeg',
  scale: number,
  quality: number
): Promise<ProcessResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const baseName = file.name.replace(/\.pdf$/i, '');
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const zip = new JSZip();
  const previews: { name: string; dataUrl: string; blob: Blob }[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    }

    const dataUrl = canvas.toDataURL(mime, quality);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? new Blob()), mime, quality)
    );
    const imgName = `${baseName}-page-${String(i).padStart(3, '0')}.${ext}`;
    zip.file(imgName, blob);
    previews.push({ name: imgName, dataUrl, blob });
  }

  await loadingTask.destroy();

  if (previews.length === 1) {
    return {
      blob: previews[0].blob,
      filename: previews[0].name,
      summary: `Rendered 1 page as ${format.toUpperCase()} (${scale}x scale).`,
      originalSize: file.size,
      outputSize: previews[0].blob.size,
      imagePreviews: previews,
    };
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: `${baseName}-images.zip`,
    summary: `Rendered ${previews.length} pages as ${format.toUpperCase()} (${scale}x scale).`,
    originalSize: file.size,
    outputSize: zipBlob.size,
    imagePreviews: previews,
  };
}

async function fileToPngBytes(file: File): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png')
  );
  return blob.arrayBuffer();
}

export async function imagesToPdf(
  files: File[],
  pageSize: 'fit' | 'a4' | 'letter',
  margin: number
): Promise<ProcessResult> {
  const doc = await PDFDocument.create();
  let totalOriginal = 0;

  for (const file of files) {
    totalOriginal += file.size;
    let img;
    if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
      img = await doc.embedJpg(await file.arrayBuffer());
    } else if (file.type === 'image/png') {
      img = await doc.embedPng(await file.arrayBuffer());
    } else {
      img = await doc.embedPng(await fileToPngBytes(file));
    }

    const { width: iw, height: ih } = img.scale(1);
    let pw = iw + margin * 2;
    let ph = ih + margin * 2;

    if (pageSize === 'a4') {
      pw = 595.28;
      ph = 841.89;
    } else if (pageSize === 'letter') {
      pw = 612;
      ph = 792;
    }

    const page = doc.addPage([pw, ph]);
    const availW = Math.max(10, pw - margin * 2);
    const availH = Math.max(10, ph - margin * 2);
    const ratio = Math.min(availW / iw, availH / ih, pageSize === 'fit' ? 1 : Infinity);
    const drawW = iw * ratio;
    const drawH = ih * ratio;
    const x = (pw - drawW) / 2;
    const y = (ph - drawH) / 2;

    page.drawImage(img, { x, y, width: drawW, height: drawH });
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  return {
    blob,
    filename: 'images.pdf',
    summary: `Converted ${files.length} image${files.length === 1 ? '' : 's'} into a PDF.`,
    originalSize: totalOriginal,
    outputSize: blob.size,
  };
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(isNaN(r) ? 0.5 : r, isNaN(g) ? 0.5 : g, isNaN(b) ? 0.5 : b);
}

export async function watermarkPdf(
  file: File,
  options: {
    text: string;
    fontSize: number;
    opacity: number;
    color: string;
    rotation: number;
  }
): Promise<ProcessResult> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = hexToRgb(options.color);
  const text = options.text.trim() || 'CONFIDENTIAL';

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, options.fontSize);
    page.drawText(text, {
      x: width / 2 - textWidth / 2,
      y: height / 2,
      size: options.fontSize,
      font,
      color,
      opacity: options.opacity,
      rotate: degrees(options.rotation),
    });
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');
  return {
    blob,
    filename: `${baseName}-watermarked.pdf`,
    summary: `Applied "${text}" watermark to ${doc.getPageCount()} pages.`,
    originalSize: file.size,
    outputSize: blob.size,
  };
}

export async function addPageNumbers(
  file: File,
  options: {
    position: 'bottom-center' | 'bottom-right' | 'top-right';
    format: 'n' | 'n-of-total';
    startAt: number;
    fontSize: number;
  }
): Promise<ProcessResult> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = idx + options.startAt;
    const label =
      options.format === 'n-of-total'
        ? `Page ${num} of ${total + options.startAt - 1}`
        : `${num}`;
    const textWidth = font.widthOfTextAtSize(label, options.fontSize);
    const margin = 28;

    let x = width / 2 - textWidth / 2;
    let y = margin;

    if (options.position === 'bottom-right') {
      x = width - textWidth - margin;
      y = margin;
    } else if (options.position === 'top-right') {
      x = width - textWidth - margin;
      y = height - margin - options.fontSize;
    }

    page.drawText(label, {
      x,
      y,
      size: options.fontSize,
      font,
      color: rgb(0.25, 0.25, 0.3),
    });
  });

  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');
  return {
    blob,
    filename: `${baseName}-numbered.pdf`,
    summary: `Stamped page numbers on ${total} pages.`,
    originalSize: file.size,
    outputSize: blob.size,
  };
}

export async function compressPdf(file: File): Promise<ProcessResult> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });

  // Rebuild clean document to drop orphaned objects & metadata bloat
  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(src, src.getPageIndices());
  copied.forEach((p) => clean.addPage(p));

  const outBytes = await clean.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 50,
  });

  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const savedPct =
    file.size > 0 ? Math.max(0, Math.round(((file.size - blob.size) / file.size) * 100)) : 0;
  const baseName = file.name.replace(/\.pdf$/i, '');

  return {
    blob,
    filename: `${baseName}-optimized.pdf`,
    summary:
      savedPct > 0
        ? `Reduced file size by ${savedPct}% (${formatBytes(file.size)} → ${formatBytes(blob.size)}).`
        : `Rebuilt & optimized PDF structure (${formatBytes(blob.size)}).`,
    originalSize: file.size,
    outputSize: blob.size,
  };
}
