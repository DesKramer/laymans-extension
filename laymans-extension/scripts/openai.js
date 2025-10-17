/**
 * Minimal OpenAI API helpers for the Laymans extension.
 * We support:
 *  - Uploading files (PDFs) for use with the Responses API
 *  - Calling the Responses API with input_text + input_file
 *  - Fallback to Chat Completions for simple JSON extraction
 */

export async function uploadFileToOpenAI(apiKey, arrayBuffer, filename = "paper.pdf") {
  const form = new FormData();
  form.append("file", new Blob([arrayBuffer], { type: "application/pdf" }), filename);
  // assistants is currently the correct purpose for vectorization / file_search style use
  form.append("purpose", "assistants");

  const res = await fetch("https://api.openai.com/v1/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`OpenAI file upload failed: ${res.status} ${txt}`);
  }

  const json = await res.json();
  if (!json?.id) {
    throw new Error("OpenAI file upload returned no file id.");
  }
  return json;
}

export async function createResponse(apiKey, body) {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`OpenAI responses error: ${res.status} ${txt}`);
  }

  const json = await res.json();
  return json;
}

export function getResponseText(json) {
  // Try various shapes based on OpenAI responses
  if (!json) return "";
  if (json.output_text) return json.output_text;
  if (Array.isArray(json.output)) {
    const parts = [];
    for (const node of json.output) {
      if (Array.isArray(node.content)) {
        for (const c of node.content) {
          if (c.type && (c.type.includes("text") || c.type.includes("output_text")) && c.text) {
            parts.push(c.text);
          } else if (c.type === "message" && c.role === "assistant" && c.content?.[0]?.text) {
            parts.push(c.content[0].text);
          }
        }
      }
    }
    if (parts.length) return parts.join("\n");
  }
  if (json.choices?.[0]?.message?.content) return json.choices[0].message.content;
  return JSON.stringify(json);
}

export async function chatCompletions(apiKey, model, messages, opts = {}) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.3,
      response_format: opts.response_format, // e.g. { type: "json_object" }
      max_tokens: opts.max_tokens ?? 800,
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`OpenAI chat error: ${res.status} ${txt}`);
  }
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content ?? "";
  return { json, content };
}