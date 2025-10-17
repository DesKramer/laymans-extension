import { uploadFileToOpenAI, createResponse, getResponseText, chatCompletions } from "./scripts/openai.js";
import { searchWeb, formatResultsAsBullets } from "./scripts/search.js";

// DOM
const apiKeyEl = document.getElementById("apiKey");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const modelSelect = document.getElementById("modelSelect");
const useResponsesEl = document.getElementById("useResponses");
const legacyExtractRow = document.getElementById("legacyExtractRow");
const pageLimitEl = document.getElementById("pageLimit");

const analyzeBtn = document.getElementById("analyzeBtn");
const exportBtn = document.getElementById("exportBtn");
const includeWebEl = document.getElementById("includeWeb");
const questionEl = document.getElementById("question");
const askBtn = document.getElementById("askBtn");

const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");

// State
let state = {
  apiKey: "",
  model: "gpt-4o-mini",
  useResponses: true,
  fileId: null,
  pdfUrl: null,
  analysisMarkdown: "",
  webContext: "",
  legacyExtractedText: "",
};

function setStatus(msg) {
  statusEl.textContent = msg;
}

async function loadSettings() {
  const { laymans_api_key, laymans_default_model, laymans_use_responses } = await chrome.storage.local.get([
    "laymans_api_key",
    "laymans_default_model",
    "laymans_use_responses",
  ]);
  if (laymans_api_key) {
    state.apiKey = laymans_api_key;
    apiKeyEl.value = laymans_api_key;
  }
  if (laymans_default_model) {
    state.model = laymans_default_model;
    modelSelect.value = laymans_default_model;
  }
  if (typeof laymans_use_responses === "boolean") {
    state.useResponses = laymans_use_responses;
    useResponsesEl.checked = laymans_use_responses;
    legacyExtractRow.classList.toggle("hidden", laymans_use_responses);
  }
}

async function saveApiKey() {
  const k = apiKeyEl.value.trim();
  await chrome.storage.local.set({ laymans_api_key: k });
  state.apiKey = k;
  setStatus("API key saved.");
  setTimeout(() => setStatus(""), 1200);
}

saveKeyBtn.addEventListener("click", saveApiKey);
useResponsesEl.addEventListener("change", (e) => {
  state.useResponses = e.target.checked;
  chrome.storage.local.set({ laymans_use_responses: state.useResponses });
  legacyExtractRow.classList.toggle("hidden", state.useResponses);
});

modelSelect.addEventListener("change", (e) => {
  state.model = e.target.value;
  chrome.storage.local.set({ laymans_default_model: state.model });
});

exportBtn.addEventListener("click", () => {
  if (!state.analysisMarkdown) {
    setStatus("Nothing to export yet.");
    return;
  }
  const blob = new Blob([state.analysisMarkdown], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "laymans_analysis.md";
  a.click();
  URL.revokeObjectURL(url);
});

askBtn.addEventListener("click", async () => {
  const q = questionEl.value.trim();
  if (!q) {
    setStatus("Enter a question or paste a paragraph to clarify.");
    return;
  }
  try {
    askBtn.disabled = true;
    setStatus("Thinking...");
    const answer = await askAboutPaper(q);
    resultsEl.textContent = answer;
  } catch (err) {
    console.error(err);
    setStatus("Error asking question. See console.");
  } finally {
    askBtn.disabled = false;
  }
});

analyzeBtn.addEventListener("click", async () => {
  try {
    analyzeBtn.disabled = true;
    resultsEl.textContent = "";
    state.analysisMarkdown = "";
    state.webContext = "";
    setStatus("Detecting current PDF tab...");

    const pdfUrl = await getCurrentTabUrl();
    state.pdfUrl = pdfUrl;

    if (!pdfUrl || !looksLikePdf(pdfUrl)) {
      setStatus("No PDF detected in current tab. Open a PDF and try again.");
      analyzeBtn.disabled = false;
      return;
    }

    setStatus("Fetching PDF...");
    const arrBuf = await fetchArrayBuffer(pdfUrl);

    if (state.useResponses) {
      setStatus("Uploading PDF to OpenAI (Responses API)...");
      const file = await uploadFileToOpenAI(state.apiKey, arrBuf, guessFilenameFromUrl(pdfUrl));
      state.fileId = file.id;

      if (includeWebEl.checked) {
        setStatus("Generating search queries...");
        const queries = await generateSearchQueriesFromFile(state.fileId);
        setStatus("Searching the web for background...");
        const web = await gatherWebContext(queries);
        state.webContext = web;
      }

      setStatus("Analyzing paper with GPT...");
      const md = await analyzeWithFile(state.fileId, state.webContext);
      state.analysisMarkdown = md;
      resultsEl.textContent = md;
      setStatus("Done.");
    } else {
      setStatus("Extracting text (legacy, basic)...");
      const txt = await legacyExtractText(arrBuf, Number(pageLimitEl.value || 10));
      state.legacyExtractedText = txt;

      let web = "";
      if (includeWebEl.checked) {
        setStatus("Generating search queries...");
        const queries = await generateSearchQueriesFromText(txt);
        setStatus("Searching the web for background...");
        web = await gatherWebContext(queries);
        state.webContext = web;
      }

      setStatus("Analyzing paper with GPT...");
      const md = await analyzeWithText(txt, web);
      state.analysisMarkdown = md;
      resultsEl.textContent = md;
      setStatus("Done.");
    }
  } catch (err) {
    console.error(err);
    setStatus("Error analyzing. See console.");
  } finally {
    analyzeBtn.disabled = false;
  }
});

async function getCurrentTabUrl() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs?.[0];
  return tab?.url || "";
}

function looksLikePdf(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    // Typical cases: ends with .pdf or has content param that includes .pdf
    if (u.pathname.toLowerCase().endsWith(".pdf")) return true;
    if (u.search.toLowerCase().includes(".pdf")) return true;
    if (u.href.toLowerCase().includes(".pdf")) return true;
    // Some sites use application/pdf without .pdf; we can't detect headers here; allow attempt anyway.
    return false;
  } catch {
    return url.toLowerCase().includes(".pdf");
  }
}

async function fetchArrayBuffer(url) {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    throw new Error(`Failed to fetch PDF: ${res.status}`);
  }
  return await res.arrayBuffer();
}

function guessFilenameFromUrl(url) {
  try {
    const u = new URL(url);
    const last = u.pathname.split("/").pop();
    return (last && decodeURIComponent(last)) || "paper.pdf";
  } catch {
    return "paper.pdf";
  }
}

// ---------- Web search pipeline ----------

async function generateSearchQueriesFromFile(fileId) {
  const body = {
    model: state.model,
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              "You will receive a research paper as an input_file. " +
              "Identify 5-8 precise web search queries a student should run to understand background concepts, " +
              "definitions, and prior work. Focus on jargon, key methods, and foundational topics. " +
              "Return ONLY JSON in the shape {\"queries\": [\"...\"]}. No extra text.",
          },
          { type: "input_file", file_id: fileId },
        ],
      },
    ],
    max_output_tokens: 400,
  };

  const resp = await createResponse(state.apiKey, body);
  const txt = getResponseText(resp);
  // attempt parse JSON
  try {
    const json = JSON.parse(txt);
    const arr = Array.isArray(json?.queries) ? json.queries.slice(0, 8) : [];
    return arr;
  } catch {
    // fallback: split lines
    return txt
      .split("\n")
      .map((s) => s.replace(/^[-*\d.\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 6);
  }
}

async function generateSearchQueriesFromText(text) {
  const { content } = await chatCompletions(
    state.apiKey,
    state.model,
    [
      {
        role: "system",
        content:
          "Generate background search queries for a research paper. " +
          "Return ONLY JSON {\"queries\":[\"...\"]}.",
      },
      {
        role: "user",
        content:
          "Paper excerpt:\n" +
          text.slice(0, 6000) +
          "\n\nReturn JSON with 5-8 concise queries:",
      },
    ],
    { response_format: { type: "json_object" }, max_tokens: 300 }
  );

  try {
    const json = JSON.parse(content);
    const arr = Array.isArray(json?.queries) ? json.queries.slice(0, 8) : [];
    return arr;
  } catch {
    return content
      .split("\n")
      .map((s) => s.replace(/^[-*\d.\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 6);
  }
}

async function gatherWebContext(queries) {
  const sources = [];
  for (const q of queries) {
    const res = await searchWeb(q, 3);
    sources.push({ query: q, results: res });
  }
  // format to lightweight text
  const lines = [];
  for (const s of sources) {
    lines.push(`Query: ${s.query}`);
    lines.push(formatResultsAsBullets(s.results));
    lines.push("");
  }
  return lines.join("\n");
}

// ---------- Analysis with OpenAI ----------

function analysisInstruction(includeWeb) {
  return [
    "You are Laymans, a helpful study buddy who explains research papers in plain English.",
    "Goals:",
    "- Summarize the paper clearly (2-4 paragraphs).",
    "- Extract the main contributions and why they matter.",
    "- Build a glossary of 10-25 jargon terms with simple, beginner-friendly definitions.",
    "- Explain the methods and experimental setup in accessible language.",
    "- List key assumptions, limitations, and potential pitfalls.",
    "- Offer practical analogies/examples when useful.",
    "- Suggest 5-10 background topics a student should learn next.",
    includeWeb
      ? "- Use the provided background sources as context: do not fabricate URLs; use them only for background and terminology. If they conflict with the paper, prioritize the paper."
      : "- Do not perform external browsing.",
    "",
    "Output format (Markdown):",
    "# One-paragraph Overview",
    "# Summary",
    "# Key Contributions",
    "# Methods (Plain English)",
    "# Results (if any)",
    "# Glossary (Term — Definition)",
    "# Assumptions and Limitations",
    "# Study Next",
    "# References and Background Notes",
  ].join("\n");
}

async function analyzeWithFile(fileId, webContext) {
  const content = [
    { type: "input_text", text: analysisInstruction(Boolean(webContext)) },
    { type: "input_file", file_id: fileId },
  ];
  if (webContext) {
    content.push({
      type: "input_text",
      text: "Background sources:\n" + webContext.slice(0, 12000),
    });
  }

  const body = {
    model: state.model,
    input: [
      {
        role: "user",
        content,
      },
    ],
    max_output_tokens: 1600,
  };
  const resp = await createResponse(state.apiKey, body);
  return getResponseText(resp);
}

async function analyzeWithText(text, webContext) {
  const sys = {
    role: "system",
    content:
      "You are Laymans, a helpful study buddy who explains research papers in plain English.",
  };
  const user = {
    role: "user",
    content:
      analysisInstruction(Boolean(webContext)) +
      "\n\nPaper excerpt:\n" +
      text.slice(0, 24000) +
      (webContext ? "\n\nBackground sources:\n" + webContext.slice(0, 12000) : ""),
  };
  const { content } = await chatCompletions(state.apiKey, state.model, [sys, user], {
    max_tokens: 1600,
  });
  return content;
}

async function askAboutPaper(question) {
  // Prefer using the uploaded file
  if (state.useResponses && state.fileId) {
    const content = [
      {
        type: "input_text",
        text:
          "Answer the user's question using the attached paper. If the user pasted a quote, focus on that part. " +
          "Explain in plain English. Be concise but helpful.",
      },
      { type: "input_file", file_id: state.fileId },
      { type: "input_text", text: "User question:\n" + question },
    ];
    if (state.webContext) {
      content.push({
        type: "input_text",
        text: "Background sources:\n" + state.webContext.slice(0, 8000),
      });
    }
    const body = { model: state.model, input: [{ role: "user", content }], max_output_tokens: 800 };
    const resp = await createResponse(state.apiKey, body);
    return getResponseText(resp);
  }

  // Fallback to legacy text extract if available
  const context = state.legacyExtractedText || state.analysisMarkdown || "";
  if (!context) {
    return "No context loaded yet. Click 'Analyze current PDF' first.";
  }
  const { content } = await chatCompletions(
    state.apiKey,
    state.model,
    [
      { role: "system", content: "Explain clearly and concisely." },
      {
        role: "user",
        content:
          "Paper context:\n" +
          context.slice(0, 24000) +
          (state.webContext ? "\n\nBackground sources:\n" + state.webContext.slice(0, 8000) : "") +
          "\n\nUser question:\n" +
          question,
      },
    ],
    { max_tokens: 800 }
  );
  return content;
}

// ---------- Legacy basic PDF extraction (no pdf.js) ----------

async function legacyExtractText(arrBuf, pageLimit) {
  // Naive heuristic extraction: find text between (...) used by Tj/TJ operators
  // This is not perfect, but often yields usable text without pdf.js.
  const text = new TextDecoder("latin1").decode(new Uint8Array(arrBuf));
  // Split into chunks by BT..ET blocks (text sections)
  const blocks = text.split(/BT[\s\S]*?ET/gm); // we'll also take entire text if split fails
  let items = [];
  const parenRegex = /\(([^()]*)\)\s*(?:Tj|TJ)/gm;
  const arrayRegex = /\[([^\]]+)\]\s*TJ/gm;

  let match;
  // Tj matches
  while ((match = parenRegex.exec(text)) !== null) {
    items.push(decodePdfString(match[1]));
    if (items.length > pageLimit * 800) break; // rough limiter
  }
  // TJ arrays
  let arrMatch;
  while ((arrMatch = arrayRegex.exec(text)) !== null) {
    const inner = arrMatch[1];
    const subMatches = inner.match(/\(([^()]*)\)/gm) || [];
    for (const m of subMatches) {
      const s = m.slice(1, -1);
      items.push(decodePdfString(s));
      if (items.length > pageLimit * 800) break;
    }
    if (items.length > pageLimit * 800) break;
  }

  // Join and sanitize
  let out = items.join(" ");
  out = out.replace(/\\-/g, "-").replace(/\s{2,}/g, " ");
  // Best-effort trimming
  return out.slice(0, pageLimit * 5000);
}

function decodePdfString(s) {
  // Handle escaped parentheses and common escapes
  return s
    .replace(/\\\\/g, "\\")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\n/g, " ")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\f/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// Init
(async function init() {
  await loadSettings();

  // Preload current tab URL for UX hint
  const url = await getCurrentTabUrl();
  if (looksLikePdf(url)) {
    setStatus("Ready. PDF detected.");
  } else {
    setStatus("Tip: open a PDF in this tab, then click Analyze.");
  }
})();