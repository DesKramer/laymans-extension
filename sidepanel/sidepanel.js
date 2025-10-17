async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setStatus(msg) {
  const out = document.getElementById("output");
  out.textContent = msg;
}

function appendOutput(text) {
  const out = document.getElementById("output");
  out.textContent += (out.textContent ? "\n\n" : "") + text;
}

async function analyzePdf() {
  const tab = await getActiveTab();
  const url = tab?.url;
  if (!url) return setStatus("No active tab URL found.");
  setStatus("Fetching PDF text...");

  const resp = await chrome.runtime.sendMessage({ type: "FETCH_PDF_TEXT", payload: { url } });
  if (!resp?.ok) {
    setStatus(`Could not extract PDF text: ${resp?.error || "unknown error"}\n\nYou can paste sections into the question box and Ask, or select text in the PDF and use the Ask feature.`);
    return;
  }

  const text = resp.text || "";
  setStatus(`Extracted ${resp.pages} pages. Preparing explanation...`);

  const systemPrompt = [
    "You are Laymans, an assistant that explains scholarly papers in plain language.",
    "Your goals:",
    "- Summarize the paper succinctly.",
    "- Identify and explain jargon and domain-specific terminology.",
    "- Outline the methodology, results, and limitations.",
    "- Provide a brief study guide: key points, questions to ask, and helpful context.",
    "Keep explanations accessible, avoid heavy jargon, and prefer concrete examples."
  ].join("\n");

  const userPrompt = [
    "The following is the extracted text from a PDF research paper.",
    "Please provide:",
    "1) A layman summary (5-8 bullet points).",
    "2) A glossary of jargon terms with brief explanations.",
    "3) Methodology and results overview.",
    "4) Limitations and assumptions.",
    "5) Suggested follow-up reading topics.",
    "",
    "Paper text:",
    text.slice(0, 18000) // cap to avoid token limits
  ].join("\n");

  const res = await chrome.runtime.sendMessage({
    type: "OPENAI_QUERY",
    payload: { prompt: userPrompt, systemPrompt, temperature: 0.2 }
  });

  if (!res?.ok) {
    setStatus(`OpenAI error: ${res?.error || "unknown error"}`);
    return;
  }

  setStatus(res.content || "");
}

async function explainJargon() {
  const tab = await getActiveTab();
  const url = tab?.url;
  if (!url) return setStatus("No active tab URL found.");

  setStatus("Searching for jargon explanations...");
  const resp = await chrome.runtime.sendMessage({
    type: "WEB_SEARCH",
    payload: { query: `glossary of terms site:edu ${new URL(url).hostname}` }
  });
  if (!resp?.ok) {
    appendOutput(`Search error: ${resp.error}`);
    return;
  }

  appendOutput("Related terms from search:\n- " + (resp.results || []).join("\n- "));
}

async function askQuestion() {
  const input = document.getElementById("questionInput");
  const question = input.value.trim();
  if (!question) return;

  setStatus("Thinking...");
  const systemPrompt = [
    "You are Laymans, explaining research papers simply.",
    "Answer in plain language. If needed, ask for clarification.",
    "Prefer short sections and bullet points."
  ].join("\n");

  const res = await chrome.runtime.sendMessage({
    type: "OPENAI_QUERY",
    payload: { prompt: question, systemPrompt, temperature: 0.3 }
  });

  if (!res?.ok) {
    setStatus(`OpenAI error: ${res?.error || "unknown error"}`);
    return;
  }

  appendOutput(res.content || "");
}

document.getElementById("analyzeBtn").addEventListener("click", analyzePdf);
document.getElementById("explainJargonBtn").addEventListener("click", explainJargon);
document.getElementById("askBtn").addEventListener("click", askQuestion);