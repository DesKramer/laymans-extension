// Content script: adds a floating Laymans button on PDF-like pages
(function () {
  const isPdfUrl = /\\.pdf(\\?|$)/i.test(location.href);

  // Add floating button
  const btn = document.createElement("button");
  btn.textContent = "Laymans Assistant";
  btn.style.position = "fixed";
  btn.style.bottom = "16px";
  btn.style.right = "16px";
  btn.style.zIndex = "2147483647";
  btn.style.padding = "10px 14px";
  btn.style.background = "#111827";
  btn.style.color = "#fff";
  btn.style.border = "none";
  btn.style.borderRadius = "8px";
  btn.style.boxShadow = "0 4px 12px rgba(0,0,0,0.2)";
  btn.style.cursor = "pointer";
  btn.title = "Open Laymans side panel";
  btn.addEventListener("click", async () => {
    try {
      // Open side panel for this tab
      await chrome.sidePanel.open({ tabId: (await chrome.tabs.getCurrent())?.id });
    } catch {
      // fallback: open extension popup by clicking the action icon
      chrome.runtime.sendMessage({ type: "OPEN_SIDE_PANEL_FALLBACK" });
    }
  });

  // Only add if likely PDF or user wants it anyway
  if (isPdfUrl) {
    document.documentElement.appendChild(btn);
  }
})();