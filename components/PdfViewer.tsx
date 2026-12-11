"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

export type ExtractedTextItem = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
};

type Props = {
  fileUrl: string;
  onPageCount: (count: number) => void;
  onTextItems: (items: ExtractedTextItem[]) => void;
  pageNumber: number;
  scale: number;
  onPlaceText: (point: { x: number; y: number }) => void;
  placedText: string;
  placedAt: { x: number; y: number } | null;
  placedTextSize: number;
  placedTextColor: string;
};

function PdfCanvas({ pdf, pageNumber, scale, thumbnail = false, onPlaceText, placedText, placedAt, placedTextSize = 16, placedTextColor = "#222222" }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  thumbnail?: boolean;
  onPlaceText?: (point: { x: number; y: number }) => void;
  placedText?: string;
  placedAt?: { x: number; y: number } | null;
  placedTextSize?: number;
  placedTextColor?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const [pageDimensions, setPageDimensions] = useState({ width: 0, height: 0 });
  const [displayScale, setDisplayScale] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    async function draw() {
      try {
        setError("");
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1 });
        setPageDimensions({ width: baseViewport.width, height: baseViewport.height });
        const targetWidth = thumbnail ? 112 : Math.min(1000, Math.max(320, window.innerWidth - 470));
        const fitScale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale: thumbnail ? fitScale : fitScale * scale });
        setDisplayScale(viewport.width / baseViewport.width);
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is not supported in this browser.");
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        renderTask = page.render({ canvas, canvasContext: context, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to render this page.");
      }
    }
    void draw();
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, pageNumber, scale, thumbnail]);

  return <div className={thumbnail ? "pdf-thumb-canvas" : "pdf-page-canvas"} onClick={(event) => {
    if (thumbnail || !onPlaceText || !pageDimensions.width || !pageDimensions.height) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * pageDimensions.width;
    const y = ((rect.bottom - event.clientY) / rect.height) * pageDimensions.height;
    onPlaceText({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }}>
    <canvas ref={canvasRef} />
    {!thumbnail && placedAt && placedText?.trim() && pageDimensions.width > 0 && <div className="pdf-text-placement-preview" style={{ left: `${(placedAt.x / pageDimensions.width) * 100}%`, bottom: `${(placedAt.y / pageDimensions.height) * 100}%`, fontSize: `${placedTextSize * displayScale}px`, color: placedTextColor }}>{placedText}</div>}
    {error && <span className="pdf-render-error">{error}</span>}
  </div>;
}

export default function PdfViewer({ fileUrl, onPageCount, onTextItems, pageNumber, scale, onPlaceText, placedText, placedAt, placedTextSize, placedTextColor }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    async function load() {
      try {
        setLoading(true);
        setError("");
        onTextItems([]);
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        loadingTask = pdfjs.getDocument({ url: fileUrl });
        const document = await loadingTask.promise;
        if (cancelled) { await document.destroy(); return; }
        setPdf(document);
        onPageCount(document.numPages);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not open this PDF.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; if (loadingTask) void loadingTask.destroy(); };
  }, [fileUrl, onPageCount, onTextItems]);

  useEffect(() => {
    let cancelled = false;
    async function extractText() {
      if (!pdf) return;
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        if (cancelled) return;
        const extracted = content.items.flatMap((item, index) => {
          if (!("str" in item) || !item.str.trim()) return [];
          const transform = item.transform;
          return [{
            id: `${pageNumber}-${index}`,
            text: item.str,
            x: Number(transform[4].toFixed(2)),
            y: Number(transform[5].toFixed(2)),
            width: Number(item.width.toFixed(2)),
            height: Number(item.height.toFixed(2)),
            fontName: item.fontName
          }];
        });
        onTextItems(extracted);
      } catch {
        if (!cancelled) onTextItems([]);
      }
    }
    void extractText();
    return () => { cancelled = true; };
  }, [pdf, pageNumber, onTextItems]);

  if (loading) return <div className="pdf-state">Loading PDF pages…</div>;
  if (error) return <div className="pdf-state pdf-state-error"><strong>Could not render this PDF</strong><span>{error}</span><small>Try another PDF or check that the file is not damaged or password-protected.</small></div>;
  if (!pdf) return null;
  return <PdfCanvas pdf={pdf} pageNumber={pageNumber} scale={scale} onPlaceText={onPlaceText} placedText={placedText} placedAt={placedAt} placedTextSize={placedTextSize} placedTextColor={placedTextColor} />;
}

export function PdfThumbnail({ pdf, pageNumber, active, onClick }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onClick: () => void;
}) {
  return <button className={`pdf-thumbnail ${active ? "active" : ""}`} onClick={onClick}><PdfCanvas pdf={pdf} pageNumber={pageNumber} scale={1} thumbnail /><span>{pageNumber}</span></button>;
}
