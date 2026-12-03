# Chrome Web Store Listing — ChatTable

## Extension Metadata

- **Name:** `ChatTable — AI Chat to Excel & Markdown Exporter`
- **Short Summary (132 chars max — 126 chars):**  
  `Export ChatGPT, Claude & Gemini tables to real Excel (.xlsx) & CSV, and save full chats to clean Markdown or JSON — 100% local.`
- **Category:** Productivity
- **Language:** English (with full UTF-8 / Korean / CJK / Unicode export support)
- **Pricing Model:** Free with optional one-time Pro upgrade ($9 via Gumroad)

---

## Detailed Description (Store Listing Copy)

Stop copy-pasting broken tables from ChatGPT, Claude, and Gemini into spreadsheets.

**ChatTable** automatically detects tables inside AI responses and adds clean, lightweight **Excel** and **CSV** buttons right above every table — plus a sleek Dark/Light popup to export your entire conversation in one click.

Everything runs **100% locally inside your browser**. Zero servers, zero tracking, zero external CDNs, and zero broken Korean/CJK/UTF-8 characters.

### Supported AI Platforms
- **ChatGPT** (`chatgpt.com`)
- **Claude** (`claude.ai`)
- **Google Gemini** (`gemini.google.com`)

### Key Features

**1. 1-Click Real Excel (`.xlsx`) & CSV Table Export**
- Generates authentic, standards-compliant OOXML `.xlsx` files directly in your browser (not renamed HTML!).
- **Preserves `colspan` & `rowspan` merged cells** accurately with native Excel `<mergeCells>`.
- **Zero Garbled Characters:** Built-in UTF-8 Shared Strings for `.xlsx` and UTF-8 BOM for `.csv` so Korean, Japanese, Chinese, European accents, and emoji open cleanly in Microsoft Excel, Google Sheets, and Apple Numbers.
- Styled bold header rows, frozen header panes, auto-fitted CJK-aware column widths, and clean number/ID preservation (keeps leading zeros like `00123` intact).
- Non-intrusive floating **Excel / CSV** toolbar above every AI table using isolated Shadow DOM styles.

**2. 1-Click Full Conversation Export**
- **Clean Markdown (`.md`) & Copy to Clipboard:** Preserves User/Assistant turns, fenced code blocks with language tags (`python`, `sql`, `json`, etc.), GFM tables, headings, lists, and blockquotes — while automatically stripping noisy "Copy code" UI buttons.
- **Structured JSON (`.json`) (Pro):** Exports conversation metadata, turns, and parsed 2D table matrices for developers, analysts, and knowledge bases.

**3. Privacy-First Architecture**
- 100% client-side processing — your prompts, tables, and chats never leave your machine.
- Minimal permissions (`activeTab` and `storage` only — never `<all_urls>`).
- Strict Manifest V3 CSP compliance with zero third-party scripts.

---

### Free vs. Pro ($9 One-Time — No Subscription!)

**Free Forever**
- Unlimited **Markdown** copy & `.md` file download
- Unlimited single-table **CSV** (UTF-8 BOM) downloads
- **3 free Excel (`.xlsx`)** table downloads every day (resets daily)
- Floating in-page table buttons & Dark/Light popup UI

**ChatTable Pro ($9 One-Time via Gumroad)**
- **Unlimited** Excel (`.xlsx`) table downloads
- **Multi-Sheet Excel Workbook Export:** Export every table in a conversation into a single `.xlsx` file (`Sheet1`, `Sheet2`, …) with one click
- **Structured JSON** conversation export
- Instant activation via Gumroad License Key (works offline after activation)

---

## Chrome Web Store Reviewer Notes & Permission Justifications

### Single Purpose Statement
ChatTable helps users export HTML tables and conversation threads from ChatGPT, Claude, and Google Gemini into local Excel (`.xlsx`), CSV, Markdown (`.md`), and JSON files.

### Permission Justifications
1. **`activeTab`:** Required so the extension popup can query the active supported AI tab for detected tables and trigger user-initiated local downloads.
2. **`storage`:** Required to store the user's daily free `.xlsx` export counter, light/dark popup theme preference, and optional cached Gumroad Pro license state in `chrome.storage.local`.
3. **Content Scripts (`https://chatgpt.com/*`, `https://claude.ai/*`, `https://gemini.google.com/*`):** Strictly scoped to the three supported AI chat web apps to detect AI response tables, render the floating Excel/CSV buttons, and read the conversation DOM when the user clicks export. No `<all_urls>` or broad wildcards are requested.
4. **Host Permission (`https://api.gumroad.com/*`):** Strictly scoped to Gumroad's official license verification API (`POST /v2/licenses/verify`), called only when a user clicks "Activate" with a Pro license key.
5. **Remote Code:** None. All JavaScript (including the ZIP and OOXML `.xlsx` generator) is bundled locally inside the extension package under strict MV3 CSP (`script-src 'self'; object-src 'self';`).

### Suggested Store Screenshots (1280×800)
1. **Hero Shot:** ChatGPT conversation with a multi-column Korean/English table showing the crisp floating **Excel | CSV** pill at the top-right + the downloaded `.xlsx` open cleanly in Excel with merged headers.
2. **Popup Dark Mode:** ChatTable popup listing multiple detected tables, daily quota bar, and 1-click **Export All Tables (.xlsx Multi-Sheet)** button.
3. **Multi-Platform Support:** Split view showing ChatTable working seamlessly across ChatGPT, Claude, and Gemini.
4. **Clean Markdown & Code Preservation:** Side-by-side of an AI coding answer and the exported `.md` file with fenced code blocks and GFM tables intact.
5. **100% Local & Private:** Visual summary highlighting Zero Servers, Minimal Permissions (`activeTab`, `storage`), and $9 One-Time Pro upgrade.
