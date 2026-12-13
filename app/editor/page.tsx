"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Download, FileText, MousePointer2, ZoomIn, ZoomOut, Undo2, Redo2,
  Type, Image as ImageIcon, Search, PenLine, ChevronLeft, ChevronRight, FilePlus, ChevronDown, Trash2, LayoutGrid
} from "lucide-react";
import PdfViewer, { PageOrganizer, FREE_FONT_OPTIONS, type DetectedPdfFont, type ExtractedTextItem, type PlacedTextBox, type PlacedImage } from "@/components/PdfViewer";
import fontkit from "@pdf-lib/fontkit";
import { loadCurrentPdf } from "@/lib/pdf-storage";
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont } from "pdf-lib";
import "./editor.css";

type DetectedTextStyle = { weight: "regular" | "medium" | "semibold" | "bold"; italic: boolean };

function detectPdfFontStyle(fontName: string): DetectedTextStyle {
  const name = fontName.toLowerCase().replace(/[,_]+/g, "-");
  let weight: DetectedTextStyle["weight"] = "regular";
  if (/semi[- ]?bold|demi[- ]?bold|\b600\b/.test(name)) weight = "semibold";
  else if (/\bmedium\b|\b500\b/.test(name)) weight = "medium";
  else if (/bold|heavy|black|extra[- ]?bold|\b700\b|\b800\b|\b900\b/.test(name)) weight = "bold";
  return { weight, italic: /italic|oblique|slanted/.test(name) };
}

export default function EditorPage() {
  const router = useRouter();
  const [fileName, setFileName] = useState("No document selected");
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [ready, setReady] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1);
  const [newText, setNewText] = useState("");
  const [textBoxes, setTextBoxes] = useState<PlacedTextBox[]>([]);
  const [images, setImages] = useState<PlacedImage[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [activeTextBoxId, setActiveTextBoxId] = useState<string | null>(null);
  const [isExported, setIsExported] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [showAddPageMenu, setShowAddPageMenu] = useState(false);
  const [showPageOrganizer, setShowPageOrganizer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResultIndex, setSearchResultIndex] = useState(0);
  const [extractedTextItems, setExtractedTextItems] = useState<ExtractedTextItem[]>([]);
  const [selectedPdfText, setSelectedPdfText] = useState<ExtractedTextItem | null>(null);
  const [showPdfTextEditor, setShowPdfTextEditor] = useState(false);
  const [pdfTextDraft, setPdfTextDraft] = useState("");
  const [pdfTextEditRange, setPdfTextEditRange] = useState<{ start: number; end: number } | null>(null);
  const pdfTextAreaRef = useRef<HTMLTextAreaElement>(null);
  const [pdfTextRangeDraft, setPdfTextRangeDraft] = useState("");
  const [pdfTextEditMode, setPdfTextEditMode] = useState<"full" | "selection">("full");
  const [isApplyingPdfText, setIsApplyingPdfText] = useState(false);
  const [pdfTextEditError, setPdfTextEditError] = useState("");
  const [pdfTextColor, setPdfTextColor] = useState("#000000");
  const [pdfTextAlignment, setPdfTextAlignment] = useState<"left" | "center" | "right">("left");
  const [pdfTextFontId, setPdfTextFontId] = useState("noto-sans-math");
  const [pdfTextWeight, setPdfTextWeight] = useState<"regular" | "medium" | "semibold" | "bold">("regular");
  const [pdfTextItalic, setPdfTextItalic] = useState(false);
  const historyRef = useRef<Array<{ textBoxes: PlacedTextBox[]; images: PlacedImage[]; pdfBytes: Uint8Array; pageCount: number }>>([]);
  const futureRef = useRef<Array<{ textBoxes: PlacedTextBox[]; images: PlacedImage[]; pdfBytes: Uint8Array; pageCount: number }>>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [placedAt, setPlacedAt] = useState<{ x: number; y: number } | null>(null);
  const [boxSize, setBoxSize] = useState({ width: 220, height: 64 });
  const [fontSize, setFontSize] = useState(12);
  const [textColor, setTextColor] = useState("#222222");
  const [isTextEditing, setIsTextEditing] = useState(true);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [fontFamily, setFontFamily] = useState("Helvetica");
  const [detectedFonts, setDetectedFonts] = useState<DetectedPdfFont[]>([]);
  const captureSnapshot = useCallback(() => {
    const currentBoxes = [...textBoxes];
    if (placedAt && activeTextBoxId) {
      const draft: PlacedTextBox = { id: activeTextBoxId, pageNumber, text: newText, x: placedAt.x, y: placedAt.y, width: boxSize.width, height: boxSize.height, fontSize, color: textColor, bold: isBold, italic: isItalic, underline: isUnderline, fontFamily };
      return { textBoxes: [...currentBoxes.filter((box) => box.id !== activeTextBoxId), draft], images: [...images], pdfBytes: pdfBytes || new Uint8Array(), pageCount };
    }
    return { textBoxes: currentBoxes, images: [...images], pdfBytes: new Uint8Array(pdfBytes || []), pageCount };
  }, [textBoxes, images, pdfBytes, pageCount, placedAt, activeTextBoxId, pageNumber, newText, boxSize, fontSize, textColor, isBold, isItalic, isUnderline, fontFamily]);
  const pushHistory = useCallback(() => {
    if (isExported) return;
    historyRef.current.push(captureSnapshot());
    if (historyRef.current.length > 100) historyRef.current.shift();
    futureRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }, [captureSnapshot, isExported]);
  const restoreSnapshot = useCallback((snapshot: { textBoxes: PlacedTextBox[]; images: PlacedImage[]; pdfBytes: Uint8Array; pageCount: number }) => {
    setTextBoxes(snapshot.textBoxes);
    setImages(snapshot.images);
    setPdfBytes(new Uint8Array(snapshot.pdfBytes));
    setPageCount(snapshot.pageCount);
    setPageNumber((current) => Math.min(current, snapshot.pageCount));
    setPlacedAt(null); setActiveTextBoxId(null); setNewText("");
    setIsTextEditing(false); setActiveImageId(null);
  }, []);
  const undo = useCallback(() => {
    if (isExported || !historyRef.current.length) return;
    futureRef.current.push(captureSnapshot());
    const previous = historyRef.current.pop();
    if (previous) restoreSnapshot(previous);
    setCanUndo(historyRef.current.length > 0);
    setCanRedo(true);
  }, [isExported, captureSnapshot, restoreSnapshot]);
  const redo = useCallback(() => {
    if (isExported || !futureRef.current.length) return;
    historyRef.current.push(captureSnapshot());
    const next = futureRef.current.pop();
    if (next) restoreSnapshot(next);
    setCanUndo(historyRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, [isExported, captureSnapshot, restoreSnapshot]);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      else if (event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);
  const handlePlaceText = useCallback((point: { x: number; y: number }) => { if (!isExported) setPlacedAt(point); }, [isExported]);
  const handleResizeText = useCallback((size: { width: number; height: number }) => { if (!isExported) setBoxSize(size); }, [isExported]);
  const finishTextEditing = useCallback(() => {
    if (placedAt && activeTextBoxId) {
      const saved: PlacedTextBox = { id: activeTextBoxId, pageNumber, text: newText, x: placedAt.x, y: placedAt.y, width: boxSize.width, height: boxSize.height, fontSize, color: textColor, bold: isBold, italic: isItalic, underline: isUnderline, fontFamily };
      setTextBoxes((current) => [...current.filter((box) => box.id !== activeTextBoxId), saved]);
    }
    setPlacedAt(null);
    setIsTextEditing(false);
    setActiveTextBoxId(null);
  }, [placedAt, activeTextBoxId, pageNumber, newText, boxSize, fontSize, textColor, isBold, isItalic, isUnderline, fontFamily]);
  const addImageFile = useCallback(async (file: File) => {
    if (isExported || !file.type.startsWith("image/")) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setNotice("Please choose a PNG, JPG or WebP image."); return; }
    const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Could not read this image.")); reader.readAsDataURL(file); });
    const probe = new Image(); probe.src = dataUrl; await probe.decode();
    const ratio = Math.min(1, 220 / probe.naturalWidth);
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `image-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if (placedAt) finishTextEditing();
    pushHistory();
    setImages(current => [...current, { id, pageNumber, dataUrl, mimeType: file.type, x: 72, y: 500, width: probe.naturalWidth * ratio, height: probe.naturalHeight * ratio, cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 1, filter: "none" }]);
    setActiveImageId(id); setPlacedAt(null); setActiveTextBoxId(null); setIsTextEditing(false);
  }, [isExported, pageNumber, placedAt, finishTextEditing, pushHistory]);
  const updateImage = useCallback((id: string, patch: Partial<PlacedImage>) => { if (!isExported) setImages(current => current.map(item => item.id === id ? { ...item, ...patch } : item)); }, [isExported]);
  const deleteImage = useCallback(() => { if (!isExported && activeImageId) { pushHistory(); setImages(current => current.filter(item => item.id !== activeImageId)); } setActiveImageId(null); }, [isExported, activeImageId, pushHistory]);
  const createTextBox = useCallback(() => {
    if (isExported) return;
    if (placedAt) finishTextEditing();
    pushHistory();
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `textbox-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setActiveImageId(null); setActiveTextBoxId(id); setPlacedAt({ x: 72, y: 640 }); setNewText("");
    setBoxSize({ width: 220, height: 64 }); setFontSize(12); setTextColor("#222222");
    setIsBold(false); setIsItalic(false); setIsUnderline(false); setFontFamily("Helvetica"); setIsTextEditing(true);
  }, [isExported, placedAt, finishTextEditing, pushHistory]);
  const selectTextBox = useCallback((box: PlacedTextBox) => {
    if (isExported) return;
    pushHistory();
    setActiveImageId(null); setActiveTextBoxId(box.id); setPlacedAt({ x: box.x, y: box.y }); setNewText(box.text);
    setBoxSize({ width: box.width, height: box.height }); setFontSize(box.fontSize); setTextColor(box.color);
    setIsBold(box.bold); setIsItalic(box.italic); setIsUnderline(box.underline); setFontFamily(box.fontFamily);
    setPageNumber(box.pageNumber); setIsTextEditing(true);
  }, [isExported, pushHistory]);
  const deleteTextBox = useCallback(() => {
    if (isExported) return;
    if (activeTextBoxId) setTextBoxes((current) => current.filter((box) => box.id !== activeTextBoxId));
    setPlacedAt(null); setNewText(""); setIsTextEditing(false); setActiveTextBoxId(null);
  }, [isExported, activeTextBoxId]);
  const addBlankPage = useCallback(async (placement: "before" | "after" | "end") => {
    if (isExported || !pdfBytes) return;
    try {
      if (placedAt) finishTextEditing();
      const pdfDoc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const currentIndex = Math.max(0, Math.min(pageNumber - 1, pdfDoc.getPageCount() - 1));
      const insertIndex = placement === "before" ? currentIndex : placement === "after" ? currentIndex + 1 : pdfDoc.getPageCount();
      const referencePage = pdfDoc.getPage(placement === "end" ? pdfDoc.getPageCount() - 1 : currentIndex);
      const { width, height } = referencePage.getSize();
      pushHistory();
      pdfDoc.insertPage(insertIndex, [width, height]);
      const saved = await pdfDoc.save();
      const nextBytes = new Uint8Array(saved);
      setPdfBytes(nextBytes);
      setPageCount(pdfDoc.getPageCount());
      setPageNumber(insertIndex + 1);
      setTextBoxes(current => current.map(box => box.pageNumber >= insertIndex + 1 ? { ...box, pageNumber: box.pageNumber + 1 } : box));
      setImages(current => current.map(item => item.pageNumber >= insertIndex + 1 ? { ...item, pageNumber: item.pageNumber + 1 } : item));
      setActiveImageId(null);
      setPlacedAt(null);
      setActiveTextBoxId(null);
      setIsTextEditing(false);
      setShowAddPageMenu(false);
      setNotice("Blank page added.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not add a blank page.");
    }
  }, [isExported, pdfBytes, placedAt, finishTextEditing, pageNumber, pushHistory]);
  const deleteCurrentPage = useCallback(async () => {
    if (isExported || !pdfBytes || pageCount <= 1) return;
    if (!window.confirm(`Delete page ${pageNumber}? This will remove the page and its added text/images.`)) return;
    try {
      const snapshot = captureSnapshot();
      const pdfDoc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const removedIndex = pageNumber - 1;
      if (pdfDoc.getPageCount() <= 1) return;
      pushHistory();
      pdfDoc.removePage(removedIndex);
      const saved = await pdfDoc.save();
      setPdfBytes(new Uint8Array(saved));
      setPageCount(pdfDoc.getPageCount());
      setTextBoxes(snapshot.textBoxes
        .filter(box => box.pageNumber !== pageNumber)
        .map(box => box.pageNumber > pageNumber ? { ...box, pageNumber: box.pageNumber - 1 } : box));
      setImages(snapshot.images
        .filter(item => item.pageNumber !== pageNumber)
        .map(item => item.pageNumber > pageNumber ? { ...item, pageNumber: item.pageNumber - 1 } : item));
      setPageNumber(Math.min(pageNumber, pdfDoc.getPageCount()));
      setPlacedAt(null); setActiveTextBoxId(null); setNewText("");
      setIsTextEditing(false); setActiveImageId(null);
      setNotice(`Page ${pageNumber} deleted.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not delete this page.");
    }
  }, [isExported, pdfBytes, pageCount, pageNumber, captureSnapshot, pushHistory]);
  const applyPageSequence = useCallback(async (sequence: Array<{ source: number; duplicate?: boolean }>) => {
    if (isExported || !pdfBytes || !sequence.length) return;
    try {
      const sourceDoc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const outputDoc = await PDFDocument.create();
      const copied = await outputDoc.copyPages(sourceDoc, sequence.map(item => item.source - 1));
      copied.forEach(page => outputDoc.addPage(page));
      pushHistory();
      const saved = await outputDoc.save();
      const nextBoxes: PlacedTextBox[] = [];
      const nextImages: PlacedImage[] = [];
      sequence.forEach((entry, index) => {
        const newPage = index + 1;
        textBoxes.filter(box => box.pageNumber === entry.source).forEach(box => nextBoxes.push({ ...box, id: entry.duplicate ? `${box.id}-copy-${newPage}` : box.id, pageNumber: newPage }));
        images.filter(item => item.pageNumber === entry.source).forEach(item => nextImages.push({ ...item, id: entry.duplicate ? `${item.id}-copy-${newPage}` : item.id, pageNumber: newPage }));
      });
      setPdfBytes(new Uint8Array(saved)); setPageCount(sequence.length);
      setTextBoxes(nextBoxes); setImages(nextImages);
      setPageNumber(Math.min(pageNumber, sequence.length));
      setPlacedAt(null); setActiveTextBoxId(null); setActiveImageId(null); setIsTextEditing(false);
      setNotice("Page order updated.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update page order."); }
  }, [isExported, pdfBytes, pushHistory, textBoxes, images, pageNumber]);
  const reorderPages = useCallback((order: number[]) => {
    void applyPageSequence(order.map(source => ({ source })));
  }, [applyPageSequence]);
  const duplicatePages = useCallback((selected: number[]) => {
    const chosen = new Set(selected);
    const sequence: Array<{ source: number; duplicate?: boolean }> = [];
    for (let n = 1; n <= pageCount; n++) { sequence.push({ source: n }); if (chosen.has(n)) sequence.push({ source: n, duplicate: true }); }
    void applyPageSequence(sequence);
  }, [pageCount, applyPageSequence]);
  const deletePages = useCallback((selected: number[]) => {
    const chosen = new Set(selected);
    const remaining = Array.from({ length: pageCount }, (_, index) => index + 1).filter(n => !chosen.has(n));
    if (!remaining.length) { setNotice("At least one page must remain in the PDF."); return; }
    if (!window.confirm(`Delete ${selected.length} selected page(s)? Added text and images on those pages will also be removed.`)) return;
    void applyPageSequence(remaining.map(source => ({ source })));
  }, [pageCount, applyPageSequence]);
  const rotatePages = useCallback(async (selected: number[]) => {
    if (isExported || !pdfBytes || !selected.length) return;
    try {
      const doc = await PDFDocument.load(new Uint8Array(pdfBytes));
      selected.forEach(n => { const page = doc.getPage(n - 1); page.setRotation(degrees((page.getRotation().angle + 90) % 360)); });
      pushHistory(); const saved = await doc.save(); setPdfBytes(new Uint8Array(saved)); setNotice("Selected pages rotated.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not rotate selected pages."); }
  }, [isExported, pdfBytes, pushHistory]);
  const handlePageCount = useCallback((count: number) => setPageCount(count), []);
  const handleTextItems = useCallback((items: ExtractedTextItem[]) => { setExtractedTextItems(items); setSelectedPdfText(null); }, []);
  const handleSelectPdfText = useCallback((item: ExtractedTextItem, selection?: { start: number; end: number }) => {
    if (isExported) return;
    const hasWordSelection = !!selection && selection.start >= 0 && selection.end > selection.start && selection.end <= item.text.length;
    const selectedText = hasWordSelection ? item.text.slice(selection.start, selection.end) : item.text;
    setSelectedPdfText(item);
    setActiveImageId(null);
    setPdfTextDraft(selectedText);
    setPdfTextEditRange(hasWordSelection ? selection : null);
    setPdfTextRangeDraft(hasWordSelection ? selectedText : "");
    setPdfTextEditMode(hasWordSelection ? "selection" : "full");
    setPdfTextColor("#000000");
    setPdfTextAlignment("left");
    const rawSourceFont = item.fontName || item.fontFamily || "";
    const sourceFont = rawSourceFont.toLowerCase().replace(/[^a-z0-9]/g, "");
    const matchedFont = FREE_FONT_OPTIONS.find(option => {
      const candidate = option.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return sourceFont && (sourceFont === candidate || sourceFont.includes(candidate) || candidate.includes(sourceFont));
    });
    const sourceStyle = detectPdfFontStyle(rawSourceFont);
    const supportsRealStyles = ["lato", "poppins", "fira-sans"].includes(matchedFont?.id || "");
    setPdfTextFontId(matchedFont?.id || "noto-sans-math");
    setPdfTextWeight(supportsRealStyles ? sourceStyle.weight : "regular");
    setPdfTextItalic(supportsRealStyles ? sourceStyle.italic : false);
    setPdfTextEditError("");
    setShowPdfTextEditor(true);
  }, [isExported]);

  const selectWordAtCursor = useCallback(() => {
    const textarea = pdfTextAreaRef.current;
    if (!textarea) return;
    let start = textarea.selectionStart;
    let end = textarea.selectionEnd;
    const value = textarea.value;
    const isWordChar = (char: string) => /[\\p{L}\\p{N}_'’-]/u.test(char);
    if (start === end) {
      if (start < value.length && !isWordChar(value[start]) && start > 0 && isWordChar(value[start - 1])) start -= 1;
      while (start > 0 && isWordChar(value[start - 1])) start -= 1;
      while (end < value.length && isWordChar(value[end])) end += 1;
    }
    if (end <= start) return;
    textarea.focus();
    textarea.setSelectionRange(start, end);
    setPdfTextEditRange({ start, end });
  }, []);

  const openPdfTextEditor = useCallback(() => {
    if (selectedPdfText) handleSelectPdfText(selectedPdfText);
  }, [selectedPdfText, handleSelectPdfText]);

  const applyPdfTextEdit = useCallback(async () => {
    if (!selectedPdfText || !pdfBytes || isExported || isApplyingPdfText) return;
    const isRangeEdit = pdfTextEditMode === "selection" && !!pdfTextEditRange;
    const textToDraw = isRangeEdit ? `${pdfTextRangeDraft}${selectedPdfText.text.slice(pdfTextEditRange!.end)}` : pdfTextDraft;
    if (!textToDraw.trim()) {
      setNotice("Text cannot be empty. Use a space if you want to remove the visible text.");
      return;
    }
    setIsApplyingPdfText(true);
    setPdfTextEditError("");
    setNotice("");
    try {
      const doc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const page = doc.getPage(selectedPdfText.pageNumber - 1);
      // Embed the selected replacement font. The source PDF font is not necessarily extractable.
      const selectedFontOption = FREE_FONT_OPTIONS.find(option => option.id === pdfTextFontId);
      const fontVariantFiles: Record<string, Record<string, string>> = {
        lato: {
          regular: "Lato-Regular.ttf", medium: "Lato-Medium.ttf", semibold: "Lato-SemiBold.ttf", bold: "Lato-Bold.ttf",
          italic: "Lato-Italic.ttf", "medium-italic": "Lato-MediumItalic.ttf", "semibold-italic": "Lato-SemiBoldItalic.ttf", "bold-italic": "Lato-BoldItalic.ttf",
        },
        poppins: {
          regular: "Poppins-Regular.ttf", medium: "Poppins-Medium.ttf", semibold: "Poppins-SemiBold.ttf", bold: "Poppins-Bold.ttf",
          italic: "Poppins-Italic.ttf", "medium-italic": "Poppins-MediumItalic.ttf", "semibold-italic": "Poppins-SemiBoldItalic.ttf", "bold-italic": "Poppins-BoldItalic.ttf",
        },
        "fira-sans": {
          regular: "FiraSans-Regular.ttf", medium: "FiraSans-Medium.ttf", semibold: "FiraSans-SemiBold.ttf", bold: "FiraSans-Bold.ttf",
          italic: "FiraSans-Italic.ttf", "medium-italic": "FiraSans-MediumItalic.ttf", "semibold-italic": "FiraSans-SemiBoldItalic.ttf", "bold-italic": "FiraSans-BoldItalic.ttf",
        },
      };
      const selectedVariants = fontVariantFiles[pdfTextFontId];
      const variantKey = pdfTextItalic ? (pdfTextWeight === "regular" ? "italic" : `${pdfTextWeight}-italic`) : pdfTextWeight;
      if (pdfTextWeight !== "regular" || pdfTextItalic) {
        if (!selectedVariants?.[variantKey]) {
          throw new Error("This font family does not have the requested real font variant. Choose Lato, Poppins or Fira Sans for genuine weight and italic styles.");
        }
      }
      const variantFile = selectedVariants?.[variantKey];
      const replacementFontUrl = variantFile
        ? `https://raw.githubusercontent.com/google/fonts/main/ofl/${pdfTextFontId === "fira-sans" ? "firasans" : pdfTextFontId}/${variantFile}`
        : selectedFontOption?.url || "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmath/NotoSansMath-Regular.ttf";
      const fontResponse = await fetch(replacementFontUrl);
      if (!fontResponse.ok) throw new Error("Could not load the selected font. Check your internet connection or choose another font.");
      doc.registerFontkit(fontkit);
      const font = await doc.embedFont(new Uint8Array(await fontResponse.arrayBuffer()), { subset: true });
      const rangeStart = isRangeEdit ? pdfTextEditRange!.start : 0;
      const rangeOffset = selectedPdfText.charOffsets?.[rangeStart] ?? (selectedPdfText.width * rangeStart / Math.max(1, selectedPdfText.text.length));
      const drawX = selectedPdfText.x + rangeOffset;
      const boxX = Math.max(0, drawX - 1);
      const boxY = Math.max(0, selectedPdfText.y - 2);
      const remainingSourceWidth = Math.max(8, selectedPdfText.width - rangeOffset);
      const coverWidth = Math.min(page.getWidth() - boxX, Math.max(remainingSourceWidth + 3, 8));
      const boxHeight = Math.min(page.getHeight() - boxY, Math.max(selectedPdfText.height + 4, 8));
      const availableTextWidth = Math.max(8, page.getWidth() - drawX - 4);
      let replacementSize = Math.max(5, selectedPdfText.fontSize || selectedPdfText.height * 0.82);
      while (replacementSize > 5 && font.widthOfTextAtSize(textToDraw, replacementSize) > availableTextWidth) replacementSize -= 0.25;
      const replacementWidth = font.widthOfTextAtSize(textToDraw, replacementSize);
      if (replacementWidth > availableTextWidth) {
        throw new Error("This replacement is too long to fit on the remaining page width. Please shorten it.");
      }
      pushHistory();
      page.drawRectangle({ x: boxX, y: boxY, width: coverWidth, height: boxHeight, color: rgb(1, 1, 1) });
      const alignmentWidth = Math.min(availableTextWidth, Math.max(coverWidth, replacementWidth));
      const alignmentOffset = pdfTextAlignment === "center" ? (alignmentWidth - replacementWidth) / 2 : pdfTextAlignment === "right" ? alignmentWidth - replacementWidth : 0;
      const hex = pdfTextColor.replace("#", "");
      const textRgb = rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);
      page.drawText(textToDraw, {
        x: (isRangeEdit ? drawX : selectedPdfText.x) + Math.max(0, alignmentOffset),
        y: selectedPdfText.y,
        size: replacementSize,
        font,
        color: textRgb,
        maxWidth: alignmentWidth,
      });
      const saved = await doc.save();
      setPdfBytes(new Uint8Array(saved));
      setSelectedPdfText(null);
      setShowPdfTextEditor(false);
      setNotice("Text replacement applied. Review the page, then export to save it.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not edit this PDF text.";
      setPdfTextEditError(message);
      setNotice(message);
    } finally {
      setIsApplyingPdfText(false);
    }
  }, [selectedPdfText, pdfBytes, isExported, isApplyingPdfText, pdfTextDraft, pdfTextRangeDraft, pdfTextEditRange, pdfTextEditMode, pdfTextColor, pdfTextAlignment, pdfTextFontId, pdfTextWeight, pdfTextItalic, pushHistory]);
  const searchResults = searchQuery.trim()
    ? extractedTextItems.flatMap(item => {
        const query = searchQuery.trim().toLocaleLowerCase();
        const source = item.text.toLocaleLowerCase();
        const matchRanges: { start: number; end: number }[] = [];
        let from = 0;
        while (from <= source.length - query.length) {
          const found = source.indexOf(query, from);
          if (found < 0) break;
          matchRanges.push({ start: found, end: found + query.length });
          from = found + Math.max(1, query.length);
        }
        return matchRanges.length ? [{ ...item, matchRanges }] : [];
      })
    : [];
  const navigateSearchResult = (direction: number) => {
    if (!searchResults.length) return;
    const next = (searchResultIndex + direction + searchResults.length) % searchResults.length;
    setSearchResultIndex(next);
    if (placedAt) finishTextEditing();
    setActiveImageId(null);
    setPageNumber(searchResults[next].pageNumber);
  };
  const handleFontAnalysis = useCallback((fonts: DetectedPdfFont[]) => setDetectedFonts(fonts), []);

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

  async function exportPdf() {
    if (!pdfBytes || isExporting) return;
    setIsExporting(true);
    setNotice("");
    try {
      const pdfDoc = await PDFDocument.load(new Uint8Array(pdfBytes));
      const boxesToExport = [...textBoxes.filter((box) => box.id !== activeTextBoxId)];
      if (placedAt && activeTextBoxId) boxesToExport.push({ id: activeTextBoxId, pageNumber, text: newText, x: placedAt.x, y: placedAt.y, width: boxSize.width, height: boxSize.height, fontSize, color: textColor, bold: isBold, italic: isItalic, underline: isUnderline, fontFamily });
      const fontCache = new Map<string, PDFFont>();
      for (const item of images) {
        const page = pdfDoc.getPage(item.pageNumber - 1);
        const source = new Image(); source.src = item.dataUrl; await source.decode();
        const sx = Math.round(source.naturalWidth * item.cropX), sy = Math.round(source.naturalHeight * item.cropY);
        const sw = Math.max(1, Math.round(source.naturalWidth * item.cropWidth)), sh = Math.max(1, Math.round(source.naturalHeight * item.cropHeight));
        const canvas = document.createElement("canvas"); canvas.width = sw; canvas.height = sh;
        const context = canvas.getContext("2d"); if (!context) throw new Error("Image processing is not supported in this browser.");
        const filters: Record<PlacedImage["filter"], string> = { none: "none", grayscale: "grayscale(1)", bw: "grayscale(1) contrast(2)", sepia: "sepia(1)", vivid: "saturate(1.8)" };
        context.filter = filters[item.filter]; context.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not process image.")), "image/png"));
        const embedded = await pdfDoc.embedPng(new Uint8Array(await blob.arrayBuffer()));
        page.drawImage(embedded, { x: item.x, y: item.y, width: item.width, height: item.height });
      }
      for (const box of boxesToExport) {
        if (!box.text.trim()) continue;
        const page = pdfDoc.getPage(box.pageNumber - 1);
        const fontKey = `${box.fontFamily}|${box.bold}|${box.italic}`;
        let font = fontCache.get(fontKey);
        if (!font) {
          if (box.fontFamily.startsWith("pdf:")) {
            const selected = detectedFonts.find((item) => item.id === box.fontFamily.slice(4));
            if (!selected?.fontData) throw new Error("A detected PDF font has no reusable font file. Choose a font from Free Fonts.");
            pdfDoc.registerFontkit(fontkit); font = await pdfDoc.embedFont(selected.fontData);
          } else if (box.fontFamily.startsWith("free:")) {
            const selected = FREE_FONT_OPTIONS.find((item) => item.id === box.fontFamily.slice(5));
            if (!selected) throw new Error("Please choose a valid font.");
            const response = await fetch(selected.url);
            if (!response.ok) throw new Error(`Could not load ${selected.name}. Check your internet connection and try again.`);
            pdfDoc.registerFontkit(fontkit);
            try { font = await pdfDoc.embedFont(new Uint8Array(await response.arrayBuffer())); }
            catch { throw new Error(`${selected.name} could not be embedded. Please choose another font.`); }
          } else {
            const base = box.fontFamily === "TimesRoman" ? "TimesRoman" : box.fontFamily === "Courier" ? "Courier" : "Helvetica";
            const standard = base === "TimesRoman"
              ? (box.bold && box.italic ? StandardFonts.TimesRomanBoldItalic : box.bold ? StandardFonts.TimesRomanBold : box.italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman)
              : base === "Courier"
                ? (box.bold && box.italic ? StandardFonts.CourierBoldOblique : box.bold ? StandardFonts.CourierBold : box.italic ? StandardFonts.CourierOblique : StandardFonts.Courier)
                : (box.bold && box.italic ? StandardFonts.HelveticaBoldOblique : box.bold ? StandardFonts.HelveticaBold : box.italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica);
            font = await pdfDoc.embedFont(standard);
          }
          fontCache.set(fontKey, font);
        }
        const hex = box.color.replace("#", "");
        const pdfColor = rgb(parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255);
        const text = box.text.trim();
        const textY = box.y + box.height - box.fontSize;
        page.drawText(text, { x: box.x, y: textY, size: box.fontSize, font, color: pdfColor, maxWidth: box.width, lineHeight: box.fontSize * 1.2 });
        if (box.underline && !text.includes("\\n")) {
          const width = Math.min(font.widthOfTextAtSize(text, box.fontSize), box.width);
          page.drawLine({ start: { x: box.x, y: textY - 2 }, end: { x: box.x + width, y: textY - 2 }, thickness: Math.max(0.6, box.fontSize / 16), color: pdfColor });
        }
      }
      const output = await pdfDoc.save();
      const outputBytes = new Uint8Array(output.length);
      outputBytes.set(output);
      const blob = new Blob([outputBytes.buffer], { type: "application/pdf" });
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `${fileName.replace(/\.pdf$/i, "")}-exported.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
      setTextBoxes(boxesToExport);
      setActiveImageId(null);
      setIsExported(true);
      setPlacedAt(null);
      setIsTextEditing(false);
      setActiveTextBoxId(null);
      setNotice("Your PDF has been downloaded. Editing is now locked.");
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

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <button className="icon-button" onClick={() => router.push("/")} aria-label="Back to home"><ArrowLeft size={18} /></button>
        <div className="editor-brand"><span className="brand-mark"><FileText size={17} /></span><b>PDF<span className="brand-accent">Studio</span></b></div>
        <div className="document-name" title={fileName}>{fileName}</div>
        <button className="export-button" onClick={exportPdf} disabled={isExporting || isExported} title={isExported ? "Export completed — editing locked" : "Download the PDF"}><Download size={16} /> {isExporting ? "Exporting…" : "Export"}</button>
      </header>
      <div className="editor-toolbar">
        <button className="tool-active"><MousePointer2 size={16} /> Select</button>
        <button onClick={() => setShowPageOrganizer(true)} disabled={isExported} title="Organize pages"><LayoutGrid size={16} /> Organize Pages</button>
        <button className="tool-active" onClick={createTextBox} disabled={isExported} title="Create a floating text box"><Type size={16} /> Add text</button>
        <button onClick={() => imageInputRef.current?.click()} disabled={isExported} title="Add an image"><ImageIcon size={16} /> Image</button>
        <div className="add-page-control">
          <button className="add-page-button" onClick={() => setShowAddPageMenu(value => !value)} disabled={isExported} aria-expanded={showAddPageMenu} aria-haspopup="menu" title="Add a blank page"><FilePlus size={16} /> Add Page <ChevronDown size={14} /></button>
          {showAddPageMenu && typeof document !== "undefined" && createPortal(
            <div className="add-page-menu-backdrop" onClick={() => setShowAddPageMenu(false)}>
              <div className="add-page-menu" role="menu" aria-label="Blank page placement" onClick={event => event.stopPropagation()}>
                <strong>Insert blank page</strong>
                <button role="menuitem" onClick={() => void addBlankPage("before")}><ChevronLeft size={18} /> Before current page</button>
                <button role="menuitem" onClick={() => void addBlankPage("after")}><ChevronRight size={18} /> After current page</button>
                <button role="menuitem" onClick={() => void addBlankPage("end")}><FilePlus size={18} /> At end of document</button>
                <button className="add-page-cancel" role="menuitem" onClick={() => setShowAddPageMenu(false)}>Cancel</button>
              </div>
            </div>,
            document.body
          )}
        </div>
        <button onClick={undo} disabled={isExported || !canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /> Undo</button>
        <button onClick={redo} disabled={isExported || !canRedo} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={16} /> Redo</button>
        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void addImageFile(file); event.currentTarget.value = ""; }} />
        <button className={searchOpen ? "tool-active" : ""} onClick={() => setSearchOpen(value => !value)} aria-expanded={searchOpen} title="Find text in PDF"><Search size={16} /> Find</button>
        <button disabled title="Coming in the editing milestone"><PenLine size={16} /> Annotate</button>
        <span className="toolbar-spacer" />
        <button onClick={() => changeZoom(-0.1)} aria-label="Zoom out" disabled={scale <= 0.5}><ZoomOut size={16} /></button>
        <span className="zoom-label">{Math.round(scale * 100)}%</span>
        <button onClick={() => changeZoom(0.1)} aria-label="Zoom in" disabled={scale >= 2.5}><ZoomIn size={16} /></button>
      </div>
      {selectedPdfText && !isExported && <div className="pdf-text-selection-panel"><span><strong>Selected PDF text</strong><span className="pdf-text-selection-value">{selectedPdfText.text}</span></span><div className="pdf-text-selection-actions"><button type="button" className="pdf-text-edit-action" onClick={openPdfTextEditor}><PenLine size={14} /> Edit Text</button><button type="button" onClick={() => setSelectedPdfText(null)}>Clear</button></div></div>}
      {showPdfTextEditor && selectedPdfText && typeof document !== "undefined" && createPortal(<div className="pdf-text-edit-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowPdfTextEditor(false); }}><section className="pdf-text-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-text-edit-title"><div className="pdf-text-edit-heading"><div><strong id="pdf-text-edit-title">Edit existing PDF text</strong><small>Page {selectedPdfText.pageNumber}</small></div><button type="button" onClick={() => setShowPdfTextEditor(false)} aria-label="Close editor">×</button></div><div className="pdf-text-source-info" aria-label="Detected original text properties"><div><span>Detected font</span><strong>{selectedPdfText.fontFamily || selectedPdfText.fontName || "Unknown"}</strong></div><div><span>Original size</span><strong>{selectedPdfText.fontSize.toFixed(1)} pt</strong></div><div><span>Detected style</span><strong>{(() => { const style = detectPdfFontStyle(selectedPdfText.fontName || selectedPdfText.fontFamily || ""); return `${style.weight === "regular" ? "Regular" : style.weight[0].toUpperCase() + style.weight.slice(1)}${style.italic ? " Italic" : ""}`; })()}</strong></div></div><div className="pdf-text-style-controls"><label htmlFor="pdf-existing-text-font">Replacement font</label><select id="pdf-existing-text-font" value={pdfTextFontId} onChange={event => setPdfTextFontId(event.target.value)}><option value="noto-sans-math">Noto Sans Math (Unicode)</option>{FREE_FONT_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select><label htmlFor="pdf-existing-text-weight">Weight</label><select id="pdf-existing-text-weight" disabled={!["lato", "poppins", "fira-sans"].includes(pdfTextFontId)} value={pdfTextWeight} onChange={event => setPdfTextWeight(event.target.value as "regular" | "medium" | "semibold" | "bold")}><option value="regular">Regular</option><option value="medium">Medium</option><option value="semibold">SemiBold</option><option value="bold">Bold</option></select><label htmlFor="pdf-existing-text-italic">Italic</label><select id="pdf-existing-text-italic" disabled={!["lato", "poppins", "fira-sans"].includes(pdfTextFontId)} value={pdfTextItalic ? "italic" : "normal"} onChange={event => setPdfTextItalic(event.target.value === "italic")}><option value="normal">Normal</option><option value="italic">Italic</option></select><label htmlFor="pdf-existing-text-color">Replacement colour</label><input id="pdf-existing-text-color" type="color" value={pdfTextColor} onChange={event => setPdfTextColor(event.target.value)} aria-label="Replacement text colour" /><label htmlFor="pdf-existing-text-align">Alignment</label><select id="pdf-existing-text-align" value={pdfTextAlignment} onChange={event => setPdfTextAlignment(event.target.value as "left" | "center" | "right")}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></div><label htmlFor="pdf-existing-text-input">Text (select a word or phrase below to edit only that part)</label><textarea ref={pdfTextAreaRef} id="pdf-existing-text-input" value={pdfTextDraft} onChange={event => { setPdfTextDraft(event.target.value); if (pdfTextEditMode === "selection") setPdfTextRangeDraft(event.target.value); }} onSelect={event => { const start = event.currentTarget.selectionStart; const end = event.currentTarget.selectionEnd; setPdfTextEditRange(end > start ? { start, end } : null); }} rows={4} /><div className="pdf-text-range-tools"><span>{pdfTextEditRange ? `Selected: “${selectedPdfText.text.slice(pdfTextEditRange.start, pdfTextEditRange.end)}”` : "Select a word or phrase in the text box to enable partial editing."}</span><button type="button" className="pdf-select-word-button" onClick={selectWordAtCursor}>Select word at cursor</button><button type="button" onClick={() => { if (!pdfTextEditRange) return; setPdfTextRangeDraft(selectedPdfText.text.slice(pdfTextEditRange.start, pdfTextEditRange.end)); setPdfTextEditMode("selection"); }} disabled={!pdfTextEditRange}>Edit selected part only</button>{pdfTextEditMode === "selection" && <><label htmlFor="pdf-existing-text-replacement">Replace selection with</label><input id="pdf-existing-text-replacement" value={pdfTextRangeDraft} onChange={event => setPdfTextRangeDraft(event.target.value)} /><button type="button" onClick={() => setPdfTextEditMode("full")}>Back to full text</button></>}</div><p>Genuine Regular, Medium, SemiBold, Bold and Italic font files are available for Lato, Poppins and Fira Sans. Other families are Regular only, so style controls are disabled for them. The original PDF font is detected for reference; choose a matching family and style when available.</p>{pdfTextEditError && <p className="pdf-text-edit-error" role="alert">{pdfTextEditError}</p>}<div className="pdf-text-edit-buttons"><button type="button" className="cancel" onClick={() => setShowPdfTextEditor(false)} disabled={isApplyingPdfText}>Cancel</button><button type="button" className="apply" onClick={() => void applyPdfTextEdit()} disabled={isApplyingPdfText || !pdfTextDraft.trim()}>{isApplyingPdfText ? "Applying…" : "Apply changes"}</button></div></section></div>, document.body)}
      {searchOpen && <div className="pdf-search-panel">
        <Search size={17} />
        <input type="search" value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setSearchResultIndex(0); }} placeholder="Search text in this PDF…" aria-label="Search text in PDF" autoFocus />
        <span className="pdf-search-count">{searchQuery.trim() ? (searchResults.length ? `${Math.min(searchResultIndex + 1, searchResults.length)} of ${searchResults.length}` : "No results") : "Enter text to search"}</span>
        <button type="button" onClick={() => navigateSearchResult(-1)} disabled={!searchResults.length} aria-label="Previous result" title="Previous result"><ChevronLeft size={17} /></button>
        <button type="button" onClick={() => navigateSearchResult(1)} disabled={!searchResults.length} aria-label="Next result" title="Next result"><ChevronRight size={17} /></button>
        <button type="button" onClick={() => { setSearchOpen(false); setSearchQuery(""); setSearchResultIndex(0); }} aria-label="Close search" title="Close search">✕</button>
      </div>}
      <section className="editor-workspace">
                <div className="document-stage">
          <div className="document-navigation">
            <button className="icon-button" onClick={() => { if (placedAt) finishTextEditing(); setPageNumber((p) => Math.max(1, p - 1)); }} disabled={pageNumber <= 1} aria-label="Previous page"><ChevronLeft size={17} /></button>
            <span>Page <strong>{pageNumber}</strong> of {pageCount || "…"}</span>
            <button className="icon-button" onClick={() => { if (placedAt) finishTextEditing(); setPageNumber((p) => Math.min(pageCount, p + 1)); }} disabled={!pageCount || pageNumber >= pageCount} aria-label="Next page"><ChevronRight size={17} /></button>
            <button className="delete-page-button" onClick={() => void deleteCurrentPage()} disabled={isExported || pageCount <= 1} aria-label={`Delete page ${pageNumber}`} title={pageCount <= 1 ? "A PDF must contain at least one page" : `Delete current page ${pageNumber}`}><Trash2 size={16} /><span>Delete Page</span></button>
          </div>
          <div className="font-analysis-panel"><div><strong>Fonts found in this PDF</strong><span>{detectedFonts.length ? `${detectedFonts.length} font families · whole document` : "Scanning document fonts…"}</span></div>{detectedFonts.length ? <div className="font-analysis-list">{detectedFonts.map((font) => <span key={font.name} title={`Used ${font.count} times on pages ${font.pages.join(", ")}`}>{font.name} <small>×{font.count}</small></span>)}</div> : null}<small>Detected fonts are for reference. Floating text uses the selectable embedded-safe font families below.</small></div><div className="pdf-canvas-stage"><PdfViewer selectableTextItems={extractedTextItems} selectedPdfTextId={selectedPdfText?.id ?? null} onSelectPdfText={handleSelectPdfText} onEditPdfText={handleSelectPdfText} pdfData={pdfBytes} onBeforeImageChange={pushHistory} images={images} activeImageId={activeImageId} onSelectImage={setActiveImageId} onUpdateImage={updateImage} onDoneImage={() => setActiveImageId(null)} onDeleteImage={deleteImage} textBoxes={textBoxes} activeTextBoxId={activeTextBoxId} onSelectTextBox={selectTextBox} locked={isExported} onPageCount={handlePageCount} onTextItems={handleTextItems} searchHighlights={searchResults} onFontAnalysis={handleFontAnalysis} detectedFonts={detectedFonts} pageNumber={pageNumber} scale={scale} onPlaceText={handlePlaceText} onResizeText={handleResizeText} onTextChange={setNewText} onTextSizeChange={setFontSize} onTextColorChange={setTextColor} fontFamily={fontFamily} onFontFamilyChange={setFontFamily} onBoldChange={setIsBold} onItalicChange={setIsItalic} onUnderlineChange={setIsUnderline} onDoneEditing={finishTextEditing} onDeleteText={deleteTextBox} onEditText={() => setIsTextEditing(true)} placedText={newText} placedAt={placedAt} boxSize={boxSize} placedTextSize={fontSize} placedTextColor={textColor} isBold={isBold} isItalic={isItalic} isUnderline={isUnderline} isTextEditing={isTextEditing} /></div>
        </div>
        
      </section>
      {showPageOrganizer && typeof document !== "undefined" && createPortal(
        <PageOrganizer pdfData={pdfBytes} pageCount={pageCount} currentPage={pageNumber} onClose={() => setShowPageOrganizer(false)} onGoToPage={n => { setPageNumber(n); setShowPageOrganizer(false); }} onReorder={reorderPages} onRotate={rotatePages} onDuplicate={duplicatePages} onDelete={deletePages} />,
        document.body
      )}
      <footer className="editor-status"><span>PDF Studio · Open-source engine</span><span>{pageCount ? `${pageCount} pages` : "Reading document"} · Browser workspace</span></footer>
    </main>
  );
}
