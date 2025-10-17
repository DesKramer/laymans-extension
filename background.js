// Background service worker (MV3)
// - Detects PDF tabs and opens side panel
// - Handles OpenAI requests
// - Performs simple web searches for context

const STATE = {
  apiKey: null
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(["openai_api_key"]).then(({ openai_api_key }) => {
    STATE.apiKey = openai_api_key || null;
  });
});

// Keep local state in sync with storage
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.openai_api_key) {
    STATE.apiKey = changes.openai_api_key.newValue || null;
  }
});

// Detect PDF pages via URL heuristic and content type checks via fetch HEAD
async function isPdfUrl(url) {
  try {
    if (!url) return false;
    const lower = url.toLowerCase();
    if (lower.includes(".pdf")) return true;

    // Try HEAD request to check content-type
    const res = await fetch(url, { method: "HEAD" });
    const ct = res.headers.get("content-type") || "";
    return ct.includes("application/pdf");
  } catch {
    return false;
  }
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  const isPdf = await isPdfUrl(tab.url);
  if (isPdf) {
    try {
      await chrome.sidePanel.setOptions({
        tabId,
        path: "sidepanel/sidepanel.html",
        enabled: true
      });
      await chrome.sidePanel.open({ tabId });
    } catch (e) {
      // Side panel API may not be available on older Chrome versions; ignore
    }
  }
});

// Message routing
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "OPENAI_QUERY") {
    handleOpenAIQuery(message.payload)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true; // keep message channel open for async response
  } else if (message?.type === "FETCH_PDF_TEXT") {
    fetchPdfText(message.payload?.url)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  } else if (message?.type === "WEB_SEARCH") {
    webSearch(message.payload?.query)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  return false;
});

// Minimal OpenAI helper using /v1/chat/completions
async function handleOpenAIQuery({ prompt, systemPrompt, temperature = 0.2, model = "gpt-4o-mini" }) {
  const apiKey = STATE.apiKey;
  if (!apiKey) {
    return { ok: false, error: "Missing OpenAI API key. Set it in the extension Options." };
  }
  const body = {
    model,
    temperature,
    messages: [
      ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
      { role: "user", content: prompt }
    ]
  };
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenAI API error: ${res.status} ${text}`);
  }
  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content ?? "";
  return { ok: true, content, raw: json };
}

// Lightweight PDF text extraction using pdf.js included locally
async function fetchPdfText(url) {
  if (!url) return { ok: false, error: "No URL provided" };
  const isPdf = await isPdfUrl(url);
  if (!isPdf) return { ok: false, error: "The provided URL does not appear to be a PDF" };

  // Fetch binary
  const buf = await fetch(url).then((r) => r.arrayBuffer());

  // Use pdf.js
  const pdfjsLib = await import(chrome.runtime.getURL("libs/pdf.js"));
  const workerSrc = chrome.runtime.getURL("libs/pdf.worker.js");
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const strings = content.items.map((item) => item.str).filter(Boolean);
    text += strings.join(" ") + "\n\n";
  }
  return { ok: true, text, pages: doc.numPages };
}

// Simple web search using DuckDuckGo HTML (no API key required)
async function webSearch(query) {
  if (!query) return { ok: false, error: "No query provided" };
  const url = `https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    return { ok: false, error: `Search error: ${res.status}` };
  }
  const html = await res.text();
  // Naive extraction of results
  const links = [...html.matchAll(/<a[^>]+class="result__a"[^>]*>(.*?)<\/a>/g)]
    .slice(0, 5)
    .map((m) => m[1].replace(/<[^>]+>/g, ""));
  return { ok: true, results: links };
}