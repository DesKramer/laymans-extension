/**
 * Laymans background service worker (MV3, module)
 * Currently minimal: keeps the service worker alive on install and
 * can be extended later for side panel or context menus.
 */

chrome.runtime.onInstalled.addListener(() => {
  // Future: add rules to enable the action only on PDF pages.
  // For now we keep the action always enabled and handle detection in the popup.
  console.log("Laymans extension installed.");
});

// Optionally listen for messages if we later move heavy fetch/search here.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "PING") {
    sendResponse({ ok: true });
    return true;
  }
});