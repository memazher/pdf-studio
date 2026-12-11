# PDF Studio

A browser-first PDF editor built with Next.js, React and TypeScript.

## Product goals
- Edit existing PDF text where the PDF structure permits it (not just cover-and-retype).
- Add text, images, signatures, annotations and shapes.
- Search and replace text.
- Support Hindi and English, including OCR for scanned documents.
- Export without adding a watermark.
- Responsive desktop, tablet and mobile interface.

## Development status
This repository is being scaffolded. The PDF engine and OCR implementation must be validated for true existing-text editing and Hindi/Devanagari fidelity before production use.

## Local development
```bash
npm install
npm run dev
```

## Planned stack
- Next.js App Router + TypeScript
- PDF engine integration behind an adapter
- Tesseract.js evaluation for Hindi + English OCR
- Browser-first document processing, with server-side processing only where required

## Important
No PDF is uploaded to a server by the initial scaffold. Do not add production secrets or SDK licence keys to source control.
