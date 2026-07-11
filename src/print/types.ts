export type MarginPreset = "default" | "none" | "minimum" | "custom";
export type PageMode = "all" | "current" | "range";
export type ScaleMode = "fit" | "actual" | "custom";
export type ColorMode = "color" | "grayscale";
export type DuplexMode = "simplex" | "longEdge" | "shortEdge";
export type PaperSize = "A4" | "Letter" | "Legal";

export interface PrintSettings {
  deviceName: string;
  copies: number;
  landscape: boolean;
  pageSize: PaperSize;
  marginPreset: MarginPreset;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  pageMode: PageMode;
  rangeFrom: number;
  rangeTo: number;
  scaleMode: ScaleMode;
  scalePercent: number;
  color: boolean;
  duplexMode: DuplexMode;
  collate: boolean;
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  description: string;
  isDefault: boolean;
  status: number;
}

/** Paper size in millimeters */
export const PAPER_MM: Record<PaperSize, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  Letter: { w: 216, h: 279 },
  Legal: { w: 216, h: 356 },
};

export function defaultPrintSettings(pageCount: number, _currentPage: number): PrintSettings {
  return {
    deviceName: "",
    copies: 1,
    landscape: false,
    pageSize: "A4",
    marginPreset: "default",
    marginTop: 10,
    marginBottom: 10,
    marginLeft: 10,
    marginRight: 10,
    pageMode: "all",
    rangeFrom: 1,
    rangeTo: Math.max(1, pageCount),
    scaleMode: "fit",
    scalePercent: 100,
    color: true,
    duplexMode: "simplex",
    collate: true,
  };
}

export function resolveMargins(settings: PrintSettings) {
  switch (settings.marginPreset) {
    case "none":
      return { marginType: "none" as const };
    case "minimum":
      return { marginType: "printableArea" as const };
    case "custom":
      return {
        marginType: "custom" as const,
        top: settings.marginTop,
        bottom: settings.marginBottom,
        left: settings.marginLeft,
        right: settings.marginRight,
      };
    default:
      return { marginType: "default" as const };
  }
}

export function resolvePageRanges(
  settings: PrintSettings,
  currentPage: number,
  pageCount: number
): Array<{ from: number; to: number }> | undefined {
  if (settings.pageMode === "all") return undefined;
  if (settings.pageMode === "current") {
    return [{ from: currentPage, to: currentPage }];
  }
  const from = Math.min(Math.max(1, settings.rangeFrom), pageCount);
  const to = Math.min(Math.max(from, settings.rangeTo), pageCount);
  return [{ from, to }];
}

export function resolveScaleFactor(settings: PrintSettings): number {
  if (settings.scaleMode === "actual") return 100;
  if (settings.scaleMode === "custom") {
    return Math.min(200, Math.max(10, settings.scalePercent));
  }
  return 100; // fit handled visually; Electron uses scaleFactor
}

export function previewPages(
  settings: PrintSettings,
  currentPage: number,
  pageCount: number
): number[] {
  if (settings.pageMode === "current") return [currentPage];
  if (settings.pageMode === "range") {
    const from = Math.min(Math.max(1, settings.rangeFrom), pageCount);
    const to = Math.min(Math.max(from, settings.rangeTo), pageCount);
    const pages: number[] = [];
    for (let i = from; i <= to; i++) pages.push(i);
    return pages;
  }
  return Array.from({ length: pageCount }, (_, i) => i + 1);
}
