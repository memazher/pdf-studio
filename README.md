# PDF Studio

A browser-first PDF editor built with Next.js, React and TypeScript.

## Product goals
- Edit existing PDF text where the PDF structure permits it.
- Add text, images, signatures, annotations and shapes.
- Search and replace text.
- Support Hindi and English, including OCR for scanned documents.
- Export without adding a watermark.
- Responsive desktop, tablet and mobile interface.

## Open-source stack
- [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0): PDF rendering and text-position extraction.
- [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT): PDF writing, image insertion, annotations and document operations.
- [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0): OCR evaluation for English and Hindi.
- [pdf-lib fontkit](https://github.com/Hopding/pdf-lib) support for embedding custom fonts where licensing permits.

## Development status
The current editor route loads and renders PDFs using PDF.js. The open-source editing/export and OCR dependencies are now selected, but their user-facing tools still need implementation and validation.

**Existing-text editing is a separate engineering milestone.** PDF.js is a renderer, and pdf-lib's drawing API does not automatically rewrite arbitrary existing PDF text objects. We will not label white-box-and-retype overlays as native text editing. The implementation must preserve document content and pass export/reopen tests before this feature is called complete.

## Local development
```bash
npm install
npm run dev
```

## Privacy
The planned default is browser-first processing. Files should remain on the user's device unless a future optional server feature clearly requires upload and asks for consent.

## Licensing
The selected core libraries use Apache-2.0 or MIT licences. Check the licence of every additional library, font and OCR language data before bundling or deploying it. No proprietary PDF SDK or licence key is required by this stack.
