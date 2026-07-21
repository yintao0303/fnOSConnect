const QBIT_HEADER_RULE_ID = 1001;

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

chrome.runtime.onInstalled.addListener(installQbitHeaderRule);
chrome.runtime.onStartup.addListener(installQbitHeaderRule);
