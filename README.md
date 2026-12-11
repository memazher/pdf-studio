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

## Try the optional Apryse editor

1. Run `npm install` (the postinstall script copies WebViewer assets into `public/lib`).
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_PDF_ENGINE=apryse`.
4. Add your Apryse trial key to `NEXT_PUBLIC_APRYSE_LICENSE_KEY` if required by your trial setup.
5. Run `npm run dev`.

Without that environment variable, the app continues to use the PDF.js viewer. Apryse PDF Content Edit is a separately licensed capability; verify the trial and production terms before public launch. See [PDF engine notes](docs/PDF-ENGINE.md).
