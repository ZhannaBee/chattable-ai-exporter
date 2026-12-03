# ChatTable — AI Chat to Excel & Markdown Exporter (Manifest V3)

100% browser-local Chrome Extension (Manifest V3) for exporting AI tables and full conversations from **ChatGPT**, **Claude**, and **Google Gemini** to real Excel (`.xlsx`), UTF-8 BOM `.csv`, clean Markdown (`.md`), and structured `.json` — with `$0` server costs.

## Project Structure

```text
chrome_ext_ai_exporter/
├── extension/                    # Unpacked Chrome extension (load this folder in chrome://extensions)
│   ├── manifest.json             # MV3 manifest (permissions: activeTab, storage; zero <all_urls>)
│   ├── icons/                    # Generated PNG icons (16, 32, 48, 128)
│   ├── lib/
│   │   ├── zip-builder.js        # Pure-JS ZIP archive builder (IEEE 802.3 CRC-32, UTF-8)
│   │   ├── xlsx-builder.js       # Pure-JS OOXML .xlsx workbook generator (single & multi-sheet, <mergeCells>)
│   │   ├── csv-builder.js        # RFC 4180 CSV generator with UTF-8 BOM
│   │   ├── table-parser.js       # HTML <table> parser with full colspan/rowspan matrix normalization
│   │   ├── markdown-converter.js # Clean DOM -> Markdown converter (turns, fenced code blocks, GFM tables)
│   │   ├── platform-parsers.js   # ChatGPT, Claude, Gemini DOM extractors
│   │   └── license-manager.js    # Free daily quota (3 .xlsx/day) + Gumroad API v2 verification + offline mode
│   ├── background/
│   │   └── service-worker.js     # MV3 service worker for Gumroad verification & license state
│   ├── content/
│   │   ├── content.js            # Shadow DOM floating Excel/CSV buttons on AI tables + popup command handler
│   │   └── content.css           # Minimal overlay container stylesheet
│   └── popup/
│       ├── popup.html            # Strict MV3 CSP Dark/Light popup UI
│       ├── popup.css
│       └── popup.js
├── tests/
│   ├── test_harness.html         # Browser-native DOM, parsing, XLSX/CSV, and Free/Pro test suite
│   └── test_runner.py            # Runs headless Chrome + Python OOXML ZIP/XML & CSP static audits
├── scripts/
│   ├── generate_icons.py         # Pure-Python PNG icon generator
│   └── build_package.py          # Clean Chrome Web Store .zip builder & verifier
├── dist/
│   └── chattable-exporter-v1.0.0.zip
├── PRIVACY_POLICY.md
└── CHROME_WEB_STORE_LISTING.md
```

## Quick Start

### 1. Load Unpacked in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select `chrome_ext_ai_exporter/extension/`
4. Visit `chatgpt.com`, `claude.ai`, or `gemini.google.com`

### 2. Live Gumroad Pro Product (Already Configured)
ChatTable Pro is sold on Gumroad as a $9 one-time product with per-sale license keys:

- Product page: <https://9413612092659.gumroad.com/l/chattable-pro>
- Product ID (used by `POST /v2/licenses/verify`): `-MoFXcJUfSifdVKyY7o8FQ==`

The Product ID and checkout URL live in `CONFIG` in [extension/lib/license-manager.js](extension/lib/license-manager.js); the popup's upgrade link in [extension/popup/popup.html](extension/popup/popup.html) points at the same product page. Only genuine Gumroad-issued license keys unlock Pro — the pre-launch `CHATTABLE-PRO-TEST-2026` test key has been retired and no longer works.

To change pricing or revoke a license, do it in Gumroad (product → Content → License key module).

### 3. Run Automated Tests & Build Store Package
```bash
python scripts/generate_icons.py
python tests/test_runner.py
python scripts/build_package.py
```
