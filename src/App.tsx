import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import logoUrl from "./assets/icon.png";
import PrintPreview from "./components/PrintPreview";
import { useI18n } from "./i18n/I18nProvider";
import type { OpenedPdf } from "./vite-env";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

const MIN_SCALE = 0.5;
const MAX_SCALE = 3;
const SCALE_STEP = 0.1;

export default function App() {
  const { t, locale, setLocale } = useI18n();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [busy, setBusy] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);

  const loadPdf = useCallback(
    async (opened: OpenedPdf) => {
      setBusy(true);
      setError(null);
      try {
        if (docRef.current) {
          await docRef.current.destroy();
          docRef.current = null;
        }
        const raw = opened.data;
        const data =
          raw instanceof ArrayBuffer
            ? raw
            : raw instanceof Uint8Array
              ? raw
              : new Uint8Array(raw as ArrayLike<number>);
        const loadingTask = pdfjs.getDocument({ data });
        const nextDoc = await loadingTask.promise;
        docRef.current = nextDoc;
        setDoc(nextDoc);
        setFileName(opened.name);
        setFilePath(opened.path);
        setPage(1);
        setPageCount(nextDoc.numPages);
        setScale(1.15);
      } catch (err) {
        console.error(err);
        setError(t("loadError"));
        setDoc(null);
        docRef.current = null;
        setFileName(null);
        setFilePath(null);
        setPageCount(0);
      } finally {
        setBusy(false);
      }
    },
    [t]
  );

  const openFile = useCallback(async () => {
    if (!window.sardi?.openPdf) {
      setError(t("openError"));
      return;
    }
    const opened = await window.sardi.openPdf();
    if (opened) {
      await loadPdf(opened);
    }
  }, [loadPdf, t]);

  const openPrintPreview = useCallback(() => {
    if (!doc || !filePath) {
      setError(t("printNeedFile"));
      return;
    }
    setError(null);
    setPrintOpen(true);
  }, [doc, filePath, t]);

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(MAX_SCALE, Math.round((s + SCALE_STEP) * 100) / 100));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((s) => Math.max(MIN_SCALE, Math.round((s - SCALE_STEP) * 100) / 100));
  }, []);

  const zoomReset = useCallback(() => setScale(1.15), []);

  useEffect(() => {
    if (!window.sardi) return;
    const offs = [
      window.sardi.onMenuOpen(() => void openFile()),
      window.sardi.onMenuPrint(() => openPrintPreview()),
      window.sardi.onZoomIn(zoomIn),
      window.sardi.onZoomOut(zoomOut),
      window.sardi.onZoomReset(zoomReset),
      window.sardi.onOpenPath((opened) => {
        void loadPdf(opened);
      }),
    ];
    window.sardi.notifyReady();
    return () => offs.forEach((off) => off());
  }, [openFile, openPrintPreview, zoomIn, zoomOut, zoomReset, loadPdf]);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;

    let cancelled = false;

    const render = async () => {
      renderTaskRef.current?.cancel();
      const pdfPage = await doc.getPage(page);
      if (cancelled) return;

      const viewport = pdfPage.getViewport({ scale });
      const canvas = canvasRef.current!;
      const context = canvas.getContext("2d");
      if (!context) return;

      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const transform =
        outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

      const task = pdfPage.render({
        canvasContext: context,
        viewport,
        transform,
      });
      renderTaskRef.current = task;

      try {
        await task.promise;
      } catch (err) {
        if ((err as { name?: string })?.name !== "RenderingCancelledException") {
          console.error(err);
        }
      }
    };

    void render();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [doc, page, scale]);

  const goPrev = () => setPage((p) => Math.max(1, p - 1));
  const goNext = () => setPage((p) => Math.min(pageCount, p + 1));

  return (
    <div className="app">
      <header className="toolbar">
        <div className="brand">
          <img className="brand-logo" src={logoUrl} alt="" width={28} height={28} />
          <span className="brand-name">{t("appName")}</span>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn primary"
            onClick={() => void openFile()}
            disabled={busy}
          >
            {t("openPdf")}
          </button>
          {doc && (
            <button
              type="button"
              className="btn ghost"
              onClick={openPrintPreview}
              disabled={busy || !filePath}
              title="Ctrl+P"
            >
              {t("print")}
            </button>
          )}
        </div>

        {doc && (
          <>
            <div className="toolbar-group page-nav">
              <button
                type="button"
                className="btn icon"
                onClick={goPrev}
                disabled={page <= 1}
                aria-label={t("prevPage")}
              >
                ‹
              </button>
              <span className="page-label">
                {page} / {pageCount}
              </span>
              <button
                type="button"
                className="btn icon"
                onClick={goNext}
                disabled={page >= pageCount}
                aria-label={t("nextPage")}
              >
                ›
              </button>
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                className="btn icon"
                onClick={zoomOut}
                aria-label={t("zoomOut")}
              >
                −
              </button>
              <span className="zoom-label">{Math.round(scale * 100)}%</span>
              <button
                type="button"
                className="btn icon"
                onClick={zoomIn}
                aria-label={t("zoomIn")}
              >
                +
              </button>
              <button type="button" className="btn ghost" onClick={zoomReset}>
                {t("reset")}
              </button>
            </div>

            <div className="file-chip" title={fileName ?? undefined}>
              {fileName}
            </div>
          </>
        )}

        <label className="lang-switch" title={t("language")}>
          <span className="lang-label">{t("language")}</span>
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value === "id" ? "id" : "en")}
            aria-label={t("language")}
          >
            <option value="en">{t("langEn")}</option>
            <option value="id">{t("langId")}</option>
          </select>
        </label>
      </header>

      <main className="stage">
        {!doc && !busy && (
          <section className="empty">
            <div className="empty-glow" aria-hidden />
            <img className="empty-logo" src={logoUrl} alt={t("appName")} width={120} height={120} />
            <h1 className="empty-title">{t("emptyTitle")}</h1>
            <p className="empty-copy">{t("emptyCopy")}</p>
            <button
              type="button"
              className="btn primary large"
              onClick={() => void openFile()}
            >
              {t("pickPdf")}
            </button>
            <p className="empty-hint">{t("emptyHint")}</p>
            {error && <p className="error">{error}</p>}
          </section>
        )}

        {busy && (
          <div className="loading">
            <div className="spinner" aria-hidden />
            <p>{t("loadingPdf")}</p>
          </div>
        )}

        {doc && !busy && (
          <div className="canvas-wrap">
            <canvas ref={canvasRef} className="pdf-canvas" />
            {error && <p className="error stage-error">{error}</p>}
          </div>
        )}
      </main>

      {doc && filePath && (
        <PrintPreview
          open={printOpen}
          doc={doc}
          filePath={filePath}
          currentPage={page}
          pageCount={pageCount}
          onClose={() => setPrintOpen(false)}
          onError={setError}
        />
      )}
    </div>
  );
}
