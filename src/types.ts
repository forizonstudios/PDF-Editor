export type ToolId =
  | 'merge'
  | 'split'
  | 'organize'
  | 'rotate'
  | 'pdf-to-images'
  | 'images-to-pdf'
  | 'watermark'
  | 'page-numbers'
  | 'compress';

export interface ToolMeta {
  id: ToolId;
  name: string;
  shortDesc: string;
  category: 'organize' | 'convert' | 'edit' | 'optimize';
  accept: string;
  multiple: boolean;
  accent: string;
}

export interface UploadedFile {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount?: number;
  previewUrl?: string;
}

export interface PageThumb {
  id: string;
  originalIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  deleted: boolean;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ProcessResult {
  blob: Blob;
  filename: string;
  summary: string;
  originalSize?: number;
  outputSize: number;
  imagePreviews?: { name: string; dataUrl: string; blob: Blob }[];
}
