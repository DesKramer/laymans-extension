# Laymans — Research Paper Explainer (Chrome Extension)

Laymans helps you understand scholarly PDFs directly in your browser. It can:
- Detect when you’re viewing a PDF (via the tab URL)
- Upload the PDF to OpenAI (Responses API) and ask for a plain-English summary
- Extract jargon and explain it simply
- Search the web for background context and references
- Let you ask follow-up questions about the paper

The user supplies their own OpenAI API key. The key is stored locally using Chrome’s `chrome.storage` and is never shared.

## Quick start

1) Load the extension into Chrome:
- Go to chrome://extensions
- Enable “Developer mode” (top-right)
- Click “Load unpacked”
- Select the `laymans-extension/` folder in this repository

2) Open a PDF in a browser tab (for example, a paper on arXiv).

3) Click the Laymans toolbar icon to open the popup.

4) Paste your OpenAI API key and click Save.

5) Click “Analyze current PDF”. Optionally keep “Also gather background sources via web search” enabled.

6) Read the results in the popup. You can export them as a Markdown file.

7) Ask follow-up questions in the “Ask about this paper” box.

## How it works

- By default, Laymans uses the OpenAI Responses API with file upload. The extension fetches the current tab’s PDF bytes and uploads them to OpenAI so the model can read the paper directly.
- Web search uses DuckDuckGo’s HTML endpoint from the extension (requires `<all_urls>` host permission). The results are summarized and provided as extra context to the model.
- If your OpenAI key does not support the Responses API with file input, disable “Use Responses API” in the popup. Laymans will fall back to a basic (heuristic) text extraction from the PDF and then use Chat Completions with that text.

Note: the heuristic text extraction is best-effort and may be imperfect. For the most reliable results, use the default Responses API flow.

## Files

- `laymans-extension/manifest.json` — MV3 manifest
- `laymans-extension/background.js` — Service worker (currently minimal)
- `laymans-extension/popup.html`, `popup.css`, `popup.js` — Main UI and logic
- `laymans-extension/options.html`, `options.css`, `options.js` — Options page
- `laymans-extension/scripts/openai.js` — OpenAI helper functions (file upload + Responses + Chat)
- `laymans-extension/scripts/search.js` — DuckDuckGo HTML scraping helpers

## Privacy

- Your OpenAI API key is saved locally in `chrome.storage.local` on your machine.
- PDFs are fetched by your browser. If you use the default Responses flow, the file is uploaded to OpenAI for analysis.
- Web search is performed directly from your machine — the extension fetches HTML results pages and parses them client-side.

## Troubleshooting

- If the popup says “No PDF detected,” ensure the tab’s URL includes `.pdf`. Some sites embed PDFs without a `.pdf` suffix; in those cases, try opening the direct PDF link in a tab.
- If Responses API upload fails, disable “Use Responses API” in the popup to try the basic extraction + Chat flow.
- If web search returns no results, try again or uncheck “Also gather background sources”.

## Roadmap

- Side panel UI for a persistent, on-page reading companion
- Better PDF text extraction when not using Responses API
- Optional integrations (e.g., SerpAPI/Brave) for richer search with API keys
