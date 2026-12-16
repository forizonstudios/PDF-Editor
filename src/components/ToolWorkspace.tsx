import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Trash2,
  Undo2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { PageThumb, ProcessResult, ToolMeta, UploadedFile } from '../types';
import { DropZone } from './DropZone';
import {
  addPageNumbers,
  compressPdf,
  downloadBlob,
  formatBytes,
  getPdfPageCount,
  imagesToPdf,
  mergePdfs,
  organizePdf,
  pdfToImages,
  renderPdfThumbnails,
  rotatePdf,
  splitPdf,
  watermarkPdf,
} from '../lib/pdfEngine';

interface ToolWorkspaceProps {
  tool: ToolMeta;
  onBack: () => void;
  onProcessed: (count: number) => void;
}

export function ToolWorkspace({ tool, onBack, onProcessed }: ToolWorkspaceProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  // Tool-specific options
  const [splitMode, setSplitMode] = useState<'range' | 'all'>('range');
  const [splitRange, setSplitRange] = useState('1-2');
  const [rotateAngle, setRotateAngle] = useState(90);
  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('png');
  const [imgScale, setImgScale] = useState(2);
  const [pdfPageSize, setPdfPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [pdfMargin, setPdfMargin] = useState(24);
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmSize, setWmSize] = useState(48);
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmColor, setWmColor] = useState('#e11d48');
  const [wmRotation, setWmRotation] = useState(45);
  const [numPos, setNumPos] = useState<'bottom-center' | 'bottom-right' | 'top-right'>(
    'bottom-center'
  );
  const [numFormat, setNumFormat] = useState<'n' | 'n-of-total'>('n-of-total');
  const [numStart, setNumStart] = useState(1);
  const [numSize, setNumSize] = useState(11);

  // Reset when switching tools
  useEffect(() => {
    setFiles([]);
    setThumbs([]);
    setResult(null);
    setError(null);
  }, [tool.id]);

  const handleAddFiles = async (incoming: File[]) => {
    setError(null);
    setResult(null);

    const mapped: UploadedFile[] = await Promise.all(
      incoming.map(async (file) => {
        let pageCount: number | undefined;
        let previewUrl: string | undefined;
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          try {
            pageCount = await getPdfPageCount(file);
          } catch {
            pageCount = undefined;
          }
        } else if (file.type.startsWith('image/')) {
          previewUrl = URL.createObjectURL(file);
        }
        return {
          id: crypto.randomUUID(),
          file,
          name: file.name,
          size: file.size,
          pageCount,
          previewUrl,
        };
      })
    );

    const nextFiles = tool.multiple ? [...files, ...mapped] : [mapped[0]];
    setFiles(nextFiles);

    if (tool.id === 'split' && nextFiles[0]?.pageCount) {
      setSplitRange(`1-${Math.min(2, nextFiles[0].pageCount)}`);
    }

    if (tool.id === 'organize' && nextFiles[0]) {
      setLoadingThumbs(true);
      try {
        const rendered = await renderPdfThumbnails(nextFiles[0].file, 0.45);
        setThumbs(rendered);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to render PDF pages.');
      } finally {
        setLoadingThumbs(false);
      }
    }
  };

  const moveFile = (index: number, delta: -1 | 1) => {
    const next = [...files];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setFiles(next);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setResult(null);
  };

  const moveThumb = (index: number, delta: -1 | 1) => {
    const next = [...thumbs];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setThumbs(next);
  };

  const rotateThumb = (id: string) => {
    setThumbs((prev) =>
      prev.map((t) => (t.id === id ? { ...t, rotation: (t.rotation + 90) % 360 } : t))
    );
  };

  const toggleDeleteThumb = (id: string) => {
    setThumbs((prev) => prev.map((t) => (t.id === id ? { ...t, deleted: !t.deleted } : t)));
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    setResult(null);

    try {
      let res: ProcessResult;
      const rawFiles = files.map((f) => f.file);

      switch (tool.id) {
        case 'merge':
          if (rawFiles.length < 2) throw new Error('Add at least 2 PDF files to merge.');
          res = await mergePdfs(rawFiles);
          break;
        case 'split':
          res = await splitPdf(rawFiles[0], splitMode, splitRange);
          break;
        case 'organize':
          res = await organizePdf(rawFiles[0], thumbs);
          break;
        case 'rotate':
          res = await rotatePdf(rawFiles[0], rotateAngle);
          break;
        case 'pdf-to-images':
          res = await pdfToImages(rawFiles[0], imgFormat, imgScale, 0.92);
          break;
        case 'images-to-pdf':
          res = await imagesToPdf(rawFiles, pdfPageSize, pdfMargin);
          break;
        case 'watermark':
          res = await watermarkPdf(rawFiles[0], {
            text: wmText,
            fontSize: wmSize,
            opacity: wmOpacity,
            color: wmColor,
            rotation: wmRotation,
          });
          break;
        case 'page-numbers':
          res = await addPageNumbers(rawFiles[0], {
            position: numPos,
            format: numFormat,
            startAt: numStart,
            fontSize: numSize,
          });
          break;
        case 'compress':
          res = await compressPdf(rawFiles[0]);
          break;
      }

      setResult(res);
      onProcessed(rawFiles.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong while processing.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <section className="workspace">
      <div className="workspace-topbar">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} />
          All Tools
        </button>
        <div className="workspace-title">
          <span className="accent-dot" style={{ background: tool.accent }} />
          <div>
            <h2>{tool.name}</h2>
            <p>{tool.shortDesc}</p>
          </div>
        </div>
      </div>

      {files.length === 0 ? (
        <DropZone
          accept={tool.accept}
          multiple={tool.multiple}
          label={
            tool.id === 'images-to-pdf'
              ? 'Drop images here or click to browse'
              : tool.multiple
                ? 'Drop PDF files here or click to browse'
                : 'Drop a PDF file here or click to browse'
          }
          sublabel="Processed 100% locally in your browser • No file size limits"
          onFiles={handleAddFiles}
        />
      ) : (
        <div className="workspace-grid">
          <div className="workspace-main">
            {/* File List */}
            <div className="panel">
              <div className="panel-header">
                <h3>
                  Selected {files.length === 1 ? 'File' : `Files (${files.length})`}
                </h3>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setFiles([]);
                    setThumbs([]);
                    setResult(null);
                    setError(null);
                  }}
                >
                  Clear
                </button>
              </div>

              <ul className="file-list">
                {files.map((item, idx) => (
                  <li key={item.id} className="file-row">
                    <div className="file-info">
                      {item.previewUrl ? (
                        <img src={item.previewUrl} alt="" className="file-thumb-mini" />
                      ) : (
                        <span className="file-icon">
                          {tool.id === 'images-to-pdf' ? (
                            <ImageIcon size={18} />
                          ) : (
                            <FileText size={18} />
                          )}
                        </span>
                      )}
                      <div className="file-meta">
                        <span className="file-name">{item.name}</span>
                        <span className="file-sub">
                          {formatBytes(item.size)}
                          {item.pageCount !== undefined &&
                            ` • ${item.pageCount} page${item.pageCount === 1 ? '' : 's'}`}
                        </span>
                      </div>
                    </div>

                    <div className="file-actions">
                      {tool.multiple && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Move up"
                            disabled={idx === 0}
                            onClick={() => moveFile(idx, -1)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Move down"
                            disabled={idx === files.length - 1}
                            onClick={() => moveFile(idx, 1)}
                          >
                            <ArrowDown size={15} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label="Remove file"
                        onClick={() => removeFile(item.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {tool.multiple && (
                <div className="add-more-wrap">
                  <DropZone
                    accept={tool.accept}
                    multiple
                    compact
                    label="Add more files"
                    sublabel="Drop or click to append"
                    onFiles={handleAddFiles}
                  />
                </div>
              )}
            </div>

            {/* Visual Page Organizer Grid */}
            {tool.id === 'organize' && (
              <div className="panel">
                <div className="panel-header">
                  <h3>Pages ({thumbs.filter((t) => !t.deleted).length} kept)</h3>
                  <span className="muted-sm">Reorder, rotate, or remove individual pages</span>
                </div>

                {loadingThumbs ? (
                  <div className="loading-box">
                    <Loader2 size={24} className="spin" />
                    <span>Rendering page previews locally…</span>
                  </div>
                ) : (
                  <div className="thumb-grid">
                    {thumbs.map((thumb, idx) => (
                      <div
                        key={thumb.id}
                        className={`thumb-card ${thumb.deleted ? 'thumb-deleted' : ''}`}
                      >
                        <div className="thumb-img-wrap">
                          <img
                            src={thumb.dataUrl}
                            alt={`Page ${thumb.originalIndex + 1}`}
                            style={{ transform: `rotate(${thumb.rotation}deg)` }}
                          />
                          <span className="thumb-badge">#{thumb.originalIndex + 1}</span>
                        </div>
                        <div className="thumb-controls">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Move page left"
                            disabled={idx === 0}
                            onClick={() => moveThumb(idx, -1)}
                          >
                            <ArrowLeft size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Rotate page 90 degrees"
                            onClick={() => rotateThumb(thumb.id)}
                          >
                            <RotateCw size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Move page right"
                            disabled={idx === thumbs.length - 1}
                            onClick={() => moveThumb(idx, 1)}
                          >
                            <ArrowRight size={14} />
                          </button>
                          <button
                            type="button"
                            className={`icon-btn ${thumb.deleted ? '' : 'icon-btn-danger'}`}
                            aria-label={thumb.deleted ? 'Restore page' : 'Delete page'}
                            onClick={() => toggleDeleteThumb(thumb.id)}
                          >
                            {thumb.deleted ? <Undo2 size={14} /> : <Trash2 size={14} />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Result Card */}
            {error && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="result-card">
                <div className="result-header">
                  <div className="result-title">
                    <CheckCircle2 size={22} className="success-icon" />
                    <div>
                      <h3>Ready to Download</h3>
                      <p>{result.summary}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => downloadBlob(result.blob, result.filename)}
                  >
                    <Download size={16} />
                    Download {result.filename}
                  </button>
                </div>

                {result.imagePreviews && result.imagePreviews.length > 0 && (
                  <div className="image-preview-grid">
                    {result.imagePreviews.map((img) => (
                      <div key={img.name} className="image-preview-card">
                        <img src={img.dataUrl} alt={img.name} />
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => downloadBlob(img.blob, img.name)}
                        >
                          <Download size={13} />
                          {img.name}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Options Sidebar */}
          <aside className="workspace-sidebar">
            <div className="panel sticky-panel">
              <h3>Options</h3>

              {tool.id === 'merge' && (
                <p className="muted-sm">
                  Use the arrows on each file to set the merge order. All pages from each PDF will
                  be combined into one document.
                </p>
              )}

              {tool.id === 'split' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Split Mode</span>
                    <select
                      value={splitMode}
                      onChange={(e) => setSplitMode(e.target.value as 'range' | 'all')}
                    >
                      <option value="range">Extract page range</option>
                      <option value="all">Split every page (ZIP)</option>
                    </select>
                  </label>
                  {splitMode === 'range' && (
                    <label className="field">
                      <span>Pages (e.g. 1-3, 5, 8-10)</span>
                      <input
                        type="text"
                        value={splitRange}
                        onChange={(e) => setSplitRange(e.target.value)}
                        placeholder="1-3, 5"
                      />
                    </label>
                  )}
                </div>
              )}

              {tool.id === 'organize' && (
                <p className="muted-sm">
                  Reorder, rotate, or delete pages in the preview grid, then export your updated
                  PDF.
                </p>
              )}

              {tool.id === 'rotate' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Rotation Angle</span>
                    <select
                      value={rotateAngle}
                      onChange={(e) => setRotateAngle(Number(e.target.value))}
                    >
                      <option value={90}>90° Clockwise</option>
                      <option value={180}>180° Upside Down</option>
                      <option value={270}>270° (90° Counter-clockwise)</option>
                    </select>
                  </label>
                </div>
              )}

              {tool.id === 'pdf-to-images' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Image Format</span>
                    <select
                      value={imgFormat}
                      onChange={(e) => setImgFormat(e.target.value as 'png' | 'jpeg')}
                    >
                      <option value="png">PNG (Lossless)</option>
                      <option value="jpeg">JPEG (Smaller)</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Resolution Scale ({imgScale}x)</span>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.5}
                      value={imgScale}
                      onChange={(e) => setImgScale(Number(e.target.value))}
                    />
                  </label>
                </div>
              )}

              {tool.id === 'images-to-pdf' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Page Size</span>
                    <select
                      value={pdfPageSize}
                      onChange={(e) => setPdfPageSize(e.target.value as 'fit' | 'a4' | 'letter')}
                    >
                      <option value="a4">A4</option>
                      <option value="letter">US Letter</option>
                      <option value="fit">Fit to Image</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Margin ({pdfMargin} pt)</span>
                    <input
                      type="range"
                      min={0}
                      max={72}
                      step={6}
                      value={pdfMargin}
                      onChange={(e) => setPdfMargin(Number(e.target.value))}
                    />
                  </label>
                </div>
              )}

              {tool.id === 'watermark' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Watermark Text</span>
                    <input
                      type="text"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Font Size ({wmSize}px)</span>
                    <input
                      type="range"
                      min={16}
                      max={96}
                      value={wmSize}
                      onChange={(e) => setWmSize(Number(e.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Opacity ({Math.round(wmOpacity * 100)}%)</span>
                    <input
                      type="range"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={wmOpacity}
                      onChange={(e) => setWmOpacity(Number(e.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Angle ({wmRotation}°)</span>
                    <input
                      type="range"
                      min={-90}
                      max={90}
                      step={5}
                      value={wmRotation}
                      onChange={(e) => setWmRotation(Number(e.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Color</span>
                    <input
                      type="color"
                      value={wmColor}
                      onChange={(e) => setWmColor(e.target.value)}
                    />
                  </label>
                </div>
              )}

              {tool.id === 'page-numbers' && (
                <div className="form-stack">
                  <label className="field">
                    <span>Position</span>
                    <select
                      value={numPos}
                      onChange={(e) =>
                        setNumPos(
                          e.target.value as 'bottom-center' | 'bottom-right' | 'top-right'
                        )
                      }
                    >
                      <option value="bottom-center">Bottom Center</option>
                      <option value="bottom-right">Bottom Right</option>
                      <option value="top-right">Top Right</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Format</span>
                    <select
                      value={numFormat}
                      onChange={(e) => setNumFormat(e.target.value as 'n' | 'n-of-total')}
                    >
                      <option value="n-of-total">Page 1 of N</option>
                      <option value="n">1, 2, 3…</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Start Number</span>
                    <input
                      type="number"
                      min={1}
                      value={numStart}
                      onChange={(e) => setNumStart(Math.max(1, Number(e.target.value)))}
                    />
                  </label>
                  <label className="field">
                    <span>Font Size ({numSize}pt)</span>
                    <input
                      type="range"
                      min={8}
                      max={20}
                      value={numSize}
                      onChange={(e) => setNumSize(Number(e.target.value))}
                    />
                  </label>
                </div>
              )}

              {tool.id === 'compress' && (
                <p className="muted-sm">
                  Rebuilds the PDF with compressed object streams and strips orphaned data
                  completely offline.
                </p>
              )}

              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={processing || loadingThumbs}
                onClick={handleProcess}
              >
                {processing ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Processing locally…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    Run {tool.name}
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
