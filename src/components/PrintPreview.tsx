import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useI18n } from "../i18n/I18nProvider";
import {
  PAPER_MM,
  defaultPrintSettings,
  previewPages,
  resolveMargins,
  resolvePageRanges,
  resolveScaleFactor,
  type PrintSettings,
  type PrinterInfo,
} from "../print/types";

interface PrintPreviewProps {
  open: boolean;
  doc: PDFDocumentProxy;
  filePath: string;
  currentPage: number;
  pageCount: number;
  onClose: () => void;
  onError: (message: string) => void;
}

export default function PrintPreview({
  open,
  doc,
  filePath,
  currentPage,
  pageCount,
  onClose,
  onError,
}: PrintPreviewProps) {
  const { t } = useI18n();
  const [settings, setSettings] = useState(() =>
    defaultPrintSettings(pageCount, currentPage)
  );
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [printing, setPrinting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pages = useMemo(
    () => previewPages(settings, currentPage, pageCount),
    [settings, currentPage, pageCount]
  );

  useEffect(() => {
    if (!open) return;
    setSettings(defaultPrintSettings(pageCount, currentPage));
    setPreviewIndex(0);
    void window.sardi.getPrinters().then((list) => {
      setPrinters(list);
      const def = list.find((p) => p.isDefault);
      if (def) {
        setSettings((s) => ({ ...s, deviceName: def.name }));
      }
    });
  }, [open, pageCount, currentPage]);

  useEffect(() => {
    if (previewIndex >= pages.length) {
      setPreviewIndex(Math.max(0, pages.length - 1));
    }
  }, [pages, previewIndex]);

  useEffect(() => {
    if (!open || !canvasRef.current || pages.length === 0) return;
    let cancelled = false;

    const render = async () => {
      const pageNum = pages[previewIndex] ?? pages[0];
      const pdfPage = await doc.getPage(pageNum);
      if (cancelled) return;

      const paper = PAPER_MM[settings.pageSize];
      const paperW = settings.landscape ? paper.h : paper.w;
      const paperH = settings.landscape ? paper.w : paper.h;

      let marginL = 10;
      let marginR = 10;
      let marginT = 10;
      let marginB = 10;
      if (settings.marginPreset === "none") {
        marginL = marginR = marginT = marginB = 0;
      } else if (settings.marginPreset === "minimum") {
        marginL = marginR = marginT = marginB = 5;
      } else if (settings.marginPreset === "custom") {
        marginL = settings.marginLeft;
        marginR = settings.marginRight;
        marginT = settings.marginTop;
        marginB = settings.marginBottom;
      }

      const contentWmm = Math.max(10, paperW - marginL - marginR);
      const contentHmm = Math.max(10, paperH - marginT - marginB);

      const base = pdfPage.getViewport({ scale: 1 });
      const pxPerMm = 2.2;
      const targetW = contentWmm * pxPerMm;
      const targetH = contentHmm * pxPerMm;
      let scale = Math.min(targetW / base.width, targetH / base.height);
      if (settings.scaleMode === "custom") {
        scale *= settings.scalePercent / 100;
      } else if (settings.scaleMode === "actual") {
        const fitScale = Math.min(targetW / base.width, targetH / base.height);
        // ~96 DPI screen mapping from PDF points into preview paper pixels
        const actualScale = (96 / 72) * (pxPerMm / (96 / 25.4));
        scale = Math.min(actualScale, fitScale);
      }

      const viewport = pdfPage.getViewport({ scale });
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const paperPxW = paperW * pxPerMm;
      const paperPxH = paperH * pxPerMm;
      const dpr = window.devicePixelRatio || 1;

      canvas.width = Math.floor(paperPxW * dpr);
      canvas.height = Math.floor(paperPxH * dpr);
      canvas.style.width = `${Math.floor(paperPxW)}px`;
      canvas.style.height = `${Math.floor(paperPxH)}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, paperPxW, paperPxH);

      ctx.strokeStyle = "rgba(196, 59, 78, 0.35)";
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(
        marginL * pxPerMm,
        marginT * pxPerMm,
        contentWmm * pxPerMm,
        contentHmm * pxPerMm
      );
      ctx.setLineDash([]);

      const offsetX =
        marginL * pxPerMm + (contentWmm * pxPerMm - viewport.width) / 2;
      const offsetY =
        marginT * pxPerMm + (contentHmm * pxPerMm - viewport.height) / 2;

      ctx.save();
      ctx.translate(Math.max(0, offsetX), Math.max(0, offsetY));
      if (!settings.color) {
        ctx.filter = "grayscale(1)";
      }
      await pdfPage.render({
        canvasContext: ctx,
        viewport,
      }).promise;
      ctx.restore();
    };

    void render().catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, [open, doc, pages, previewIndex, settings]);

  if (!open) return null;

  const patch = <K extends keyof PrintSettings>(key: K, value: PrintSettings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const result = await window.sardi.printPdf(filePath, {
        deviceName: settings.deviceName || undefined,
        silent: Boolean(settings.deviceName),
        printBackground: true,
        landscape: settings.landscape,
        pageSize: settings.pageSize,
        margins: resolveMargins(settings),
        copies: settings.copies,
        pageRanges: resolvePageRanges(settings, currentPage, pageCount),
        scaleFactor: resolveScaleFactor(settings),
        color: settings.color,
        collate: settings.collate,
        duplexMode: settings.duplexMode,
      });
      if (!result.ok && result.error && !/cancel/i.test(result.error)) {
        onError(result.error);
      } else if (result.ok) {
        onClose();
      }
    } catch (err) {
      console.error(err);
      onError(t("printFailed"));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label={t("printPreview")}>
      <div className="print-dialog">
        <header className="print-header">
          <h2>{t("printPreview")}</h2>
          <button type="button" className="btn ghost" onClick={onClose} disabled={printing}>
            {t("close")}
          </button>
        </header>

        <div className="print-body">
          <aside className="print-settings">
            <label className="field">
              <span>{t("printer")}</span>
              <select
                value={settings.deviceName}
                onChange={(e) => patch("deviceName", e.target.value)}
              >
                <option value="">{t("systemDefault")}</option>
                {printers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.displayName || p.name}
                    {p.isDefault ? " ★" : ""}
                  </option>
                ))}
              </select>
              {printers.length === 0 && <small>{t("noPrinters")}</small>}
            </label>

            <label className="field">
              <span>{t("copies")}</span>
              <input
                type="number"
                min={1}
                max={99}
                value={settings.copies}
                onChange={(e) => patch("copies", Math.max(1, Number(e.target.value) || 1))}
              />
            </label>

            <fieldset className="field-group">
              <legend>{t("orientation")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  checked={!settings.landscape}
                  onChange={() => patch("landscape", false)}
                />
                {t("portrait")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.landscape}
                  onChange={() => patch("landscape", true)}
                />
                {t("landscape")}
              </label>
            </fieldset>

            <label className="field">
              <span>{t("pageSize")}</span>
              <select
                value={settings.pageSize}
                onChange={(e) =>
                  patch("pageSize", e.target.value as PrintSettings["pageSize"])
                }
              >
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
                <option value="Legal">Legal</option>
              </select>
            </label>

            <label className="field">
              <span>{t("margins")}</span>
              <select
                value={settings.marginPreset}
                onChange={(e) =>
                  patch("marginPreset", e.target.value as PrintSettings["marginPreset"])
                }
              >
                <option value="default">{t("marginDefault")}</option>
                <option value="none">{t("marginNone")}</option>
                <option value="minimum">{t("marginMinimum")}</option>
                <option value="custom">{t("marginCustom")}</option>
              </select>
            </label>

            {settings.marginPreset === "custom" && (
              <div className="margin-grid">
                {(
                  [
                    ["marginTop", t("marginTop")],
                    ["marginBottom", t("marginBottom")],
                    ["marginLeft", t("marginLeft")],
                    ["marginRight", t("marginRight")],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="field compact">
                    <span>
                      {label} ({t("marginUnit")})
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={settings[key]}
                      onChange={(e) =>
                        patch(key, Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </label>
                ))}
              </div>
            )}

            <fieldset className="field-group">
              <legend>{t("pages")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.pageMode === "all"}
                  onChange={() => patch("pageMode", "all")}
                />
                {t("pagesAll")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.pageMode === "current"}
                  onChange={() => patch("pageMode", "current")}
                />
                {t("pagesCurrent")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.pageMode === "range"}
                  onChange={() => patch("pageMode", "range")}
                />
                {t("pagesRange")}
              </label>
              {settings.pageMode === "range" && (
                <div className="range-row">
                  <label className="field compact">
                    <span>{t("from")}</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount}
                      value={settings.rangeFrom}
                      onChange={(e) =>
                        patch("rangeFrom", Math.max(1, Number(e.target.value) || 1))
                      }
                    />
                  </label>
                  <label className="field compact">
                    <span>{t("to")}</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount}
                      value={settings.rangeTo}
                      onChange={(e) =>
                        patch("rangeTo", Math.max(1, Number(e.target.value) || 1))
                      }
                    />
                  </label>
                </div>
              )}
            </fieldset>

            <fieldset className="field-group">
              <legend>{t("scale")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.scaleMode === "fit"}
                  onChange={() => patch("scaleMode", "fit")}
                />
                {t("scaleFit")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.scaleMode === "actual"}
                  onChange={() => patch("scaleMode", "actual")}
                />
                {t("scaleActual")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.scaleMode === "custom"}
                  onChange={() => patch("scaleMode", "custom")}
                />
                {t("scaleCustom")}
              </label>
              {settings.scaleMode === "custom" && (
                <label className="field compact">
                  <span>%</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={settings.scalePercent}
                    onChange={(e) =>
                      patch("scalePercent", Math.max(10, Number(e.target.value) || 100))
                    }
                  />
                </label>
              )}
            </fieldset>

            <fieldset className="field-group">
              <legend>{t("colorMode")}</legend>
              <label className="radio">
                <input
                  type="radio"
                  checked={settings.color}
                  onChange={() => patch("color", true)}
                />
                {t("color")}
              </label>
              <label className="radio">
                <input
                  type="radio"
                  checked={!settings.color}
                  onChange={() => patch("color", false)}
                />
                {t("grayscale")}
              </label>
            </fieldset>

            <label className="field">
              <span>{t("duplex")}</span>
              <select
                value={settings.duplexMode}
                onChange={(e) =>
                  patch("duplexMode", e.target.value as PrintSettings["duplexMode"])
                }
              >
                <option value="simplex">{t("duplexSimplex")}</option>
                <option value="longEdge">{t("duplexLong")}</option>
                <option value="shortEdge">{t("duplexShort")}</option>
              </select>
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={settings.collate}
                onChange={(e) => patch("collate", e.target.checked)}
              />
              {t("collate")}
            </label>
          </aside>

          <section className="print-preview-pane">
            <div className="paper-stage">
              <canvas ref={canvasRef} className="paper-canvas" />
            </div>
            <div className="preview-nav">
              <button
                type="button"
                className="btn icon"
                disabled={previewIndex <= 0}
                onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                aria-label={t("prevPage")}
              >
                ‹
              </button>
              <span>
                {t("previewPage")} {Math.min(previewIndex + 1, pages.length)} {t("of")}{" "}
                {pages.length || 1}
                {pages[previewIndex] ? ` (#${pages[previewIndex]})` : ""}
              </span>
              <button
                type="button"
                className="btn icon"
                disabled={previewIndex >= pages.length - 1}
                onClick={() =>
                  setPreviewIndex((i) => Math.min(pages.length - 1, i + 1))
                }
                aria-label={t("nextPage")}
              >
                ›
              </button>
            </div>
          </section>
        </div>

        <footer className="print-footer">
          <button type="button" className="btn ghost" onClick={onClose} disabled={printing}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void handlePrint()}
            disabled={printing || pages.length === 0}
          >
            {printing ? t("preparing") : t("printNow")}
          </button>
        </footer>
      </div>
    </div>
  );
}
