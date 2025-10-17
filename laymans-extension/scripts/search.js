/**
 * Simple web search using DuckDuckGo's HTML endpoint.
 * We parse titles, links, and snippets from the results page.
 * Requires host_permissions: ["&lt;all_urls&gt;"] in manifest.
 */

const DDG_HTML = "https://duckduckgo.com/html/?q=";

export async function searchWeb(query, maxResults = 5, timeoutMs = 12000) {
  const url = DDG_HTML + encodeURIComponent(query);
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
      }
    });
    if (!res.ok) {
      throw new Error(`DDG error: ${res.status}`);
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");

    // Try various selectors as DDG HTML can change
    const nodes = Array.from(doc.querySelectorAll(".result__body, .result"));
    const results = [];
    for (const n of nodes) {
      const a = n.querySelector("a.result__a, a[href^='http']");
      if (!a) continue;
      const title = a.textContent.trim();
      const href = a.getAttribute("href");
      const snippet = (n.querySelector(".result__snippet, .result__desc")?.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (title && href) {
        results.push({ title, url: href, snippet });
      }
      if (results.length >= maxResults) break;
    }
    return results;
  } catch (err) {
    console.warn("searchWeb error:", err);
    return [];
  } finally {
    clearTimeout(t);
  }
}

export function formatResultsAsBullets(results) {
  if (!results?.length) return "No background sources found.";
  return results
    .map((r, i) => `- ${r.title} — ${r.url}\n  ${r.snippet ? r.snippet : ""}`)
    .join("\n");
}