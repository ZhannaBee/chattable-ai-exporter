/**
 * ChatTable — Popup Controller (Strict MV3 CSP: Zero inline scripts/handlers)
 */
(function () {
  'use strict';

  const LM = globalThis.ChatTable.LicenseManager;
  const SUPPORTED_HOSTS = ['chatgpt.com', 'claude.ai', 'gemini.google.com'];

  const els = {
    planBadge: document.getElementById('planBadge'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIcon: document.getElementById('themeIcon'),
    platformPill: document.getElementById('platformPill'),
    countsText: document.getElementById('countsText'),
    chatTitle: document.getElementById('chatTitle'),
    unsupportedNotice: document.getElementById('unsupportedNotice'),
    quotaText: document.getElementById('quotaText'),
    quotaBarWrap: document.getElementById('quotaBarWrap'),
    quotaBarFill: document.getElementById('quotaBarFill'),
    tableList: document.getElementById('tableList'),
    exportAllXlsxBtn: document.getElementById('exportAllXlsxBtn'),
    multiSheetLock: document.getElementById('multiSheetLock'),
    copyMdBtn: document.getElementById('copyMdBtn'),
    downloadMdBtn: document.getElementById('downloadMdBtn'),
    downloadJsonBtn: document.getElementById('downloadJsonBtn'),
    jsonLock: document.getElementById('jsonLock'),
    licenseFreeBox: document.getElementById('licenseFreeBox'),
    licenseProBox: document.getElementById('licenseProBox'),
    licenseKeyInput: document.getElementById('licenseKeyInput'),
    activateBtn: document.getElementById('activateBtn'),
    offlineTestBtn: document.getElementById('offlineTestBtn'),
    deactivateBtn: document.getElementById('deactivateBtn'),
    proModeLabel: document.getElementById('proModeLabel'),
    proKeyDisplay: document.getElementById('proKeyDisplay'),
    feedbackBanner: document.getElementById('feedbackBanner')
  };

  let activeTabId = null;
  let pageSummary = null;
  let licenseSnapshot = null;

  function showFeedback(text, type) {
    els.feedbackBanner.textContent = text;
    els.feedbackBanner.className = 'feedback ' + (type || 'success');
  }

  function clearFeedback() {
    els.feedbackBanner.className = 'feedback hidden';
    els.feedbackBanner.textContent = '';
  }

  // Theme management (Dark / Light persisted in chrome.storage.local)
  async function initTheme() {
    let saved = null;
    try {
      const data = await chrome.storage.local.get([LM.CONFIG.STORAGE_KEYS.THEME]);
      saved = data[LM.CONFIG.STORAGE_KEYS.THEME];
    } catch (_) {
      // Ignore
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    els.themeIcon.textContent = t === 'dark' ? '☀️' : '🌙';
  }

  async function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      await chrome.storage.local.set({ [LM.CONFIG.STORAGE_KEYS.THEME]: next });
    } catch (_) {
      // Ignore
    }
  }

  function sendTabMessage(tabId, payload) {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, payload, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: 'no_response' });
      });
    });
  }

  function sendBackgroundMessage(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: 'no_response' });
      });
    });
  }

  function renderLicenseUI(snapshot) {
    licenseSnapshot = snapshot;
    const isPro = Boolean(snapshot && snapshot.isPro);

    els.planBadge.textContent = isPro ? 'PRO' : 'FREE';
    els.planBadge.className = 'badge ' + (isPro ? 'badge-pro' : 'badge-free');

    els.multiSheetLock.classList.toggle('hidden', isPro);
    els.jsonLock.classList.toggle('hidden', isPro);

    if (isPro) {
      els.quotaText.textContent = 'Unlimited Pro Excel';
      els.quotaBarFill.style.width = '100%';
      els.quotaBarFill.classList.remove('depleted');
      els.licenseFreeBox.classList.add('hidden');
      els.licenseProBox.classList.remove('hidden');
      els.proModeLabel.textContent =
        snapshot.license && snapshot.license.mode === 'offline_test' ? 'Offline Test' : 'Gumroad';
      els.proKeyDisplay.textContent = (snapshot.license && snapshot.license.maskedKey) || 'Verified';
    } else {
      const q = (snapshot && snapshot.quota) || { remaining: 3, limit: 3 };
      els.quotaText.textContent = q.remaining + ' / ' + q.limit + ' free Excel left today';
      const pct = Math.round((q.remaining / Math.max(1, q.limit)) * 100);
      els.quotaBarFill.style.width = pct + '%';
      els.quotaBarFill.classList.toggle('depleted', q.remaining <= 0);
      els.licenseFreeBox.classList.remove('hidden');
      els.licenseProBox.classList.add('hidden');
    }
  }

  function renderTables(tables) {
    els.tableList.innerHTML = '';

    if (!tables || tables.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No AI tables detected on this page yet.';
      els.tableList.appendChild(empty);
      els.exportAllXlsxBtn.disabled = true;
      return;
    }

    els.exportAllXlsxBtn.disabled = false;

    for (const t of tables) {
      const item = document.createElement('div');
      item.className = 'table-item';

      const meta = document.createElement('div');
      meta.className = 'table-meta';

      const name = document.createElement('div');
      name.className = 'table-name';
      name.textContent = t.title || 'Table ' + (t.index + 1);

      const dims = document.createElement('div');
      dims.className = 'table-dims';
      dims.textContent =
        t.rowCount + ' rows × ' + t.colCount + ' cols' + (t.hasMerges ? ' · merged cells' : '');

      meta.appendChild(name);
      meta.appendChild(dims);

      const actions = document.createElement('div');
      actions.className = 'table-actions';

      const xlsxBtn = document.createElement('button');
      xlsxBtn.type = 'button';
      xlsxBtn.className = 'mini-btn mini-btn-xlsx';
      xlsxBtn.textContent = 'XLSX';
      xlsxBtn.addEventListener('click', () => handleExportTable(t.index, 'xlsx'));

      const csvBtn = document.createElement('button');
      csvBtn.type = 'button';
      csvBtn.className = 'mini-btn mini-btn-csv';
      csvBtn.textContent = 'CSV';
      csvBtn.addEventListener('click', () => handleExportTable(t.index, 'csv'));

      actions.appendChild(xlsxBtn);
      actions.appendChild(csvBtn);

      item.appendChild(meta);
      item.appendChild(actions);
      els.tableList.appendChild(item);
    }
  }

  async function refreshLicenseStatus() {
    const res = await sendBackgroundMessage({ type: 'CHATTABLE_GET_LICENSE_STATUS' });
    if (res && res.ok) {
      renderLicenseUI(res);
    } else {
      const localSnap = await LM.getStatusSnapshot();
      renderLicenseUI(localSnap);
    }
  }

  async function refreshActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.id || !tab.url) {
      showUnsupported();
      return;
    }

    let hostname = '';
    try {
      hostname = new URL(tab.url).hostname.toLowerCase();
    } catch (_) {
      showUnsupported();
      return;
    }

    const isSupported = SUPPORTED_HOSTS.some((h) => hostname === h || hostname.endsWith('.' + h));
    if (!isSupported) {
      showUnsupported();
      return;
    }

    activeTabId = tab.id;
    const summary = await sendTabMessage(tab.id, { type: 'CHATTABLE_GET_SUMMARY' });
    if (!summary || !summary.ok) {
      els.platformPill.textContent = 'Reload tab';
      els.platformPill.className = 'platform-pill';
      els.chatTitle.textContent = 'Refresh the AI chat tab once after installing';
      els.unsupportedNotice.classList.remove('hidden');
      els.unsupportedNotice.textContent = 'Content script is not active on this tab yet. Reload the page to enable 1-click exports.';
      return;
    }

    pageSummary = summary;
    els.unsupportedNotice.classList.add('hidden');
    els.platformPill.textContent = summary.platformLabel;
    els.platformPill.className = 'platform-pill ' + summary.platform;
    els.countsText.textContent = summary.tableCount + ' tables · ' + summary.turnCount + ' turns';
    els.chatTitle.textContent = summary.title || 'AI Conversation';

    renderTables(summary.tables);

    const hasTurns = summary.turnCount > 0;
    els.copyMdBtn.disabled = !hasTurns;
    els.downloadMdBtn.disabled = !hasTurns;
    els.downloadJsonBtn.disabled = !hasTurns;
  }

  function showUnsupported() {
    activeTabId = null;
    els.platformPill.textContent = 'Unsupported site';
    els.platformPill.className = 'platform-pill';
    els.countsText.textContent = '0 tables · 0 turns';
    els.chatTitle.textContent = 'Open ChatGPT, Claude, or Gemini';
    els.unsupportedNotice.classList.remove('hidden');
    renderTables([]);
    els.copyMdBtn.disabled = true;
    els.downloadMdBtn.disabled = true;
    els.downloadJsonBtn.disabled = true;
  }

  async function handleExportTable(index, format) {
    if (!activeTabId) return;
    clearFeedback();
    const res = await sendTabMessage(activeTabId, {
      type: 'CHATTABLE_EXPORT_TABLE',
      index,
      format
    });
    if (res && res.ok) {
      showFeedback('Downloaded ' + res.filename, 'success');
    } else if (res && res.error === 'daily_limit_reached') {
      showFeedback('Daily free Excel limit (3/3) reached. Activate Pro below for unlimited .xlsx exports!', 'error');
      els.licenseKeyInput.focus();
    } else {
      showFeedback('Export failed: ' + ((res && res.error) || 'unknown error'), 'error');
    }
    await refreshLicenseStatus();
  }

  async function handleExportAllTables() {
    if (!activeTabId) return;
    clearFeedback();
    const res = await sendTabMessage(activeTabId, { type: 'CHATTABLE_EXPORT_ALL_TABLES_XLSX' });
    if (res && res.ok) {
      showFeedback('Exported ' + res.sheetCount + ' sheets to ' + res.filename, 'success');
    } else if (res && res.error === 'pro_required') {
      showFeedback('Multi-sheet Excel export is a Pro feature ($9 one-time). Activate your license below.', 'error');
      els.licenseKeyInput.focus();
    } else {
      showFeedback('Export failed: ' + ((res && res.error) || 'no tables'), 'error');
    }
  }

  async function handleExportConversation(format) {
    if (!activeTabId) return;
    clearFeedback();
    const res = await sendTabMessage(activeTabId, {
      type: 'CHATTABLE_EXPORT_CONVERSATION',
      format
    });

    if (res && res.ok) {
      if (format === 'markdown_copy') {
        // Also ensure clipboard copy succeeds from popup context if needed
        if (res.markdown && navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(res.markdown);
          } catch (_) {
            // Content script already copied it
          }
        }
        showFeedback('Clean Markdown copied to clipboard!', 'success');
      } else {
        showFeedback('Downloaded ' + res.filename, 'success');
      }
    } else if (res && res.error === 'pro_required') {
      showFeedback('JSON export is a Pro feature ($9 one-time). Activate your license below.', 'error');
      els.licenseKeyInput.focus();
    } else {
      showFeedback('Conversation export failed: ' + ((res && res.error) || 'unknown error'), 'error');
    }
  }

  async function handleActivate(offlineTestMode) {
    clearFeedback();
    const key = offlineTestMode
      ? LM.CONFIG.OFFLINE_TEST_KEYS[0]
      : els.licenseKeyInput.value.trim();

    if (!key) {
      showFeedback('Please paste your Gumroad license key first.', 'error');
      return;
    }

    els.activateBtn.disabled = true;
    els.activateBtn.textContent = 'Verifying…';

    try {
      const res = await sendBackgroundMessage({
        type: 'CHATTABLE_VERIFY_LICENSE',
        licenseKey: key,
        offlineTestMode: Boolean(offlineTestMode)
      });

      if (res && res.ok) {
        els.licenseKeyInput.value = '';
        showFeedback(res.message || 'ChatTable Pro activated!', 'success');
        await refreshLicenseStatus();
      } else {
        showFeedback((res && res.message) || 'License verification failed.', 'error');
      }
    } finally {
      els.activateBtn.disabled = false;
      els.activateBtn.textContent = 'Activate';
    }
  }

  async function handleDeactivate() {
    clearFeedback();
    await sendBackgroundMessage({ type: 'CHATTABLE_DEACTIVATE_LICENSE' });
    showFeedback('Pro license deactivated on this browser.', 'success');
    await refreshLicenseStatus();
  }

  // Bind event listeners (zero inline JS)
  els.themeToggleBtn.addEventListener('click', toggleTheme);
  els.exportAllXlsxBtn.addEventListener('click', handleExportAllTables);
  els.copyMdBtn.addEventListener('click', () => handleExportConversation('markdown_copy'));
  els.downloadMdBtn.addEventListener('click', () => handleExportConversation('markdown_file'));
  els.downloadJsonBtn.addEventListener('click', () => handleExportConversation('json'));
  els.activateBtn.addEventListener('click', () => handleActivate(false));
  els.offlineTestBtn.addEventListener('click', () => handleActivate(true));
  els.deactivateBtn.addEventListener('click', handleDeactivate);
  els.licenseKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleActivate(false);
  });

  // Boot
  initTheme();
  refreshLicenseStatus();
  refreshActiveTab();
})();
