/**
 * ChatTable — Manifest V3 Background Service Worker
 * Handles Gumroad license verification, Pro state snapshots, and install initialization.
 */
importScripts('../lib/license-manager.js');

const LM = self.ChatTable.LicenseManager;

chrome.runtime.onInstalled.addListener(() => {
  // Initialize clean default state without requesting extra permissions
  LM.getStatusSnapshot().catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'CHATTABLE_GET_LICENSE_STATUS') {
    LM.getStatusSnapshot()
      .then((snapshot) => sendResponse({ ok: true, ...snapshot }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'CHATTABLE_VERIFY_LICENSE') {
    LM.verifyLicenseKey(message.licenseKey, {
      offlineTestMode: Boolean(message.offlineTestMode)
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'unexpected_error', message: err.message }));
    return true;
  }

  if (message.type === 'CHATTABLE_DEACTIVATE_LICENSE') {
    LM.deactivateLicense()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
