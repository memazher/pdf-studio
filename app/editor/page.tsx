"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Download, FileText, MousePointer2, ZoomIn, ZoomOut,
  PanelLeft, Type, Image as ImageIcon, Search, PenLine, ChevronLeft, ChevronRight
} from "lucide-react";
import PdfViewer, { type ExtractedTextItem } from "@/components/PdfViewer";
import { loadCurrentPdf } from "@/lib/pdf-storage";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import "./editor.css";

export default function EditorPage() {
  const router = useRouter();
  const [fileName, setFileName] = useState("No document selected");
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [ready, setReady] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1);
  const [textItems, setTextItems] = useState<ExtractedTextItem[]>([]);
  const [selectedText, setSelectedText] = useState<ExtractedTextItem | null>(null);
  const [textFilter, setTextFilter] = useState("");
  const [newText, setNewText] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [placedAt, setPlacedAt] = useState<{ x: number; y: number } | null>(null);
  const [boxSize, setBoxSize] = useState({ width: 220, height: 64 });
  const [fontSize, setFontSize] = useState(16);
  const [textColor, setTextColor] = useState("#222222");
  const [isTextEditing, setIsTextEditing] = useState(true);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const handlePlaceText = useCallback((point: { x: number; y: number }) => setPlacedAt(point), []);
  const handleResizeText = useCallback((size: { width: number; height: number }) => setBoxSize(size), []);
  const createTextBox = useCallback(() => { setPlacedAt({ x: 72, y: 640 }); setNewText((current) => current || ""); setIsTextEditing(true); }, []);
  const deleteTextBox = useCallback(() => { setPlacedAt(null); setNewText(""); setIsTextEditing(false); }, []);
  const handlePageCount = useCallback((count: number) => setPageCount(count), []);
  const handleTextItems = useCallback((items: ExtractedTextItem[]) => {
    setTextItems(items);
    setSelectedText(null);
  }, []);

  useEffect(() => {
    setPlacedAt(null);
  }, [pageNumber]);

  useEffect(() => {
    let cancelled = false;
    async function restorePdf() {
      try {
        const saved = await loadCurrentPdf();
        if (cancelled) return;
        if (!saved) { router.replace("/"); return; }
        const bytes = new Uint8Array(await saved.file.arrayBuffer());
        if (cancelled) return;
        setFileName(saved.name);
        setPdfBytes(bytes);
        setReady(true);
      } catch (restoreError) {
        if (!cancelled) {
          setNotice(restoreError instanceof Error ? restoreError.message : "Could not restore the PDF. Please select it again.");
          setReady(true);
        }
      }
    }
    void restorePdf();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function addTextAndExport() {
    if (!newText.trim() || !pdfBytes || isExporting || !placedAt) return;
    setIsExporting(true);
    setNotice("");
    try {
      const pdfDoc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const page = pdfDoc.getPage(pageNumber - 1);
      const fontName = isBold && isItalic ? StandardFonts.HelveticaBoldOblique : isBold ? StandardFonts.HelveticaBold : isItalic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
      const font = await pdfDoc.embedFont(fontName);
      const hex = textColor.replace("#", "");
      const red = parseInt(hex.slice(0, 2), 16) / 255;
      const green = parseInt(hex.slice(2, 4), 16) / 255;
      const blue = parseInt(hex.slice(4, 6), 16) / 255;
      const textToDraw = newText.trim();
      const textY = placedAt.y + boxSize.height - fontSize;
      const pdfColor = rgb(red, green, blue);
      page.drawText(textToDraw, { x: placedAt.x, y: textY, size: fontSize, font, color: pdfColor, maxWidth: boxSize.width, lineHeight: fontSize * 1.2 });
      if (isUnderline && !textToDraw.includes("\\n")) {
        const underlineWidth = Math.min(font.widthOfTextAtSize(textToDraw, fontSize), boxSize.width);
        page.drawLine({ start: { x: placedAt.x, y: textY - 2 }, end: { x: placedAt.x + underlineWidth, y: textY - 2 }, thickness: Math.max(0.6, fontSize / 16), color: pdfColor });
      }
      const output = await pdfDoc.save();
      const outputBytes = new Uint8Array(output.length);
      outputBytes.set(output);
      const blob = new Blob([outputBytes.buffer], { type: "application/pdf" });
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `${fileName.replace(/\.pdf$/i, "")}-edited.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
      setNotice("Text added to page " + pageNumber + ". Your edited PDF has been downloaded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not export this PDF.");
    } finally {
      setIsExporting(false);
    }
  }

  function changeZoom(amount: number) {
    setScale((current) => Math.min(2.5, Math.max(0.5, Number((current + amount).toFixed(2)))));
  }

  if (!ready) return <main className="editor-loading">Opening your document…</main>;
  if (!pdfBytes) return <main className="editor-loading">{notice || "No PDF is available. Please choose the file again."}<button className="export-button" onClick={() => router.push("/")}>Choose a PDF</button></main>;

  const filteredText = textItems.filter((item) => item.text.toLowerCase().includes(textFilter.toLowerCase()));

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <button className="icon-button" onClick={() => router.push("/")} aria-label="Back to home"><ArrowLeft size={18} /></button>
        <div className="editor-brand"><span className="brand-mark"><FileText size={17} /></span><b>PDF<span className="brand-accent">Studio</span></b></div>
        <div className="document-name" title={fileName}>{fileName}</div>
        <button className="export-button" onClick={addTextAndExport} disabled={!newText.trim() || !placedAt || isExporting} title="Add the entered text to the current page and export"><Download size={16} /> {isExporting ? "Exporting…" : "Add text & Export"}</button>
      </header>
      <div className="editor-toolbar">
        <button className="tool-active"><MousePointer2 size={16} /> Select</button>
        <button className="tool-active" onClick={createTextBox} title="Create a floating text box"><Type size={16} /> Add text</button>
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
                <span className="page-mini"><FileText size={19} /></span><span>Page {page}</span>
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
          <div className="pdf-canvas-stage"><PdfViewer pdfData={pdfBytes} onPageCount={handlePageCount} onTextItems={handleTextItems} pageNumber={pageNumber} scale={scale} onPlaceText={handlePlaceText} onResizeText={handleResizeText} onTextChange={setNewText} onTextSizeChange={setFontSize} onTextColorChange={setTextColor} onBoldChange={setIsBold} onItalicChange={setIsItalic} onUnderlineChange={setIsUnderline} onDoneEditing={() => setIsTextEditing(false)} onDeleteText={deleteTextBox} onEditText={() => setIsTextEditing(true)} placedText={newText} placedAt={placedAt} boxSize={boxSize} placedTextSize={fontSize} placedTextColor={textColor} isBold={isBold} isItalic={isItalic} isUnderline={isUnderline} isTextEditing={isTextEditing} /></div>
        </div>
        <aside className="properties-rail">
          <h3>Add text to page {pageNumber}</h3>
          <p className="text-inspector-summary">Create a floating text box, type inside it, drag its top bar to move, and drag its corner to resize. Its background is transparent.</p>
          <button className="export-button" onClick={createTextBox}>＋ Create floating text box</button>
          <textarea id="new-pdf-text" className="text-inspector-search" rows={3} value={newText} onChange={(event) => setNewText(event.target.value)} placeholder="Or type/edit text here…" aria-label="Text inside floating box" />
          <label className="editor-control-label">Font size (pt)<input type="number" min="6" max="96" value={fontSize} onChange={(event) => setFontSize(Math.min(96, Math.max(6, Number(event.target.value) || 6)))} /></label>
          <label className="editor-control-label">Text colour<input type="color" value={textColor} onChange={(event) => setTextColor(event.target.value)} /></label>
          <div className="text-format-controls"><button type="button" className={isBold ? "format-active" : ""} onClick={() => setIsBold((value) => !value)} aria-pressed={isBold}><b>B</b></button><button type="button" className={isItalic ? "format-active" : ""} onClick={() => setIsItalic((value) => !value)} aria-pressed={isItalic}><i>I</i></button><button type="button" className={isUnderline ? "format-active" : ""} onClick={() => setIsUnderline((value) => !value)} aria-pressed={isUnderline}><u>U</u></button><button type="button" onClick={() => setIsTextEditing(false)} disabled={!placedAt}>Done</button><button type="button" className="format-delete" onClick={deleteTextBox} disabled={!placedAt}>Delete text box</button></div>
          <p className="text-inspector-summary">{placedAt ? `Floating box: ${boxSize.width.toFixed(0)} × ${boxSize.height.toFixed(0)} pt · X ${placedAt.x.toFixed(1)}, Y ${placedAt.y.toFixed(1)} pt` : "No text box yet — choose Add text above."}</p>
          <button className="export-button" onClick={addTextAndExport} disabled={!newText.trim() || isExporting}>{isExporting ? "Exporting…" : "Add text & download PDF"}</button>
          {notice && <p className="text-inspector-summary" role="status">{notice}</p>}
          <div className="engine-note">Transparent floating text boxes are supported. Existing PDF text replacement is still in development.</div>
          <h3>Text on this page</h3>
          <p className="text-inspector-summary">{textItems.length} text segments found. Choose one to inspect its PDF position and font resource.</p>
          <input className="text-inspector-search" value={textFilter} onChange={(event) => setTextFilter(event.target.value)} placeholder="Filter page text…" aria-label="Filter extracted text" />
          {selectedText && (
            <div className="selected-text-details">
              <strong>Selected text segment</strong>
              <p>{selectedText.text}</p>
              <small>PDF position: X {selectedText.x}, Y {selectedText.y}</small>
              <small>Size: {selectedText.width} × {selectedText.height} pt</small>
              <small>Font resource: {selectedText.fontName}</small>
            </div>
          )}
          <div className="text-inspector-list">
            {filteredText.length ? filteredText.map((item) => (
              <button key={item.id} className={`text-inspector-item ${selectedText?.id === item.id ? "active" : ""}`} onClick={() => setSelectedText(item)} title={item.text}>
                {item.text}
              </button>
            )) : <span className="text-inspector-empty">{textItems.length ? "No matching text." : "No selectable text found on this page. It may be a scanned page or contain outlined text."}</span>}
          </div>

        </aside>
      </section>
      <footer className="editor-status"><span>PDF Studio · Open-source engine</span><span>{pageCount ? `${pageCount} pages` : "Reading document"} · Browser workspace</span></footer>
    </main>
  );
}
