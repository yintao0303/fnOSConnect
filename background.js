const QBIT_HEADER_RULE_ID = 1001;
const ADD_TO_NAVIGATION_MENU_ID = "fnosconnect-add-to-navigation";

function installQbitHeaderRule() {
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [QBIT_HEADER_RULE_ID],
    addRules: [
      {
        id: QBIT_HEADER_RULE_ID,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "origin", operation: "remove" },
            { header: "referer", operation: "remove" }
          ]
        },
        condition: {
          regexFilter: "^https?://[^/]+/api/v2/(auth/login|transfer/info|torrents/info)(\\?.*)?$",
          resourceTypes: ["xmlhttprequest"]
        }
      }
    ]
  });
}

function installContextMenu(enabled = true) {
  chrome.contextMenus.removeAll(() => {
    if (!enabled) return;
    chrome.contextMenus.create({
      id: ADD_TO_NAVIGATION_MENU_ID,
      title: "添加到 fnOSConnect",
      contexts: ["all"],
      documentUrlPatterns: ["http://*/*", "https://*/*"]
    });
  });
}

function syncContextMenu() {
  chrome.storage.local.get({ contextMenuEnabled: true }, ({ contextMenuEnabled }) => {
    installContextMenu(contextMenuEnabled !== false);
  });
}

function showActionFeedback(tabId, ok) {
  chrome.action.setBadgeBackgroundColor({ tabId, color: ok ? "#0f9f6e" : "#c7362f" });
  chrome.action.setBadgeText({ tabId, text: ok ? "✓" : "!" });
  setTimeout(() => chrome.action.setBadgeText({ tabId, text: "" }), 1800);
}

function sendQuickAddMessage(tabId, allowInjection = true) {
  chrome.tabs.sendMessage(tabId, { type: "FNOSCONNECT_ADD_CURRENT_PAGE" }, (result) => {
    if (!chrome.runtime.lastError) {
      showActionFeedback(tabId, Boolean(result?.ok));
      return;
    }
    if (!allowInjection) {
      showActionFeedback(tabId, false);
      return;
    }
    chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] }, () => {
      if (chrome.runtime.lastError) {
        showActionFeedback(tabId, false);
        return;
      }
      sendQuickAddMessage(tabId, false);
    });
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  installQbitHeaderRule();
  syncContextMenu();
  if (details.reason === "install" || details.reason === "update") {
    chrome.storage.local.set({
      fnosconnectReleaseNotice: {
        version: chrome.runtime.getManifest().version,
        reason: details.reason
      }
    });
  }
});
chrome.runtime.onStartup.addListener(() => {
  installQbitHeaderRule();
  syncContextMenu();
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.contextMenuEnabled) {
    installContextMenu(changes.contextMenuEnabled.newValue !== false);
  }
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== ADD_TO_NAVIGATION_MENU_ID || !tab?.id) return;
  sendQuickAddMessage(tab.id);
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes.syncConfig) {
    const synced = changes.syncConfig.newValue || {};
    chrome.runtime.sendMessage({
      type: "FNOSCONNECT_SYNC_UPDATED",
      syncedAt: synced.syncedAt || 0,
      writerId: synced.writerId || ""
    }).catch(() => {});
  }
});
