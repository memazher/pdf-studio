"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Download, FileText, MousePointer2, ZoomIn, ZoomOut,
  PanelLeft, Type, Image as ImageIcon, Search, PenLine, ChevronLeft, ChevronRight
} from "lucide-react";
import PdfViewer from "@/components/PdfViewer";
import ApryseViewer from "@/components/ApryseViewer";
import "./editor.css";

export default function EditorPage() {
  const router = useRouter();
  const [fileName, setFileName] = useState("No document selected");
  const [fileUrl, setFileUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1);

  const handlePageCount = useCallback((count: number) => setPageCount(count), []);
  const useApryse = process.env.NEXT_PUBLIC_PDF_ENGINE === "apryse";

  useEffect(() => {
    const name = sessionStorage.getItem("pdf-studio-current-name");
    const url = sessionStorage.getItem("pdf-studio-current-file");
    if (!name || !url) {
      router.replace("/");
      return;
    }
    setFileName(name);
    setFileUrl(url);
    setReady(true);
  }, [router]);

  function changeZoom(amount: number) {
    setScale((current) => Math.min(2.5, Math.max(0.5, Number((current + amount).toFixed(2)))));
  }

  if (!ready) return <main className="editor-loading">Opening your document…</main>;

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <button className="icon-button" onClick={() => router.push("/")} aria-label="Back to home"><ArrowLeft size={18} /></button>
        <div className="editor-brand"><span className="brand-mark"><FileText size={17} /></span><b>PDF<span className="brand-accent">Studio</span></b></div>
        <div className="document-name" title={fileName}>{fileName}</div>
        <button className="export-button" disabled title="Export will be enabled after editing tools are integrated"><Download size={16} /> Export PDF</button>
      </header>
      <div className="editor-toolbar">
        <button className="tool-active"><MousePointer2 size={16} /> Select</button>
        <button disabled title="Coming in the editing milestone"><Type size={16} /> Edit text</button>
        <button disabled title="Coming in the editing milestone"><ImageIcon size={16} /> Image</button>
        <button disabled title="Coming in the editing milestone"><Search size={16} /> Find</button>
        <button disabled title="Coming in the editing milestone"><PenLine size={16} /> Annotate</button>
        <span className="toolbar-spacer" />
        <button onClick={() => changeZoom(-0.1)} aria-label="Zoom out" disabled={scale <= 0.5}><ZoomOut size={16} /></button>
        <span className="zoom-label">{Math.round(scale * 100)}%</span>
        <button onClick={() => changeZoom(0.1)} aria-label="Zoom in" disabled={scale >= 2.5}><ZoomIn size={16} /></button>
      </div>
      <section className="editor-workspace">
        <aside className="page-rail">
          <div className="rail-heading"><PanelLeft size={15} /> Pages <span className="page-count">{pageCount || "…"}</span></div>
          <div className="page-list">
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
              <button key={page} className={`page-list-item ${page === pageNumber ? "active" : ""}`} onClick={() => setPageNumber(page)}>
                <span className="page-mini"><FileText size={19} /></span>
                <span>Page {page}</span>
              </button>
            ))}
          </div>
        </aside>
        <div className="document-stage">
          <div className="document-navigation">
            <button className="icon-button" onClick={() => setPageNumber((p) => Math.max(1, p - 1))} disabled={pageNumber <= 1} aria-label="Previous page"><ChevronLeft size={17} /></button>
            <span>Page <strong>{pageNumber}</strong> of {pageCount || "…"}</span>
            <button className="icon-button" onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))} disabled={!pageCount || pageNumber >= pageCount} aria-label="Next page"><ChevronRight size={17} /></button>
          </div>
          <div className="pdf-canvas-stage">
            {useApryse ? <ApryseViewer fileUrl={fileUrl} /> : <PdfViewer fileUrl={fileUrl} onPageCount={handlePageCount} pageNumber={pageNumber} scale={scale} />}
          </div>
        </div>
        <aside className="properties-rail"><h3>Properties</h3><p>Select an object in the document to see its properties.</p><div className="engine-note">PDF viewer active<br />Editing tools are being built next.</div></aside>
      </section>
      <footer className="editor-status"><span>PDF Studio · PDF.js viewer</span><span>{pageCount ? `${pageCount} pages` : "Reading document"} · Browser workspace</span></footer>
    </main>
  );
}
