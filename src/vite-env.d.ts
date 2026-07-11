/// <reference types="vite/client" />

export interface OpenedPdf {
  path: string;
  name: string;
  data: ArrayBuffer | Uint8Array;
}

export interface PrintResult {
  ok: boolean;
  error?: string | null;
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  description: string;
  isDefault: boolean;
  status: number;
}

export interface ElectronPrintOptions {
  deviceName?: string;
  silent?: boolean;
  printBackground?: boolean;
  landscape?: boolean;
  pageSize?: string;
  margins?: Record<string, unknown>;
  copies?: number;
  pageRanges?: Array<{ from: number; to: number }>;
  scaleFactor?: number;
  color?: boolean;
  collate?: boolean;
  duplexMode?: string;
}

export interface SardiApi {
  openPdf: () => Promise<OpenedPdf | null>;
  printPdf: (
    filePath?: string | null,
    options?: ElectronPrintOptions
  ) => Promise<PrintResult>;
  getPrinters: () => Promise<PrinterInfo[]>;
  setLocale: (locale: "en" | "id") => Promise<"en" | "id">;
  notifyReady: () => void;
  onOpenPath: (callback: (pdf: OpenedPdf) => void) => () => void;
  onMenuOpen: (callback: () => void) => () => void;
  onMenuPrint: (callback: () => void) => () => void;
  onZoomIn: (callback: () => void) => () => void;
  onZoomOut: (callback: () => void) => () => void;
  onZoomReset: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    sardi: SardiApi;
  }
}

export {};
