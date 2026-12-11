# ChatTable — AI Chat to Excel & Markdown Exporter

Export ChatGPT, Claude and Gemini tables to **real Excel (`.xlsx`)**, **CSV**, clean **Markdown** and structured **JSON** — 100% in your browser. Manifest V3, `$0` server costs, no account, no tracking.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/gfihfoihjnlghgjdbbbgkjamblibgpni) · [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ekbeabkhlfkgncbcabmcfbgijfmangpe)
**Pro ($9 one-time):** [Get the license key on Gumroad](https://9413612092659.gumroad.com/l/chattable-pro)

## What it does

- **Real Excel files.** Writes standards-compliant OOXML `.xlsx` in the browser — not HTML renamed to `.xlsx`.
- **Merged cells survive.** `colspan` / `rowspan` are written as native Excel merged cells.
- **No broken characters.** UTF-8 shared strings for `.xlsx` and a UTF-8 BOM for `.csv`, so Korean, Japanese, Chinese, accented Latin and emoji open correctly in Excel, Google Sheets and Numbers.
- **Spreadsheet-ready formatting.** Bold header row, frozen header pane, column widths tuned for CJK text, and leading zeros kept intact (`00123` stays `00123`).
- **Whole conversation.** Copy or download clean Markdown (`.md`) with headings, lists, GFM tables and fenced code blocks — the "Copy code" buttons are stripped out.
- **Structured JSON export** for developers and knowledge bases (Pro).

Supported AI chats: **ChatGPT** (chatgpt.com), **Claude** (claude.ai), **Google Gemini** (gemini.google.com).

## Free vs Pro

| | Free | Pro — $9 once |
|---|---|---|
| Markdown copy & `.md` download | Unlimited | Unlimited |
| Single-table CSV download | Unlimited | Unlimited |
| Excel (`.xlsx`) table downloads | 3 per day | Unlimited |
| Multi-sheet workbook (every table in the chat in one `.xlsx`) | — | Yes |
| Structured JSON conversation export | — | Yes |

Pro is activated with a Gumroad license key inside the popup and works offline afterwards. No subscription.

## Privacy

- Your prompts, chats and tables never leave your machine.
- Permissions: `activeTab` and `storage` only — never `<all_urls>`.
- Content scripts run on `chatgpt.com`, `claude.ai` and `gemini.google.com` only.
- The only network request is the optional Gumroad license check when you activate Pro.
- Full policy: [PRIVACY_POLICY.md](PRIVACY_POLICY.md)

## Launch — Product Hunt, December 15, 2026

ChatTable launches on Product Hunt on **December 15, 2026** (17:01 KST / 12:01 AM PT). During launch week use promo code **`PH30`** on [Gumroad](https://9413612092659.gumroad.com/l/chattable-pro) for **30% off ChatTable Pro** — valid through December 22, 2026.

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

## Also by CleanParse Lab

- **PromptKit** — `/p` prompt vault with `{{variables}}` for ChatGPT, Claude & Gemini · [Chrome](https://chromewebstore.google.com/detail/oidlgdjckfaaoklgdahoofapplkbkigl) · [Edge](https://microsoftedge.microsoft.com/addons/detail/kagdnehknojjopmdjpflocoihmhihdpo)
- **CleanParse Lab** — all three extensions in one place · https://zhannabee.github.io/

## Listed on

- [ChatTable on Ext Watch](https://extwatch.com/extensions/chattable-ai-chat-to-excel-markdown-exporter-gfihfoihjnlghgjdbbbgkjamblibgpni)
