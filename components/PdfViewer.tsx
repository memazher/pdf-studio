"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { TextLayer } from "pdfjs-dist/legacy/build/pdf.mjs";


export const FREE_FONT_OPTIONS = [
  { id: "roboto", name: "Roboto", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/Roboto%5Bwdth,wght%5D.ttf", category: "Sans serif" },
  { id: "open-sans", name: "Open Sans", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/opensans/OpenSans%5Bwdth,wght%5D.ttf", category: "Sans serif" },
  { id: "lato", name: "Lato", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Regular.ttf", category: "Sans serif" },
  { id: "montserrat", name: "Montserrat", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf", category: "Sans serif" },
  { id: "poppins", name: "Poppins", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Regular.ttf", category: "Sans serif" },
  { id: "nunito", name: "Nunito", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/nunito/Nunito%5Bwght%5D.ttf", category: "Sans serif" },
  { id: "raleway", name: "Raleway", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/raleway/Raleway%5Bwght%5D.ttf", category: "Sans serif" },
  { id: "oswald", name: "Oswald", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/oswald/Oswald%5Bwght%5D.ttf", category: "Display" },
  { id: "ubuntu", name: "Ubuntu", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/ubuntu/Ubuntu%5Bwdth,wght%5D.ttf", category: "Sans serif" },
  { id: "fira-sans", name: "Fira Sans", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/firasans/FiraSans-Regular.ttf", category: "Sans serif" },
  { id: "source-sans-3", name: "Source Sans 3", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/sourcesans3/SourceSans3%5Bwght%5D.ttf", category: "Sans serif" },
  { id: "playfair-display", name: "Playfair Display", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf", category: "Serif" },
  { id: "merriweather", name: "Merriweather", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/merriweather/Merriweather%5Bwght%5D.ttf", category: "Serif" },
  { id: "lora", name: "Lora", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/lora/Lora%5Bwght%5D.ttf", category: "Serif" },
  { id: "roboto-slab", name: "Roboto Slab", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/robotoslab/RobotoSlab%5Bwght%5D.ttf", category: "Serif" },
  { id: "dancing-script", name: "Dancing Script", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/dancingscript/DancingScript%5Bwght%5D.ttf", category: "Handwriting" },
  { id: "caveat", name: "Caveat", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/caveat/Caveat%5Bwght%5D.ttf", category: "Handwriting" },
  { id: "bebas-neue", name: "Bebas Neue", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/bebasneue/BebasNeue-Regular.ttf", category: "Display" },
  { id: "pacifico", name: "Pacifico", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/pacifico/Pacifico-Regular.ttf", category: "Handwriting" },
  { id: "comfortaa", name: "Comfortaa", url: "https://raw.githubusercontent.com/google/fonts/main/ofl/comfortaa/Comfortaa%5Bwght%5D.ttf", category: "Display" },
] as const;

export type DetectedPdfFont = { id: string; name: string; count: number; pages: number[]; fontData?: Uint8Array };


export type PlacedImage = { id: string; pageNumber: number; dataUrl: string; mimeType: string; x: number; y: number; width: number; height: number; cropX: number; cropY: number; cropWidth: number; cropHeight: number; filter: "none" | "grayscale" | "bw" | "sepia" | "vivid" };

export type PlacedTextBox = {
  id: string; pageNumber: number; text: string; x: number; y: number; width: number; height: number;
  fontSize: number; color: string; bold: boolean; italic: boolean; underline: boolean; fontFamily: string;
};

// Normalize PDF.js text without losing the original UTF-16 character offsets.
// PDF text layers may collapse spaces or render compatibility glyphs differently
// from the source text items (for example, ligatures and non-breaking spaces).
function normalizePdfText(value: string) {
  let normalized = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  let pendingSpace: { start: number; end: number } | null = null;
  for (const character of value) {
    const start = offset;
    offset += character.length;
    const part = character.normalize("NFKC");
    if (/^\s+$/u.test(part)) {
      if (normalized && !pendingSpace) pendingSpace = { start, end: offset };
      else if (pendingSpace) pendingSpace.end = offset;
      continue;
    }
    if (pendingSpace) {
      normalized += " ";
      starts.push(pendingSpace.start);
      ends.push(pendingSpace.end);
      pendingSpace = null;
    }
    normalized += part;
    for (let index = 0; index < part.length; index++) {
      starts.push(start);
      ends.push(offset);
    }
  }
  return { text: normalized, starts, ends };
}

function findNormalizedTextRange(source: string, selected: string, hint: number) {
  const normalizedSource = normalizePdfText(source);
  const normalizedSelection = normalizePdfText(selected).text;
  if (!normalizedSelection) return null;
  let match = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  let searchFrom = 0;
  while (searchFrom <= normalizedSource.text.length - normalizedSelection.length) {
    const candidate = normalizedSource.text.indexOf(normalizedSelection, searchFrom);
    if (candidate < 0) break;
    const distance = Math.abs(candidate - hint);
    if (distance < bestDistance) { match = candidate; bestDistance = distance; }
    searchFrom = candidate + 1;
  }
  if (match < 0) return null;
  const endIndex = match + normalizedSelection.length - 1;
  const start = normalizedSource.starts[match];
  const end = normalizedSource.ends[endIndex];
  return end > start ? { start, end } : null;
}

export type ExtractedTextItem = {
  id: string;
  pageNumber: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  fontFamily: string;
  fontSize: number;
  letterSpacing?: number;
  matchRanges?: { start: number; end: number }[];
  charOffsets?: number[];
};

type Props = {
  pdfData: Uint8Array;
  images: PlacedImage[];
  activeImageId: string | null;
  onSelectImage: (id: string) => void;
  onUpdateImage: (id: string, patch: Partial<PlacedImage>) => void;
  onDoneImage: () => void;
  onDeleteImage: () => void;
  onBeforeImageChange: () => void;
  onPageCount: (count: number) => void;
  onTextItems: (items: ExtractedTextItem[]) => void;
  searchHighlights: ExtractedTextItem[];
  selectableTextItems: ExtractedTextItem[];
  selectedPdfTextId: string | null;
  onSelectPdfText: (item: ExtractedTextItem) => void;
  onEditPdfText: (item: ExtractedTextItem, selection?: { start: number; end: number }) => void;
  onFontAnalysis: (fonts: DetectedPdfFont[]) => void;
  detectedFonts: DetectedPdfFont[];
  fontFamily: string;
  onFontFamilyChange: (value: string) => void;
  pageNumber: number;
  scale: number;
  onPlaceText: (point: { x: number; y: number }) => void;
  onResizeText: (size: { width: number; height: number }) => void;
  onTextChange: (value: string) => void;
  onTextSizeChange: (value: number) => void;
  onTextColorChange: (value: string) => void;
  onBoldChange: (value: boolean) => void;
  onItalicChange: (value: boolean) => void;
  onUnderlineChange: (value: boolean) => void;
  onDoneEditing: () => void;
  onDeleteText: () => void;
  onEditText: () => void;
  placedText: string;
  placedAt: { x: number; y: number } | null;
  boxSize: { width: number; height: number };
  placedTextSize: number;
  placedTextColor: string;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  isTextEditing: boolean;
  textBoxes: PlacedTextBox[];
  activeTextBoxId: string | null;
  onSelectTextBox: (box: PlacedTextBox) => void;
  locked: boolean;
};

function PdfCanvas({ pdf, pageNumber, scale, thumbnail = false, searchHighlights = [], selectableTextItems = [], selectedPdfTextId = null, onSelectPdfText, onEditPdfText, images = [], activeImageId = null, onSelectImage, onUpdateImage, onDoneImage, onDeleteImage, onBeforeImageChange, textBoxes = [], activeTextBoxId = null, onSelectTextBox, locked = false, onPlaceText, onResizeText, onTextChange, onTextSizeChange, onTextColorChange, onFontFamilyChange, detectedFonts = [], onBoldChange, onItalicChange, onUnderlineChange, onDoneEditing, onDeleteText, onEditText, placedText, placedAt, boxSize = { width: 220, height: 64 }, placedTextSize = 16, placedTextColor = "#222222", isBold = false, isItalic = false, isUnderline = false, isTextEditing = true, fontFamily = "Helvetica" }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  images?: PlacedImage[];
  activeImageId?: string | null;
  onSelectImage?: (id: string) => void;
  onUpdateImage?: (id: string, patch: Partial<PlacedImage>) => void;
  onDoneImage?: () => void;
  onDeleteImage?: () => void;
  onBeforeImageChange?: () => void;
  textBoxes?: PlacedTextBox[];
  activeTextBoxId?: string | null;
  onSelectTextBox?: (box: PlacedTextBox) => void;
  locked?: boolean;
  scale: number;
  thumbnail?: boolean;
  searchHighlights?: ExtractedTextItem[];
  selectableTextItems?: ExtractedTextItem[];
  selectedPdfTextId?: string | null;
  onSelectPdfText?: (item: ExtractedTextItem) => void;
  onEditPdfText?: (item: ExtractedTextItem, selection?: { start: number; end: number }) => void;
  onPlaceText?: (point: { x: number; y: number }) => void;
  onResizeText?: (size: { width: number; height: number }) => void;
  onTextChange?: (value: string) => void;
  onTextSizeChange?: (value: number) => void;
  onTextColorChange?: (value: string) => void;
  fontFamily?: string;
  onFontFamilyChange?: (value: string) => void;
  detectedFonts?: DetectedPdfFont[];
  onBoldChange?: (value: boolean) => void;
  onItalicChange?: (value: boolean) => void;
  onUnderlineChange?: (value: boolean) => void;
  onDoneEditing?: () => void;
  onDeleteText?: () => void;
  onEditText?: () => void;
  placedText?: string;
  placedAt?: { x: number; y: number } | null;
  boxSize?: { width: number; height: number };
  placedTextSize?: number;
  placedTextColor?: string;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  isTextEditing?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const selectionSnapshotRef = useRef<{ range: Range; text: string } | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ left: number; top: number } | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [error, setError] = useState("");
  const [pageDimensions, setPageDimensions] = useState({ width: 0, height: 0 });
  const [displayScale, setDisplayScale] = useState(1);
  const renderedTextSize = placedTextSize * displayScale;
  const mobileTextScale = Math.max(0.25, renderedTextSize / 16);
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number; mode: "move" | "resize" } | null>(null);
  const imageDragRef = useRef<{ id: string; x: number; y: number; startX: number; startY: number } | null>(null);
  const imageGestureRef = useRef<{ id: string; mode: "crop" | "resize"; edge?: "left" | "right" | "top" | "bottom"; corner?: "tl" | "tr" | "bl" | "br"; startX: number; startY: number; cropX: number; cropY: number; cropWidth: number; cropHeight: number; x: number; y: number; width: number; height: number } | null>(null);
  const [cropMode, setCropMode] = useState(false);

  useEffect(() => {
    if (thumbnail) return;
    const frame = window.requestAnimationFrame(() => {
      canvasWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pageNumber, thumbnail]);

  useEffect(() => {
    if (!fontFamily.startsWith("free:")) return;
    const selected = FREE_FONT_OPTIONS.find((font) => font.id === fontFamily.slice(5));
    if (!selected) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(selected.name).replace(/%20/g, "+")}&display=swap`;
    document.head.appendChild(link);
    return () => { link.remove(); };
  }, [fontFamily]);

  useEffect(() => {
    if (!isTextEditing || !placedAt || !toolbarRef.current || !canvasWrapRef.current || window.innerWidth > 700) {
      setToolbarPosition(null);
      return;
    }
    const updateToolbarPosition = () => {
      const toolbar = toolbarRef.current;
      const box = canvasWrapRef.current?.querySelector(".pdf-floating-textbox");
      if (!toolbar || !box) return;
      const boxRect = box.getBoundingClientRect();
      const toolbarRect = toolbar.getBoundingClientRect();
      const left = Math.max(8, Math.min(boxRect.left, window.innerWidth - toolbarRect.width - 8));
      const top = Math.max(8, boxRect.top - toolbarRect.height - 8);
      setToolbarPosition({ left, top });
    };
    updateToolbarPosition();
    window.addEventListener("resize", updateToolbarPosition);
    window.addEventListener("scroll", updateToolbarPosition, true);
    return () => {
      window.removeEventListener("resize", updateToolbarPosition);
      window.removeEventListener("scroll", updateToolbarPosition, true);
    };
  }, [isTextEditing, placedAt, boxSize, availableWidth, displayScale]);

  useEffect(() => {
    const container = canvasWrapRef.current?.parentElement;
    if (!container) return;
    const observer = new ResizeObserver((entries) => setAvailableWidth(entries[0]?.contentRect.width ?? container.clientWidth));
    observer.observe(container);
    setAvailableWidth(container.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    let textLayerTask: { cancel: () => void } | undefined;
    async function draw() {
      try {
        setError("");
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1 });
        setPageDimensions({ width: baseViewport.width, height: baseViewport.height });
        const targetWidth = thumbnail ? 112 : Math.min(1000, Math.max(180, (availableWidth || window.innerWidth) - 16));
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
        if (cancelled || thumbnail || !textLayerRef.current) return;

        const textLayerContainer = textLayerRef.current;
        textLayerContainer.replaceChildren();
        textLayerContainer.style.width = `${viewport.width}px`;
        textLayerContainer.style.height = `${viewport.height}px`;
        textLayerContainer.style.setProperty("--scale-factor", String(viewport.scale));
        textLayerContainer.style.setProperty("--total-scale-factor", String(viewport.scale));
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const textLayer = new TextLayer({
          textContentSource: textContent,
          container: textLayerContainer,
          viewport,
        });
        textLayerTask = textLayer;
        await textLayer.render();
        if (cancelled) return;
        // Match each rendered text span to its source item by its actual text,
        // rather than assuming the DOM span order is identical to PDF item order.
        // Marked-content wrappers and empty items can otherwise shift every mapping.
        const textItems = textContent.items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => "str" in item && item.str.length > 0);
        const textSpans = Array.from(textLayerContainer.querySelectorAll<HTMLSpanElement>('span[role="presentation"]'));
        let searchFrom = 0;
        const layerRect = textLayerContainer.getBoundingClientRect();
        textSpans.forEach((span) => {
          const renderedText = span.textContent ?? "";
          if (!renderedText) return;
          const normalizedRenderedText = normalizePdfText(renderedText).text;
          if (!normalizedRenderedText) return;
          const spanRect = span.getBoundingClientRect();
          const spanLeft = spanRect.left - layerRect.left;
          const spanBaseline = spanRect.bottom - layerRect.top;
          let matchedIndex = -1;
          let bestScore = Number.POSITIVE_INFINITY;
          // Text can repeat on a page. Compare the rendered span's actual
          // position with each matching PDF source item's transformed origin,
          // instead of blindly taking the first matching string.
          for (let candidate = 0; candidate < textItems.length; candidate++) {
            const entry = textItems[candidate];
            if (!("str" in entry.item) || normalizePdfText(entry.item.str).text !== normalizedRenderedText) continue;
            const [sourceX, sourceY] = viewport.convertToViewportPoint(
              entry.item.transform[4],
              entry.item.transform[5],
            );
            const distance = Math.hypot(spanLeft - sourceX, spanBaseline - sourceY);
            // Preserve source order when two candidates are geometrically tied,
            // while allowing a much closer positional match to win.
            const orderPenalty = candidate < searchFrom ? 0.75 : 0;
            const score = distance + orderPenalty;
            if (score < bestScore) {
              bestScore = score;
              matchedIndex = candidate;
            }
          }
          if (matchedIndex < 0) return;
          const entry = textItems[matchedIndex];
          if (!("str" in entry.item)) return;
          span.dataset.pdfTextIndex = String(entry.index);
          span.setAttribute("aria-label", entry.item.str.slice(0, 100));
          span.title = "Long-press or drag to select text · Double-click to edit";
          searchFrom = Math.max(searchFrom, matchedIndex + 1);
        });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to render this page.");
      }
    }
    void draw();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerTask?.cancel();
    };
  }, [pdf, pageNumber, scale, thumbnail, availableWidth]);

  return <div ref={canvasWrapRef} className={thumbnail ? "pdf-thumb-canvas" : "pdf-page-canvas"} onPointerDown={(event) => {
    if (thumbnail || locked || !placedAt || !onPlaceText || !pageDimensions.width || !pageDimensions.height) return;
    const target = event.target;
    if (target instanceof Element && target.closest(".pdf-native-text-layer, .pdf-floating-textbox-bar, .pdf-floating-textbox-input, .pdf-floating-resize, button, input, select, label")) return;
    dragRef.current = { x: placedAt.x, y: placedAt.y, startX: event.clientX, startY: event.clientY, mode: "move" };
    event.currentTarget.setPointerCapture(event.pointerId);
  }} onPointerMove={(event) => {
    if (!dragRef.current || thumbnail || !pageDimensions.width || !pageDimensions.height) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const coordinateScaleX = pageDimensions.width / Math.max(1, rect.width);
    const coordinateScaleY = pageDimensions.height / Math.max(1, rect.height);
    const dx = (event.clientX - dragRef.current.startX) * coordinateScaleX;
    const dy = (event.clientY - dragRef.current.startY) * coordinateScaleY;
    if (dragRef.current.mode === "move" && onPlaceText) onPlaceText({ x: Math.max(0, Math.min(pageDimensions.width - boxSize.width, dragRef.current.x + dx)), y: Math.max(0, Math.min(pageDimensions.height - boxSize.height, dragRef.current.y - dy)) });
    if (dragRef.current.mode === "resize" && onResizeText && placedAt) onResizeText({ width: Math.max(100, Math.min(pageDimensions.width - placedAt.x, dragRef.current.x + dx)), height: Math.max(40, Math.min(pageDimensions.height - placedAt.y, dragRef.current.y + dy)) });
  }} onPointerUp={() => { dragRef.current = null; }} onLostPointerCapture={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }} onClick={(event) => {
    if (thumbnail || locked || !onPlaceText || !pageDimensions.width || !pageDimensions.height || placedAt) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * pageDimensions.width;
    const y = ((rect.bottom - event.clientY) / rect.height) * pageDimensions.height;
    onPlaceText({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }}>
    <canvas ref={canvasRef} />
    {!thumbnail && pageDimensions.width > 0 && <div ref={textLayerRef} className="pdf-native-text-layer" onPointerDown={() => {
      // Save the user's existing selection before the browser's double-click
      // default action replaces it with the word under the pointer.
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.rangeCount) {
        const range = selection.getRangeAt(0);
        if (textLayerRef.current?.contains(range.commonAncestorContainer)) {
          selectionSnapshotRef.current = { range: range.cloneRange(), text: selection.toString() };
        } else {
          selectionSnapshotRef.current = null;
        }
      } else {
        // Do not let a previous word remain cached after the user clears
        // the selection and starts a fresh double-click.
        selectionSnapshotRef.current = null;
      }
    }} onKeyUp={() => {
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.rangeCount) {
        const range = selection.getRangeAt(0);
        if (textLayerRef.current?.contains(range.commonAncestorContainer)) {
          selectionSnapshotRef.current = { range: range.cloneRange(), text: selection.toString() };
        }
      } else {
        selectionSnapshotRef.current = null;
      }
    }} onClick={event => {
      // Keep text-layer taps from bubbling to the page's "add text" click handler.
      // Opening the editor on every click interrupts native browser text selection.
      event.stopPropagation();
    }} onDoubleClick={event => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const selection = window.getSelection();
      const liveRange = selection && !selection.isCollapsed && selection.rangeCount
        ? selection.getRangeAt(0)
        : null;
      const snapshot = selectionSnapshotRef.current;
      const savedRange = snapshot?.range;
      const savedIsValid = !!savedRange && savedRange.startContainer.isConnected &&
        savedRange.endContainer.isConnected && textLayerRef.current?.contains(savedRange.commonAncestorContainer);
      // Prefer the range captured before double-click changed the browser selection.
      // This preserves a previously handle-selected word such as "positive"
      // even if the double-click event target is the adjacent word "value".
      const range = savedIsValid && snapshot?.text
        ? savedRange!
        : liveRange;
      const startElement = range?.startContainer instanceof Element
        ? range.startContainer
        : range?.startContainer.parentElement;
      const selectedSpan = startElement?.closest("span[data-pdf-text-index]") ?? null;
      const clickedSpan = target.closest("span[data-pdf-text-index]");
      const span = selectedSpan ?? clickedSpan;
      if (!span) return;
      const index = Number(span.getAttribute("data-pdf-text-index"));
      const item = selectableTextItems.find(entry => entry.id === `${pageNumber}-${index}`);
      if (!item) return;
      let selectedRange: { start: number; end: number } | undefined;
      if (range) {
        // A single extracted PDF text item is editable as a character range.
        // Never silently fall back to a neighbouring item for a cross-span range.
        if (!span.contains(range.startContainer) || !span.contains(range.endContainer)) return;
        const startRange = document.createRange();
        startRange.selectNodeContents(span);
        startRange.setEnd(range.startContainer, range.startOffset);
        const prefixLength = normalizePdfText(startRange.toString()).text.length;
        const selectedText = range.toString();
        const mappedRange = findNormalizedTextRange(item.text, selectedText, prefixLength);
        if (!mappedRange || mappedRange.end > item.text.length) return;
        // Confirm the chosen source range normalizes to exactly what the user selected.
        if (normalizePdfText(item.text.slice(mappedRange.start, mappedRange.end)).text !== normalizePdfText(selectedText).text) return;
        selectedRange = mappedRange;
      }
      selectionSnapshotRef.current = null;
      event.stopPropagation();
      onEditPdfText?.(item, selectedRange);
    }} />}
    {!thumbnail && pageDimensions.width > 0 && searchHighlights.filter(item => item.pageNumber === pageNumber).flatMap(item => (item.matchRanges || [{ start: 0, end: item.text.length }]).map((range, matchIndex) => <div key={`search-${item.id}-${matchIndex}`} className="pdf-search-highlight" style={{ left: `${(item.x + (item.charOffsets?.[range.start] ?? item.width * range.start / Math.max(1, item.text.length))) / pageDimensions.width * 100}%`, bottom: `${item.y / pageDimensions.height * 100}%`, width: `${Math.max(((item.charOffsets?.[range.end] ?? item.width * range.end / Math.max(1, item.text.length)) - (item.charOffsets?.[range.start] ?? item.width * range.start / Math.max(1, item.text.length))), 2) / pageDimensions.width * 100}%`, height: `${Math.max(item.height, 6) / pageDimensions.height * 100}%` }} />))}
    {!thumbnail && pageDimensions.width > 0 && images.filter(image => image.pageNumber === pageNumber).map(image => {
      const active = image.id === activeImageId;
      const saveImageUndo = () => { onBeforeImageChange?.(); };
      const updateImageWithUndo = (patch: Partial<PlacedImage>) => { saveImageUndo(); onUpdateImage?.(image.id, patch); };
      const filterCss = ({ none: "none", grayscale: "grayscale(1)", bw: "grayscale(1) contrast(2)", sepia: "sepia(1)", vivid: "saturate(1.8)" } as const)[image.filter];
      return <div key={image.id} className={`pdf-image-object ${active ? "active" : ""} ${active && cropMode ? "crop-active" : ""}`} style={{ left: `${image.x / pageDimensions.width * 100}%`, bottom: `${image.y / pageDimensions.height * 100}%`, width: `${image.width / pageDimensions.width * 100}%`, height: `${image.height / pageDimensions.height * 100}%` }} onPointerDown={event => { if (locked) return; event.stopPropagation(); onSelectImage?.(image.id); if ((event.target as Element).closest(".pdf-image-toolbar, .pdf-image-handle")) return; saveImageUndo(); imageDragRef.current = { id: image.id, x: image.x, y: image.y, startX: event.clientX, startY: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => {
        const gesture = imageGestureRef.current;
        const rect = event.currentTarget.getBoundingClientRect();
        if (gesture?.id === image.id && rect.width && rect.height) {
          const dx = (event.clientX - gesture.startX) / rect.width;
          const dy = (event.clientY - gesture.startY) / rect.height;
          if (gesture.mode === "crop" && gesture.edge) {
            const min = 0.06; let cropX = gesture.cropX; let cropY = gesture.cropY; let cropWidth = gesture.cropWidth; let cropHeight = gesture.cropHeight;
            if (gesture.edge === "left") { cropX = Math.max(0, Math.min(gesture.cropX + gesture.cropWidth - min, gesture.cropX + dx * gesture.cropWidth)); cropWidth = gesture.cropWidth + gesture.cropX - cropX; }
            if (gesture.edge === "right") cropWidth = Math.max(min, Math.min(1 - gesture.cropX, gesture.cropWidth + dx * gesture.cropWidth));
            if (gesture.edge === "top") { cropY = Math.max(0, Math.min(gesture.cropY + gesture.cropHeight - min, gesture.cropY + dy * gesture.cropHeight)); cropHeight = gesture.cropHeight + gesture.cropY - cropY; }
            if (gesture.edge === "bottom") cropHeight = Math.max(min, Math.min(1 - gesture.cropY, gesture.cropHeight + dy * gesture.cropHeight));
            onUpdateImage?.(image.id, { cropX, cropY, cropWidth, cropHeight });
          } else if (gesture.mode === "resize" && gesture.corner) {
            const pageRect = canvasWrapRef.current?.getBoundingClientRect();
            if (!pageRect || !pageDimensions.width || !pageDimensions.height) return;
            const deltaX = (event.clientX - gesture.startX) * pageDimensions.width / pageRect.width;
            const deltaY = (event.clientY - gesture.startY) * pageDimensions.height / pageRect.height;
            const sx = gesture.corner.includes("r") ? 1 : -1;
            const sy = gesture.corner.includes("b") ? 1 : -1;
            const projectedDelta = (sx * deltaX * gesture.width + sy * deltaY * gesture.height) / (gesture.width * gesture.width + gesture.height * gesture.height);
            const requestedFactor = 1 + projectedDelta;
            const anchorX = gesture.corner.includes("l") ? gesture.x + gesture.width : gesture.x;
            const anchorY = gesture.corner.includes("b") ? gesture.y + gesture.height : gesture.y;
            const maxWidth = gesture.corner.includes("l") ? anchorX : pageDimensions.width - anchorX;
            const maxHeight = gesture.corner.includes("b") ? anchorY : pageDimensions.height - anchorY;
            const minFactor = Math.max(40 / gesture.width, 40 / gesture.height);
            const maxFactor = Math.max(minFactor, Math.min(maxWidth / gesture.width, maxHeight / gesture.height));
            const factor = Math.max(minFactor, Math.min(maxFactor, requestedFactor));
            const width = gesture.width * factor;
            const height = gesture.height * factor;
            onUpdateImage?.(image.id, {
              width, height,
              x: gesture.corner.includes("l") ? anchorX - width : anchorX,
              y: gesture.corner.includes("b") ? anchorY - height : anchorY,
            });
          }
          return;
        }
        const drag = imageDragRef.current; if (!drag || drag.id !== image.id || !pageDimensions.width) return;
        const pageRect = canvasWrapRef.current?.getBoundingClientRect(); if (!pageRect) return;
        onUpdateImage?.(image.id, { x: Math.max(0, Math.min(pageDimensions.width - image.width, drag.x + (event.clientX - drag.startX) * pageDimensions.width / pageRect.width)), y: Math.max(0, Math.min(pageDimensions.height - image.height, drag.y - (event.clientY - drag.startY) * pageDimensions.height / pageRect.height)) });
      }} onPointerUp={() => { imageDragRef.current = null; imageGestureRef.current = null; }} onPointerCancel={() => { imageDragRef.current = null; imageGestureRef.current = null; }}>
        <div className={`pdf-image-crop-view ${active && cropMode && window.innerWidth <= 700 ? "mobile-crop-zoom" : ""}`}><img src={image.dataUrl} alt="Added to PDF" draggable={false} style={{ filter: filterCss, width: `${100 / image.cropWidth}%`, height: `${100 / image.cropHeight}%`, left: `${-image.cropX / image.cropWidth * 100}%`, top: `${-image.cropY / image.cropHeight * 100}%` }} /></div>
        {active && !locked && cropMode && (["left", "right", "top", "bottom"] as const).map(edge => <div key={edge} className={`pdf-image-handle crop-handle crop-${edge}`} role="slider" aria-label={`Crop ${edge} edge`} onPointerDown={event => { event.stopPropagation(); const parent = event.currentTarget.parentElement; if (!parent) return; saveImageUndo(); imageGestureRef.current = { id: image.id, mode: "crop", edge, startX: event.clientX, startY: event.clientY, cropX: image.cropX, cropY: image.cropY, cropWidth: image.cropWidth, cropHeight: image.cropHeight, x: image.x, y: image.y, width: image.width, height: image.height }; parent.setPointerCapture(event.pointerId); }} />)}
        {active && !locked && !cropMode && (["tl", "tr", "bl", "br"] as const).map(corner => <div key={corner} className={`pdf-image-handle resize-handle resize-${corner}`} role="slider" aria-label="Resize image" onPointerDown={event => { event.stopPropagation(); const parent = event.currentTarget.parentElement; if (!parent) return; saveImageUndo(); imageGestureRef.current = { id: image.id, mode: "resize", corner, startX: event.clientX, startY: event.clientY, cropX: image.cropX, cropY: image.cropY, cropWidth: image.cropWidth, cropHeight: image.cropHeight, x: image.x, y: image.y, width: image.width, height: image.height }; parent.setPointerCapture(event.pointerId); }} />)}
        {active && !locked && <div className="pdf-image-toolbar" onPointerDown={event => event.stopPropagation()}>
          <button title="Decrease image size by 5%" aria-label="Decrease image size" onClick={() => { const centerX = image.x + image.width / 2; const centerY = image.y + image.height / 2; const factor = Math.max(40 / image.width, 40 / image.height, 0.95); const width = image.width * factor; const height = image.height * factor; updateImageWithUndo({ width, height, x: Math.max(0, centerX - width / 2), y: Math.max(0, centerY - height / 2) }); }}>−</button>
          <button title="Increase image size by 5%" aria-label="Increase image size" onClick={() => { const centerX = image.x + image.width / 2; const centerY = image.y + image.height / 2; const maxFactor = Math.min((2 * Math.min(centerX, pageDimensions.width - centerX)) / image.width, (2 * Math.min(centerY, pageDimensions.height - centerY)) / image.height); const factor = Math.min(1.05, maxFactor); if (factor > 1) { const width = image.width * factor; const height = image.height * factor; updateImageWithUndo({ width, height, x: centerX - width / 2, y: centerY - height / 2 }); } }}>＋</button>
          <button title="Rotate left 90°" aria-label="Rotate image left" onClick={async () => {
            const source = new Image(); source.src = image.dataUrl; await source.decode();
            const sx = Math.round(source.naturalWidth * image.cropX), sy = Math.round(source.naturalHeight * image.cropY);
            const sw = Math.max(1, Math.round(source.naturalWidth * image.cropWidth)), sh = Math.max(1, Math.round(source.naturalHeight * image.cropHeight));
            const canvas = document.createElement("canvas"); canvas.width = sh; canvas.height = sw;
            const context = canvas.getContext("2d"); if (!context) return;
            context.translate(canvas.width / 2, canvas.height / 2); context.rotate(-Math.PI / 2);
            context.drawImage(source, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
            const width = image.height, height = image.width;
            const centerX = image.x + image.width / 2, centerY = image.y + image.height / 2;
            updateImageWithUndo({ dataUrl: canvas.toDataURL("image/png"), mimeType: "image/png", cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 1, width, height, x: Math.max(0, Math.min(pageDimensions.width - width, centerX - width / 2)), y: Math.max(0, Math.min(pageDimensions.height - height, centerY - height / 2)) });
          }}>↶</button>
          <button title="Rotate right 90°" aria-label="Rotate image right" onClick={async () => {
            const source = new Image(); source.src = image.dataUrl; await source.decode();
            const sx = Math.round(source.naturalWidth * image.cropX), sy = Math.round(source.naturalHeight * image.cropY);
            const sw = Math.max(1, Math.round(source.naturalWidth * image.cropWidth)), sh = Math.max(1, Math.round(source.naturalHeight * image.cropHeight));
            const canvas = document.createElement("canvas"); canvas.width = sh; canvas.height = sw;
            const context = canvas.getContext("2d"); if (!context) return;
            context.translate(canvas.width / 2, canvas.height / 2); context.rotate(Math.PI / 2);
            context.drawImage(source, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
            const width = image.height, height = image.width;
            const centerX = image.x + image.width / 2, centerY = image.y + image.height / 2;
            updateImageWithUndo({ dataUrl: canvas.toDataURL("image/png"), mimeType: "image/png", cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 1, width, height, x: Math.max(0, Math.min(pageDimensions.width - width, centerX - width / 2)), y: Math.max(0, Math.min(pageDimensions.height - height, centerY - height / 2)) });
          }}>↷</button>
          <button title="Crop mode" aria-label="Toggle crop mode" className={cropMode ? "selected" : ""} onClick={() => setCropMode(value => !value)}>✂</button>
          <select aria-label="Image colour filter" value={image.filter} onChange={e => updateImageWithUndo({ filter: e.target.value as PlacedImage["filter"] })}><option value="none">◉</option><option value="grayscale">Gray</option><option value="bw">B/W</option><option value="sepia">Sepia</option><option value="vivid">Color+</option></select>
          <button title="Done" aria-label="Done" onClick={() => { setCropMode(false); onDoneImage?.(); }}>✓</button><button title="Delete" aria-label="Delete image" onClick={onDeleteImage}>⌫</button>
        </div>}
      </div>;
    })}
    {!thumbnail && pageDimensions.width > 0 && textBoxes.filter((box) => box.pageNumber === pageNumber && box.id !== activeTextBoxId).map((box) => <div key={box.id} className="pdf-placed-text pdf-saved-textbox" style={{ left: `${(box.x / pageDimensions.width) * 100}%`, bottom: `${(box.y / pageDimensions.height) * 100}%`, width: `${(box.width / pageDimensions.width) * 100}%`, height: `${(box.height / pageDimensions.height) * 100}%` }}><div className="pdf-floating-textbox-preview pdf-placed-text-content" onClick={(event) => { event.stopPropagation(); if (!locked) onSelectTextBox?.(box); }} title={locked ? "Exported text" : "Click to edit this text"} style={{ fontFamily: box.fontFamily.startsWith("free:") ? `"${FREE_FONT_OPTIONS.find((font) => font.id === box.fontFamily.slice(5))?.name || "Arial"}", Arial, sans-serif` : box.fontFamily === "TimesRoman" ? "Times New Roman, Times, serif" : box.fontFamily === "Courier" ? "Courier New, Courier, monospace" : "Arial, Helvetica, sans-serif", fontSize: `${box.fontSize * displayScale}px`, color: box.color, fontWeight: box.bold ? 700 : 400, fontStyle: box.italic ? "italic" : "normal", textDecoration: box.underline ? "underline" : "none", cursor: locked ? "default" : "text" }}>{box.text}</div></div>)}
    {!thumbnail && placedAt && pageDimensions.width > 0 && <div className={isTextEditing ? "pdf-floating-textbox" : "pdf-placed-text"} style={{ left: `${(placedAt.x / pageDimensions.width) * 100}%`, bottom: `${(placedAt.y / pageDimensions.height) * 100}%`, width: `${(boxSize.width / pageDimensions.width) * 100}%`, height: `${(boxSize.height / pageDimensions.height) * 100}%` }}>
      {isTextEditing && <div ref={toolbarRef} className="pdf-floating-textbox-bar" role="toolbar" aria-label="Text formatting" style={toolbarPosition ? { position: "fixed", left: `${toolbarPosition.left}px`, top: `${toolbarPosition.top}px`, right: "auto", bottom: "auto" } : undefined}>
        <button type="button" className={isBold ? "format-active" : ""} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onBoldChange?.(!isBold); }} aria-label="Bold" aria-pressed={isBold} title="Bold"><b aria-hidden="true">𝐁</b></button>
        <button type="button" className={isItalic ? "format-active" : ""} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onItalicChange?.(!isItalic); }} aria-label="Italic" aria-pressed={isItalic} title="Italic"><i aria-hidden="true">𝑰</i></button>
        <button type="button" className={isUnderline ? "format-active" : ""} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onUnderlineChange?.(!isUnderline); }} aria-label="Underline" aria-pressed={isUnderline} title="Underline"><u aria-hidden="true">U̲</u></button>
        <label className="pdf-font-family-control" title="Font family"><span className="pdf-font-symbol" aria-hidden="true">Aa</span><select aria-label="Font family" value={fontFamily} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => { event.stopPropagation(); onFontFamilyChange?.(event.target.value); }}><option value="Helvetica">Arial / Helvetica</option><option value="TimesRoman">Times New Roman</option><option value="Courier">Courier New</option><optgroup label="Free fonts · Google Fonts">{FREE_FONT_OPTIONS.map((font) => <option key={font.id} value={`free:${font.id}`}>{font.name} · {font.category}</option>)}</optgroup><optgroup label="Fonts detected in this PDF">{detectedFonts.map((font) => <option key={font.id} value={`pdf:${font.id}`}>{font.name}{font.fontData ? " · embedded" : " · name only"}</option>)}</optgroup></select></label>
        <div className="pdf-font-size-control" aria-label="Font size">
          <button type="button" className="font-size-step" aria-label="Decrease font size" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onTextSizeChange?.(Math.max(6, placedTextSize - 1)); }}>−</button>
          <input aria-label="Font size in points" type="number" inputMode="numeric" step="1" min="6" max="96" value={placedTextSize} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => onTextSizeChange?.(Math.min(96, Math.max(6, Number(event.target.value) || 6)))} />
          <button type="button" className="font-size-step" aria-label="Increase font size" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onTextSizeChange?.(Math.min(96, placedTextSize + 1)); }}>+</button>
        </div>
        <label className="pdf-color-control" title="Text colour" aria-label="Text colour"><span aria-hidden="true">◉</span><input aria-label="Text colour" type="color" value={placedTextColor} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => onTextColorChange?.(event.target.value)} /></label>
        <span className="pdf-floating-drag-handle" onPointerDown={(event) => { event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { x: placedAt.x, y: placedAt.y, startX: event.clientX, startY: event.clientY, mode: "move" }; }} title="Drag to move" role="button" aria-label="Move text">⠿</span>
        <button type="button" className="format-done" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDoneEditing?.(); }} aria-label="Done" title="Done">✓</button>
        <button type="button" className="format-delete" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDeleteText?.(); }} aria-label="Delete text" title="Delete">⌫</button>
      </div>}
      {isTextEditing ? <textarea className="pdf-floating-textbox-input" value={placedText || ""} onChange={(event) => onTextChange?.(event.target.value)} placeholder="Type here…" style={{ fontFamily: fontFamily.startsWith("free:") ? `"${FREE_FONT_OPTIONS.find((font) => font.id === fontFamily.slice(5))?.name || "Arial"}", Arial, sans-serif` : fontFamily === "TimesRoman" ? "Times New Roman, Times, serif" : fontFamily === "Courier" ? "Courier New, Courier, monospace" : "Arial, Helvetica, sans-serif", fontSize: `${window.innerWidth <= 700 ? 16 : renderedTextSize}px`, width: window.innerWidth <= 700 ? `${100 / mobileTextScale}%` : "100%", height: window.innerWidth <= 700 ? `${100 / mobileTextScale}%` : "100%", transform: window.innerWidth <= 700 ? `scale(${mobileTextScale})` : "none", transformOrigin: "top left", color: placedTextColor, WebkitTextFillColor: placedTextColor, fontWeight: isBold ? 700 : 400, fontStyle: isItalic ? "italic" : "normal", textDecoration: isUnderline ? "underline" : "none" }} aria-label="Text box content" /> : <div className="pdf-floating-textbox-preview pdf-placed-text-content" onClick={(event) => { event.stopPropagation(); onEditText?.(); }} title="Click to edit this text" style={{ fontFamily: fontFamily.startsWith("free:") ? `"${FREE_FONT_OPTIONS.find((font) => font.id === fontFamily.slice(5))?.name || "Arial"}", Arial, sans-serif` : fontFamily === "TimesRoman" ? "Times New Roman, Times, serif" : fontFamily === "Courier" ? "Courier New, Courier, monospace" : "Arial, Helvetica, sans-serif", fontSize: `${placedTextSize * displayScale}px`, color: placedTextColor, fontWeight: isBold ? 700 : 400, fontStyle: isItalic ? "italic" : "normal", textDecoration: isUnderline ? "underline" : "none" }}>{placedText}</div>}
      {isTextEditing && <div className="pdf-floating-resize" onPointerDown={(event) => { event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { x: boxSize.width, y: boxSize.height, startX: event.clientX, startY: event.clientY, mode: "resize" }; }} />}
    </div>}
    {error && <span className="pdf-render-error">{error}</span>}
  </div>;
}

export default function PdfViewer({ images, activeImageId, onSelectImage, onUpdateImage, onDoneImage, onDeleteImage, onBeforeImageChange, textBoxes, activeTextBoxId, onSelectTextBox, locked, pdfData, onPageCount, onTextItems, searchHighlights, selectableTextItems, selectedPdfTextId, onSelectPdfText, onEditPdfText, onFontAnalysis, detectedFonts, fontFamily, onFontFamilyChange, pageNumber, scale, onPlaceText, onResizeText, onTextChange, onTextSizeChange, onTextColorChange, onBoldChange, onItalicChange, onUnderlineChange, onDoneEditing, onDeleteText, onEditText, placedText, placedAt, boxSize, placedTextSize, placedTextColor, isBold, isItalic, isUnderline, isTextEditing }: Props) {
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
        onFontAnalysis([]);
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(pdfData) });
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
  }, [pdfData, onPageCount, onTextItems, onFontAnalysis]);


  useEffect(() => {
    let cancelled = false;
    async function scanDocumentFonts() {
      if (!pdf) return;
      const fonts = new Map<string, { name: string; count: number; pages: Set<number>; fontData?: Uint8Array }>();
      try {
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNo);
          const content = await page.getTextContent();
          const styles = content.styles as Record<string, { fontFamily?: string }>;
          for (const item of content.items) {
            if (!("str" in item) || !item.str.trim()) continue;
            const rawName = styles[item.fontName]?.fontFamily?.trim() || item.fontName;
            const name = rawName.replace(/^[A-Z]{6}\+/, "").replace(/[-_]/g, " ").trim() || "Unknown PDF font";
            const fontKey = name.toLocaleLowerCase().replace(/\s+/g, " ").trim();
            const embeddedData: Uint8Array | undefined = undefined;
            const entry = fonts.get(fontKey) || { name, count: 0, pages: new Set<number>(), fontData: embeddedData };
            if (!entry.fontData && embeddedData) entry.fontData = embeddedData;
            entry.count += 1;
            entry.pages.add(pageNo);
            fonts.set(fontKey, entry);
          }
        }
        if (!cancelled) onFontAnalysis(Array.from(fonts, ([id, value]) => ({ id, name: value.name, count: value.count, pages: Array.from(value.pages).sort((a, b) => a - b), fontData: value.fontData })).sort((a, b) => b.count - a.count));
      } catch {
        if (!cancelled) onFontAnalysis([]);
      }
    }
    void scanDocumentFonts();
    return () => { cancelled = true; };
  }, [pdf, onFontAnalysis]);

  useEffect(() => {
    let cancelled = false;
    async function extractText() {
      if (!pdf) return;
      try {
        const extracted: ExtractedTextItem[] = [];
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
          const page = await pdf.getPage(pageNo);
          const content = await page.getTextContent();
          if (cancelled) return;
          content.items.forEach((item, index) => {
            if (!("str" in item) || !item.str.trim()) return;
            const transform = item.transform;
            const itemWidth = Number(item.width.toFixed(2));
            const style = content.styles[item.fontName];
            const fontFamily = style?.fontFamily || "sans-serif";
            const fontSize = Math.max(1, Math.hypot(transform[0], transform[1]) || item.height);
            const measureCanvas = document.createElement("canvas");
            const measureContext = measureCanvas.getContext("2d");
            let charOffsets: number[] | undefined;
            let letterSpacing = 0;
            if (measureContext && item.str.length <= 500) {
              measureContext.font = `${fontSize}px "${fontFamily.replace(/["']/g, "")}"`;
              measureContext.fontKerning = "none";
              const measuredWidth = measureContext.measureText(item.str).width;
              if (measuredWidth > 0) {
                const widthDifference = itemWidth - measuredWidth;
                const spacing = item.str.length > 1 ? widthDifference / (item.str.length - 1) : 0;
                // Keep browser text selection close to the PDF's actual glyph spacing
                // without introducing visibly exaggerated gaps for fallback fonts.
                letterSpacing = Math.abs(spacing) <= fontSize * 0.2 ? spacing : 0;
                const factor = itemWidth / measuredWidth;
                charOffsets = [0];
                for (let charIndex = 1; charIndex <= item.str.length; charIndex++) {
                  charOffsets.push(measureContext.measureText(item.str.slice(0, charIndex)).width * factor);
                }
              }
            }
            extracted.push({
              id: `${pageNo}-${index}`,
              pageNumber: pageNo,
              text: item.str,
              x: Number(transform[4].toFixed(2)),
              y: Number(transform[5].toFixed(2)),
              width: itemWidth,
              height: Number(item.height.toFixed(2)),
              fontName: item.fontName,
              fontFamily,
              fontSize: Number(fontSize.toFixed(2)),
              letterSpacing: Number(letterSpacing.toFixed(3)),
              charOffsets
            });
          });
        }
        if (!cancelled) onTextItems(extracted);
      } catch {
        if (!cancelled) onTextItems([]);
      }
    }
    void extractText();
    return () => { cancelled = true; };
  }, [pdf, onTextItems]);

  if (loading) return <div className="pdf-state">Loading PDF pages…</div>;
  if (error) return <div className="pdf-state pdf-state-error"><strong>Could not render this PDF</strong><span>{error}</span><small>Try another PDF or check that the file is not damaged or password-protected.</small></div>;
  if (!pdf) return null;
  return <PdfCanvas pdf={pdf} searchHighlights={searchHighlights} selectableTextItems={selectableTextItems} selectedPdfTextId={selectedPdfTextId} onSelectPdfText={onSelectPdfText} onEditPdfText={onEditPdfText} onBeforeImageChange={onBeforeImageChange} images={images} activeImageId={activeImageId} onSelectImage={onSelectImage} onUpdateImage={onUpdateImage} onDoneImage={onDoneImage} onDeleteImage={onDeleteImage} textBoxes={textBoxes} activeTextBoxId={activeTextBoxId} onSelectTextBox={onSelectTextBox} locked={locked} pageNumber={pageNumber} scale={scale} onPlaceText={onPlaceText} onResizeText={onResizeText} onTextChange={onTextChange} onTextSizeChange={onTextSizeChange} onTextColorChange={onTextColorChange} fontFamily={fontFamily} onFontFamilyChange={onFontFamilyChange} detectedFonts={detectedFonts} onBoldChange={onBoldChange} onItalicChange={onItalicChange} onUnderlineChange={onUnderlineChange} onDoneEditing={onDoneEditing} onDeleteText={onDeleteText} onEditText={onEditText} placedText={placedText} placedAt={placedAt} boxSize={boxSize} placedTextSize={placedTextSize} placedTextColor={placedTextColor} isBold={isBold} isItalic={isItalic} isUnderline={isUnderline} isTextEditing={isTextEditing} />;
}

export function PdfThumbnail({ pdf, pageNumber, active, onClick }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onClick: () => void;
}) {
  const hostRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || visible) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "320px 0px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, [visible]);
  return <button ref={hostRef} className={`pdf-thumbnail ${active ? "active" : ""}`} onClick={onClick}>
    {visible ? <PdfCanvas pdf={pdf} pageNumber={pageNumber} scale={1} thumbnail /> : <span className="pdf-thumbnail-placeholder" aria-hidden="true" />}
    <span>{pageNumber}</span>
  </button>;
}

export function PageOrganizer({ pdfData, pageCount, currentPage, onClose, onGoToPage, onReorder, onRotate, onDuplicate, onDelete }: {
  pdfData: Uint8Array; pageCount: number; currentPage: number; onClose: () => void;
  onGoToPage: (page: number) => void; onReorder: (order: number[]) => void;
  onRotate: (pages: number[]) => void; onDuplicate: (pages: number[]) => void; onDelete: (pages: number[]) => void;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<number[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [dragged, setDragged] = useState<number | null>(null);
  const draggedRef = useRef<number | null>(null);
  const orderRef = useRef<number[]>([]);
  const selectedRef = useRef<number[]>([]);
  const setDrag = (value: number | null) => { draggedRef.current = value; setDragged(value); };
  useEffect(() => {
    let cancelled = false; let task: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        task = pdfjs.getDocument({ data: new Uint8Array(pdfData) });
        const doc = await task.promise; if (!cancelled) { setPdf(doc); const initialOrder = Array.from({ length: doc.numPages }, (_, i) => i + 1); orderRef.current = initialOrder; setOrder(initialOrder); } else await doc.destroy();
      } catch { if (!cancelled) setPdf(null); }
    }
    void load(); return () => { cancelled = true; if (task) void task.destroy(); };
  }, [pdfData]);
  const toggle = (n: number) => setSelected(items => { const next = items.includes(n) ? items.filter(x => x !== n) : [...items, n]; selectedRef.current = next; return next; });
  const setSelection = (items: number[]) => { selectedRef.current = items; setSelected(items); };
  const move = (target: number, after = false) => {
    const active = draggedRef.current;
    const currentOrder = orderRef.current;
    if (active === null) return;
    const chosen = selectedRef.current;
    const moving = currentOrder.filter(n => (chosen.includes(active) ? chosen : [active]).includes(n));
    if (!moving.length || moving.includes(target)) return;
    const next = currentOrder.filter(n => !moving.includes(n));
    const targetIndex = next.indexOf(target);
    if (targetIndex < 0) return;
    next.splice(targetIndex + (after ? 1 : 0), 0, ...moving);
    if (next.some((n, index) => n !== currentOrder[index])) { orderRef.current = next; setOrder(next); }
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" || draggedRef.current === null) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-page-number]");
    if (!hit) return;
    const target = Number(hit.dataset.pageNumber);
    if (!target || target === draggedRef.current) return;
    const rect = hit.getBoundingClientRect();
    const after = view === "grid" ? event.clientX > rect.left + rect.width / 2 : event.clientY > rect.top + rect.height / 2;
    move(target, after);
    const scroller = hit.closest<HTMLElement>(".page-organizer-pages");
    if (scroller) { const bounds = scroller.getBoundingClientRect(); if (event.clientY < bounds.top + 56) scroller.scrollTop -= 14; else if (event.clientY > bounds.bottom - 56) scroller.scrollTop += 14; }
  };
    const applyOrder = () => { onReorder(order); onClose(); };
  const pages = order.length ? order : Array.from({ length: pageCount }, (_, i) => i + 1);
  return <div className="page-organizer-backdrop" onClick={onClose}>
    <section className="page-organizer" role="dialog" aria-modal="true" aria-label="Organize PDF pages" onClick={e => e.stopPropagation()}>
      <header className="page-organizer-header"><div><h2>Organize Pages</h2><span>{pageCount} pages · {selected.length} selected</span></div><button onClick={onClose} aria-label="Close organizer">✕</button></header>
      <div className="page-organizer-actions">
        <div className="page-organizer-views"><button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}>▦ Grid</button><button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>☷ List</button></div>
        <button onClick={() => setSelection(selected.length === pages.length ? [] : [...pages])}>{selected.length === pages.length ? "Clear selection" : "Select all"}</button>
        <button disabled={!selected.length} onClick={() => onRotate(selected)}>↻ Rotate</button>
        <button disabled={!selected.length} onClick={() => onDuplicate(selected)}>▣ Duplicate</button>
        <button disabled={!selected.length || selected.length >= pageCount} onClick={() => onDelete(selected)}>⌫ Delete</button>
      </div>
      <p className="page-organizer-hint">Drag pages to reorder. Select multiple pages using the checkboxes.</p>
      <div className={`page-organizer-pages ${view}`}>
        {pages.map((n, index) => <article key={`${n}-${index}`} data-page-number={n} className={`page-organizer-card ${selected.includes(n) ? "selected" : ""} ${currentPage === n ? "current" : ""} ${dragged === n ? "dragging" : ""}`} draggable onDragStart={() => { setDrag(n); if (!selected.includes(n)) { selectedRef.current = [n]; setSelected([n]); } }} onDragOver={e => e.preventDefault()} onDrop={(e) => { const rect = e.currentTarget.getBoundingClientRect(); const after = view === "grid" ? e.clientX > rect.left + rect.width / 2 : e.clientY > rect.top + rect.height / 2; move(n, after); setDrag(null); }} onClick={() => toggle(n)}>
          <button type="button" className="page-organizer-drag-handle" aria-label={`Drag page ${n}`} title="Drag to move" onClick={e => e.stopPropagation()} onPointerDown={e => { if (e.pointerType === "mouse") return; e.preventDefault(); e.stopPropagation(); setDrag(n); if (!selectedRef.current.includes(n)) { selectedRef.current = [n]; setSelected([n]); } e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={handlePointerMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>⠿</button>
          <label onClick={e => e.stopPropagation()}><input type="checkbox" checked={selected.includes(n)} onChange={() => toggle(n)} /><span>Page {n}</span></label>
          <div className="page-organizer-preview" title={`Go to page ${n}`}>{pdf ? <PdfThumbnail pdf={pdf} pageNumber={n} active={currentPage === n} onClick={() => onGoToPage(n)} /> : <span className="page-organizer-loading">Loading…</span>}</div>
          <small>Position {index + 1}</small>
        </article>)}
      </div>
      <footer className="page-organizer-footer"><span>Changes are applied when you click Save order.</span><button className="page-organizer-cancel" onClick={onClose}>Cancel</button><button className="page-organizer-save" onClick={applyOrder} disabled={pages.every((n,i) => n === i + 1)}>Save order</button></footer>
    </section>
  </div>;
}
