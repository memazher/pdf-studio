"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

type Props = {
  fileUrl: string;
  onPageCount: (count: number) => void;
  pageNumber: number;
  scale: number;
};

function PdfCanvas({ pdf, pageNumber, scale, thumbnail = false }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  thumbnail?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | undefined;

    async function draw() {
      try {
        setError("");
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = thumbnail ? 112 : Math.min(1000, Math.max(320, window.innerWidth - 470));
        const fitScale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale: thumbnail ? fitScale : fitScale * scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is not supported in this browser.");

        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport });
        await (renderTask as { promise: Promise<void> }).promise;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to render this page.");
      }
    }

    void draw();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, scale, thumbnail]);

  return (
    <div className={thumbnail ? "pdf-thumb-canvas" : "pdf-page-canvas"}>
      <canvas ref={canvasRef} />
      {error && <span className="pdf-render-error">{error}</span>}
    </div>
  );
}

export default function PdfViewer({ fileUrl, onPageCount, pageNumber, scale }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | undefined;

    async function load() {
      try {
        setLoading(true);
        setError("");
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc =
          `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
        loadingTask = pdfjs.getDocument({ url: fileUrl });
        const document = await loadingTask.promise;
        if (cancelled) {
          await document.destroy();
          return;
        }
        setPdf(document);
        onPageCount(document.numPages);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not open this PDF.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [fileUrl, onPageCount]);

  if (loading) return <div className="pdf-state">Loading PDF pages…</div>;
  if (error) return <div className="pdf-state pdf-state-error"><strong>Could not render this PDF</strong><span>{error}</span><small>Try another PDF or check that the file is not damaged or password-protected.</small></div>;
  if (!pdf) return null;

  return <PdfCanvas pdf={pdf} pageNumber={pageNumber} scale={scale} />;
}

export function PdfThumbnail({ pdf, pageNumber, active, onClick }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`pdf-thumbnail ${active ? "active" : ""}`} onClick={onClick}>
      <PdfCanvas pdf={pdf} pageNumber={pageNumber} scale={1} thumbnail />
      <span>{pageNumber}</span>
    </button>
  );
}
