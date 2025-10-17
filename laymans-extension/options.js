const apiKeyEl = document.getElementById("apiKey");
const saveBtn = document.getElementById("saveBtn");
const clearBtn = document.getElementById("clearBtn");
const defaultModelEl = document.getElementById("defaultModel");
const useResponsesEl = document.getElementById("useResponses");
const statusEl = document.getElementById("status");

async function load() {
  const { laymans_api_key, laymans_default_model, laymans_use_responses } = await chrome.storage.local.get([
    "laymans_api_key",
    "laymans_default_model",
    "laymans_use_responses",
  ]);
  if (laymans_api_key) apiKeyEl.value = laymans_api_key;
  if (laymans_default_model) defaultModelEl.value = laymans_default_model;
  if (typeof laymans_use_responses === "boolean") useResponsesEl.checked = laymans_use_responses;
}

async function save() {
  const apiKey = apiKeyEl.value.trim();
  await chrome.storage.local.set({
    laymans_api_key: apiKey || "",
    laymans_default_model: defaultModelEl.value,
    laymans_use_responses: useResponsesEl.checked,
  });
  statusEl.textContent = "Saved.";
  setTimeout(() => (statusEl.textContent = ""), 1500);
}

async function clearKey() {
  apiKeyEl.value = "";
  await chrome.storage.local.remove(["laymans_api_key"]);
  statusEl.textContent = "Cleared API key.";
  setTimeout(() => (statusEl.textContent = ""), 1500);
}

saveBtn.addEventListener("click", save);
clearBtn.addEventListener("click", clearKey);

load();