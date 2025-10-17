# Laymans: Explain Research Papers (Chrome Extension)

Laymans is a Chrome extension that helps you read, understand, and explain scholarly PDFs. It can:
- Detect when you're viewing a PDF
- Extract text (requires bundling pdf.js, see below)
- Explain jargon in plain language
- Summarize the paper
- Let you ask questions in a side panel using OpenAI

## Features

- Side panel UI with:
  - Analyze PDF: extract text and produce a layman summary, glossary, and study guide
  - Explain Jargon: quick search to surface related terminology
  - Ask: chat-like questions answered via OpenAI

- Options page to save your OpenAI API key (stored in `chrome.storage.sync`)

## Installation (Developer Mode)

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions`.
3. Toggle on "Developer mode".
4. Click "Load unpacked" and select the project folder.

## Configure your OpenAI API Key

1. After loading the extension, click "Details" then "Extension options", or open `chrome-extension://<id>/options.html`.
2. Paste your OpenAI API key (starts with `sk-...`) and click Save.

## Using the Extension

- Navigate to any PDF URL, e.g. something ending in `.pdf`.
- The Laymans side panel should auto-open, or you can open it from the extension popup.
- Click "Analyze PDF" to extract text and generate explanations, or paste a question in the box and click "Ask".

## PDF Text Extraction

This project ships with placeholders for `libs/pdf.js` and `libs/pdf.worker.js`. To enable full PDF extraction:

1. Download pdf.js files from `pdfjs-dist`:
   - `node_modules/pdfjs-dist/build/pdf.mjs`
   - `node_modules/pdfjs-dist/build/pdf.worker.mjs`

2. Copy them into the `libs/` folder:
   - `libs/pdf.js` (replace with the contents of `pdf.mjs`)
   - `libs/pdf.worker.js` (replace with the contents of `pdf.worker.mjs`)

3. Ensure the worker is referenced correctly:
   - We set `pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("libs/pdf.worker.js")` in `background.js`.

Once bundled, "Analyze PDF" will fetch the PDF and extract text on each page via pdf.js.

## Notes and Limitations

- The extension relies on URL heuristics and a HEAD request to detect PDFs.
- If PDF extraction fails (e.g. due to CORS restrictions or missing pdf.js files), you can still paste sections into the side panel and use "Ask" for explanations.
- Web search uses DuckDuckGo HTML; results are basic and meant to provide extra context.

## Folder Structure

- `manifest.json`: Chrome MV3 manifest
- `background.js`: Service worker, OpenAI calls, PDF extraction, and search
- `contentScript.js`: Floating button on PDF pages
- `sidepanel/sidepanel.html|css|js`: Side panel UI
- `options.html`: API key settings
- `popup.html`: Quick entry to open the side panel
- `libs/pdf.js`, `libs/pdf.worker.js`: pdf.js placeholders (replace with real files for full extraction)

## License

MIT
