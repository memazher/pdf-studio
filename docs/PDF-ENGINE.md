# Open-source PDF engine

## Selected stack

- **PDF.js (Apache-2.0):** parse, render and extract text with page coordinates.
- **pdf-lib (MIT):** write/export PDF files, embed fonts, draw text/images, add vector graphics, and manipulate pages.
- **@pdf-lib/fontkit (MIT):** embed custom OpenType fonts when the font licence permits redistribution/embedding.
- **Tesseract.js (Apache-2.0):** OCR evaluation for English and Hindi language data.

## Important distinction: viewing vs editing existing text

PDF.js renders and extracts content; it is not itself a native content editor. pdf-lib can modify existing documents and draw new content, but its standard drawing API does not rewrite arbitrary text-showing operators already inside a PDF page.

We will not claim native existing-text editing based only on drawing a white rectangle and placing replacement text over it. A proper implementation needs to inspect PDF text runs, font encodings, glyph mappings, text matrices, clipping, transparency, and page resources, then safely update the relevant content streams and embedded font resources. Some PDFs will remain unsupported (for example, outlined text, unusual encodings, encrypted files, or scanned pages).

## Milestones

1. **Viewer:** PDF.js rendering, page navigation and zoom.
2. **Basic editing/export:** add text, embed images, signatures, shapes, highlights and notes using pdf-lib; export and reopen the result.
3. **Text inspection:** extract selectable text with coordinates and identify fonts/encodings.
4. **Existing-text edit prototype:** support a carefully defined subset of PDFs, with safe fallback when the file cannot be edited without layout damage.
5. **OCR:** detect image-only pages and run Tesseract.js with English and Hindi language data; verify Devanagari shaping separately from OCR recognition.
6. **Quality gate:** test exported files in PDF.js, Chrome, Edge, Acrobat and mobile browsers.

## Acceptance tests

- Existing text edits change the actual document content, not only an annotation layer.
- Font family, size, weight, style and colour survive export and reopening.
- Image insertion, replacement, move, resize and delete work.
- Search-and-replace modifies document content.
- Hindi matras, conjuncts, mixed Hindi/English, embedded fonts and missing-font fallback are tested.
- Scanned pages are identified as image-only and routed to OCR.
- No watermark is added.
- Files remain local by default.

## Licensing

The selected stack is based on Apache-2.0 and MIT libraries. MuPDF.js is not selected as the default because its AGPL-3.0-or-later licensing can require source-code sharing when used as a network service; reassess only if the project is prepared to comply with AGPL obligations.
