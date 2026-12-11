"use client";

import { useEffect, useState } from "react";
import "./editor.css";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, FileText, MousePointer2, ZoomIn, ZoomOut, PanelLeft, Type, Image as ImageIcon, Search, PenLine } from "lucide-react";

export default function EditorPage() {
  const router = useRouter();
  const [fileName, setFileName] = useState("No document selected");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const name = sessionStorage.getItem("pdf-studio-current-name");
    const url = sessionStorage.getItem("pdf-studio-current-file");
    if (!name || !url) {
      router.replace("/");
      return;
    }
    setFileName(name);
    setReady(true);
  }, [router]);

  if (!ready) return <main className="editor-loading">Opening your document…</main>;

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <button className="icon-button" onClick={() => router.push("/")} aria-label="Back to home"><ArrowLeft size={18} /></button>
        <div className="editor-brand"><span className="brand-mark"><FileText size={17} /></span><b>PDF<span className="brand-accent">Studio</span></b></div>
        <div className="document-name">{fileName}</div>
        <button className="export-button" disabled title="Export will be enabled after the PDF engine is integrated"><Download size={16} /> Export PDF</button>
      </header>
      <div className="editor-toolbar">
        <button className="tool-active"><MousePointer2 size={16} /> Select</button>
        <button disabled title="Coming in the editing milestone"><Type size={16} /> Edit text</button>
        <button disabled title="Coming in the editing milestone"><ImageIcon size={16} /> Image</button>
        <button disabled title="Coming in the editing milestone"><Search size={16} /> Find</button>
        <button disabled title="Coming in the editing milestone"><PenLine size={16} /> Annotate</button>
        <span className="toolbar-spacer" />
        <button disabled aria-label="Zoom out"><ZoomOut size={16} /></button>
        <span className="zoom-label">100%</span>
        <button disabled aria-label="Zoom in"><ZoomIn size={16} /></button>
      </div>
      <section className="editor-workspace">
        <aside className="page-rail"><div className="rail-heading"><PanelLeft size={15} /> Pages</div><div className="page-placeholder"><FileText size={25} /><span>Page previews<br />will appear here</span></div></aside>
        <div className="document-stage">
          <div className="stage-message">
            <div className="stage-file-icon"><FileText size={28} /></div>
            <h1>Editor workspace is ready</h1>
            <p>Your PDF was selected: <strong>{fileName}</strong></p>
            <p className="stage-note">The PDF rendering and editing engine is the next integration step. We are keeping existing-text editing, Hindi OCR and clean export as core requirements—not pretending a visual overlay is true text editing.</p>
            <button className="back-link" onClick={() => router.push("/")}> <ArrowLeft size={15} /> Choose another PDF</button>
          </div>
        </div>
        <aside className="properties-rail"><h3>Properties</h3><p>Select an object in the document to see its properties.</p></aside>
      </section>
      <footer className="editor-status"><span>PDF Studio · Preview build</span><span>Browser workspace</span></footer>
    </main>
  );
}
