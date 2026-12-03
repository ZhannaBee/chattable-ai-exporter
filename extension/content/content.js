/**
 * ChatTable — Content Script for chatgpt.com, claude.ai, and gemini.google.com
 * - Non-intrusively attaches floating Excel (.xlsx) & CSV buttons to the top-right of AI tables
 *   using a Shadow DOM overlay layer (zero mutation of host React/Angular DOM subtrees).
 * - Handles export commands from the extension popup.
 */
(function (root) {
  'use strict';

  const CT = root.ChatTable;
  if (!CT) return;

  const OVERLAY_ID = 'chattable-overlay-root';
  let overlayHost = null;
  let shadowRoot = null;
  let toolbarLayer = null;
  let toastEl = null;
  let toastTimer = null;

  /** @type {Map<HTMLTableElement, {el: HTMLElement, index: number}>} */
  const trackedTables = new Map();
  let scanScheduled = false;
  let positionScheduled = false;

  function sanitizeFilename(name, fallback) {
    const cleaned = String(name || fallback || 'chattable-export')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);
    return cleaned || (fallback || 'chattable-export');
  }

  function triggerDownload(bytesOrString, mimeType, filename) {
    const blob = new Blob([bytesOrString], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function detectHostDarkTheme() {
    try {
      const htmlEl = document.documentElement;
      if (htmlEl.classList.contains('dark') || htmlEl.getAttribute('data-theme') === 'dark') {
        return true;
      }
      const bg = getComputedStyle(document.body).backgroundColor;
      const match = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        const r = Number(match[1]);
        const g = Number(match[2]);
        const b = Number(match[3]);
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return lum < 128;
      }
    } catch (_) {
      // Ignore
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function ensureOverlay() {
    if (overlayHost && document.body && document.body.contains(overlayHost)) {
      return;
    }
    if (!document.body) return;

    overlayHost = document.createElement('div');
    overlayHost.id = OVERLAY_ID;
    overlayHost.setAttribute('data-chattable-ui', 'true');
    shadowRoot = overlayHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Malgun Gothic", sans-serif;
      }
      .ct-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
      }
      .ct-pill {
        position: fixed;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 5px;
        border-radius: 8px;
        pointer-events: auto;
        background: rgba(255, 255, 255, 0.94);
        border: 1px solid rgba(15, 23, 42, 0.14);
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.10);
        backdrop-filter: blur(8px);
        transition: opacity 0.15s ease, transform 0.15s ease;
        z-index: 10;
      }
      .ct-layer.dark .ct-pill {
        background: rgba(24, 24, 27, 0.92);
        border-color: rgba(255, 255, 255, 0.16);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.42);
      }
      .ct-btn {
        appearance: none;
        border: none;
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.2;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: background 0.14s ease, transform 0.1s ease;
      }
      .ct-btn:active {
        transform: scale(0.96);
      }
      .ct-btn-xlsx {
        background: #107c41;
        color: #ffffff;
      }
      .ct-btn-xlsx:hover {
        background: #0c6334;
      }
      .ct-btn-csv {
        background: rgba(15, 23, 42, 0.07);
        color: #1e293b;
      }
      .ct-btn-csv:hover {
        background: rgba(15, 23, 42, 0.14);
      }
      .ct-layer.dark .ct-btn-csv {
        background: rgba(255, 255, 255, 0.11);
        color: #f1f5f9;
      }
      .ct-layer.dark .ct-btn-csv:hover {
        background: rgba(255, 255, 255, 0.2);
      }
      .ct-toast {
        position: fixed;
        right: 20px;
        bottom: 20px;
        max-width: 340px;
        padding: 10px 14px;
        border-radius: 10px;
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.4;
        color: #ffffff;
        background: #111827;
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
        pointer-events: auto;
        opacity: 0;
        transform: translateY(8px);
        transition: opacity 0.2s ease, transform 0.2s ease;
        z-index: 20;
      }
      .ct-toast.show {
        opacity: 1;
        transform: translateY(0);
      }
      .ct-toast.error {
        background: #991b1b;
      }
      .ct-toast.success {
        background: #065f46;
      }
    `;

    toolbarLayer = document.createElement('div');
    toolbarLayer.className = 'ct-layer' + (detectHostDarkTheme() ? ' dark' : '');

    toastEl = document.createElement('div');
    toastEl.className = 'ct-toast';
    toastEl.setAttribute('role', 'status');

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(toolbarLayer);
    shadowRoot.appendChild(toastEl);
    document.body.appendChild(overlayHost);
  }

  function showToast(message, variant) {
    ensureOverlay();
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = 'ct-toast show' + (variant ? ' ' + variant : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.className = 'ct-toast';
    }, 3400);
  }

  async function checkAndConsumeExportPermission(feature) {
    if (!CT.LicenseManager) {
      return { allowed: true, tier: 'free' };
    }
    const check = await CT.LicenseManager.checkFeatureAccess(feature);
    if (!check.allowed) {
      return check;
    }
    if (feature === 'xlsx_single' && check.tier === 'free') {
      const updated = await CT.LicenseManager.recordDailyXlsxExport();
      return { ...check, ...updated };
    }
    return check;
  }

  async function handleExportSingleTable(tableEl, index, format) {
    const parsed = CT.TableParser.parseTable(tableEl, index);
    if (!parsed || parsed.rows.length === 0) {
      showToast('No table data found to export.', 'error');
      return { ok: false, error: 'empty_table' };
    }

    const platform = CT.PlatformParsers.detectPlatform();
    const baseName = sanitizeFilename(parsed.title || (platform.id + '-table-' + (index + 1)), 'table-' + (index + 1));

    if (format === 'csv') {
      const csvStr = CT.CsvBuilder.buildCsv(parsed, { includeBom: true });
      triggerDownload(csvStr, 'text/csv;charset=utf-8', baseName + '.csv');
      showToast('Exported ' + baseName + '.csv (UTF-8 BOM)', 'success');
      return { ok: true, filename: baseName + '.csv' };
    }

    // Excel (.xlsx) — gated by Free daily limit (3/day) or Pro unlimited
    const access = await checkAndConsumeExportPermission('xlsx_single');
    if (!access.allowed) {
      showToast('Free daily limit reached (3/3 Excel exports). Open ChatTable popup to unlock Pro.', 'error');
      return { ok: false, error: access.reason || 'daily_limit_reached', access };
    }

    const xlsxBytes = CT.XlsxBuilder.buildSingleSheet(parsed, 'Sheet1');
    triggerDownload(
      xlsxBytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      baseName + '.xlsx'
    );

    const quotaMsg =
      access.tier === 'pro'
        ? ' (Pro Unlimited)'
        : ' (' + access.remaining + '/' + access.limit + ' free left today)';
    showToast('Exported ' + baseName + '.xlsx' + quotaMsg, 'success');
    return { ok: true, filename: baseName + '.xlsx', access };
  }

  async function handleExportAllTablesXlsx() {
    const access = await checkAndConsumeExportPermission('xlsx_multisheet');
    if (!access.allowed) {
      showToast('Multi-sheet Excel export is a Pro feature ($9 one-time).', 'error');
      return { ok: false, error: 'pro_required', access };
    }

    const tableEls = CT.PlatformParsers.findAiTables(document);
    if (tableEls.length === 0) {
      return { ok: false, error: 'no_tables' };
    }

    const parsedTables = tableEls.map((el, idx) => CT.TableParser.parseTable(el, idx));
    const xlsxBytes = CT.XlsxBuilder.buildMultiSheet(parsedTables);
    const platform = CT.PlatformParsers.detectPlatform();
    const title = CT.PlatformParsers.extractTitle(document, platform.id);
    const filename = sanitizeFilename(title, platform.id + '-tables') + '-all-sheets.xlsx';

    triggerDownload(
      xlsxBytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename
    );
    showToast('Exported ' + parsedTables.length + ' sheets to ' + filename, 'success');
    return { ok: true, filename, sheetCount: parsedTables.length };
  }

  async function handleExportConversation(format) {
    const conversation = CT.PlatformParsers.extractConversation(document);
    if (conversation.turns.length === 0) {
      return { ok: false, error: 'no_conversation' };
    }

    const baseName = sanitizeFilename(conversation.title, conversation.platform + '-chat');

    if (format === 'markdown_copy') {
      const md = CT.MarkdownConverter.conversationToMarkdown(conversation);
      const copied = await copyTextToClipboard(md);
      if (copied) {
        showToast('Conversation Markdown copied to clipboard!', 'success');
      }
      return { ok: copied, markdown: md };
    }

    if (format === 'markdown_file') {
      const md = CT.MarkdownConverter.conversationToMarkdown(conversation);
      triggerDownload(md, 'text/markdown;charset=utf-8', baseName + '.md');
      showToast('Downloaded ' + baseName + '.md', 'success');
      return { ok: true, filename: baseName + '.md' };
    }

    if (format === 'json') {
      const access = await checkAndConsumeExportPermission('json_export');
      if (!access.allowed) {
        showToast('JSON export is a Pro feature ($9 one-time).', 'error');
        return { ok: false, error: 'pro_required', access };
      }
      const jsonStr = JSON.stringify(conversation, null, 2);
      triggerDownload(jsonStr, 'application/json;charset=utf-8', baseName + '.json');
      showToast('Downloaded ' + baseName + '.json', 'success');
      return { ok: true, filename: baseName + '.json' };
    }

    return { ok: false, error: 'unsupported_format' };
  }

  function createTablePill(tableEl, index) {
    const pill = document.createElement('div');
    pill.className = 'ct-pill';

    const xlsxBtn = document.createElement('button');
    xlsxBtn.type = 'button';
    xlsxBtn.className = 'ct-btn ct-btn-xlsx';
    xlsxBtn.textContent = 'Excel';
    xlsxBtn.title = 'Export table as Excel (.xlsx)';
    xlsxBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const entry = trackedTables.get(tableEl);
      handleExportSingleTable(tableEl, entry ? entry.index : index, 'xlsx');
    });

    const csvBtn = document.createElement('button');
    csvBtn.type = 'button';
    csvBtn.className = 'ct-btn ct-btn-csv';
    csvBtn.textContent = 'CSV';
    csvBtn.title = 'Export table as CSV (UTF-8 BOM)';
    csvBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const entry = trackedTables.get(tableEl);
      handleExportSingleTable(tableEl, entry ? entry.index : index, 'csv');
    });

    pill.appendChild(xlsxBtn);
    pill.appendChild(csvBtn);
    return pill;
  }

  function updatePillPositions() {
    positionScheduled = false;
    if (!toolbarLayer) return;

    toolbarLayer.className = 'ct-layer' + (detectHostDarkTheme() ? ' dark' : '');
    const vh = window.innerHeight || 800;
    const vw = window.innerWidth || 1200;

    for (const [tableEl, meta] of trackedTables.entries()) {
      if (!document.contains(tableEl)) {
        meta.el.remove();
        trackedTables.delete(tableEl);
        continue;
      }

      const rect = tableEl.getBoundingClientRect();
      const isVisible =
        rect.width >= 60 &&
        rect.height >= 24 &&
        rect.bottom > 44 &&
        rect.top < vh - 20 &&
        rect.right > 40 &&
        rect.left < vw;

      if (!isVisible) {
        meta.el.style.display = 'none';
        continue;
      }

      meta.el.style.display = 'inline-flex';
      const pillWidth = meta.el.offsetWidth || 104;
      const pillHeight = meta.el.offsetHeight || 28;
      const clampedTop = Math.max(8, Math.min(vh - pillHeight - 8, rect.top - pillHeight - 4));
      const clampedRightEdge = Math.min(vw - 12, rect.right);
      const left = Math.max(8, clampedRightEdge - pillWidth);

      meta.el.style.top = Math.round(clampedTop) + 'px';
      meta.el.style.left = Math.round(left) + 'px';
    }
  }

  function schedulePositionUpdate() {
    if (positionScheduled) return;
    positionScheduled = true;
    requestAnimationFrame(updatePillPositions);
  }

  function scanTables() {
    scanScheduled = false;
    if (!document.body) return;
    ensureOverlay();
    if (!toolbarLayer) return;

    const currentTables = CT.PlatformParsers.findAiTables(document);
    const activeSet = new Set(currentTables);

    // Remove pills for gone tables
    for (const [tableEl, meta] of trackedTables.entries()) {
      if (!activeSet.has(tableEl)) {
        meta.el.remove();
        trackedTables.delete(tableEl);
      }
    }

    // Add or update indices
    currentTables.forEach((tableEl, idx) => {
      if (trackedTables.has(tableEl)) {
        trackedTables.get(tableEl).index = idx;
      } else {
        const pill = createTablePill(tableEl, idx);
        toolbarLayer.appendChild(pill);
        trackedTables.set(tableEl, { el: pill, index: idx });
      }
    });

    schedulePositionUpdate();
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    setTimeout(scanTables, 250);
  }

  function getPageSummary() {
    const platform = CT.PlatformParsers.detectPlatform();
    const title = CT.PlatformParsers.extractTitle(document, platform.id);
    const tableEls = CT.PlatformParsers.findAiTables(document);
    const turns = CT.PlatformParsers.extractTurnElements(document, platform.id);

    const tables = tableEls.map((el, idx) => {
      const parsed = CT.TableParser.parseTable(el, idx);
      return {
        index: idx,
        title: parsed.title,
        rowCount: parsed.rowCount,
        colCount: parsed.colCount,
        hasMerges: parsed.merges.length > 0
      };
    });

    return {
      ok: true,
      platform: platform.id,
      platformLabel: platform.label,
      title,
      url: location.href,
      turnCount: turns.length,
      tableCount: tables.length,
      tables
    };
  }

  // Listen for Popup commands
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || !message.type) return false;

      if (message.type === 'CHATTABLE_GET_SUMMARY') {
        scanTables();
        sendResponse(getPageSummary());
        return false;
      }

      if (message.type === 'CHATTABLE_EXPORT_TABLE') {
        const tableEls = CT.PlatformParsers.findAiTables(document);
        const idx = Number(message.index || 0);
        const target = tableEls[idx];
        if (!target) {
          sendResponse({ ok: false, error: 'table_not_found' });
          return false;
        }
        handleExportSingleTable(target, idx, message.format || 'xlsx').then(sendResponse);
        return true;
      }

      if (message.type === 'CHATTABLE_EXPORT_ALL_TABLES_XLSX') {
        handleExportAllTablesXlsx().then(sendResponse);
        return true;
      }

      if (message.type === 'CHATTABLE_EXPORT_CONVERSATION') {
        handleExportConversation(message.format || 'markdown_file').then(sendResponse);
        return true;
      }

      return false;
    });
  }

  // Initialize observer & scroll/resize listeners on supported pages
  function init() {
    const platform = CT.PlatformParsers.detectPlatform();
    if (platform.id === 'unknown') return;

    scanTables();

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener('scroll', schedulePositionUpdate, true);
    window.addEventListener('resize', schedulePositionUpdate, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
