# PDF engine integration

## Current direction

PDF.js remains the lightweight viewer fallback. Apryse WebViewer is being evaluated for the real PDF editing experience because its PDF Editing add-on supports editing existing PDF text and images in the browser.

## Install and assets

The project includes an optional `@pdftron/webviewer` integration. On install, `scripts/copy-webviewer-assets.mjs` copies the SDK's public assets into `public/lib`.

Set `NEXT_PUBLIC_PDF_ENGINE=apryse` to enable the Apryse workspace route. Set `NEXT_PUBLIC_APRYSE_LICENSE_KEY` to the trial or production key supplied by Apryse. Never commit a key to GitHub.

## Licensing gate

Apryse's PDF Editing / Content Edit capability is separately licensed. Validate trial access, production licensing terms, and usage rights before launching a public service or buying a subscription.

## Required acceptance tests

- Existing text can be selected and changed in-place, not covered with a white rectangle and retyped.
- Font family, font size, bold/italic and text colour persist after export.
- Images can be selected, moved, resized, replaced and deleted.
- Search-and-replace modifies PDF content and survives reopen.
- Hindi Devanagari text, matras, conjuncts and mixed Hindi/English paragraphs render and export correctly.
- Embedded fonts and font substitution are handled clearly.
- Scanned PDFs are identified as image-only and routed to OCR instead of pretending the text is editable.
- Test on Chrome, Edge, Safari iOS and Android browsers.

## Important limitation

The presence of the viewer or a trial does not establish production licence rights. Do not advertise the editor as production-ready until the tests above pass.
