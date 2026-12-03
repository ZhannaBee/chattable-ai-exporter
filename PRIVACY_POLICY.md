# Privacy Policy — ChatTable (AI Chat to Excel & Markdown Exporter)

**Effective Date:** December 3, 2026  
**Extension Name:** ChatTable — AI Chat to Excel & Markdown Exporter  
**Version:** 1.0.0

## 1. Core Privacy Principle: 100% Local Processing

ChatTable is designed to operate **entirely inside your browser**.

- **Zero Chat Data Collection:** Your AI conversations, prompts, responses, tables, exported `.xlsx` spreadsheets, `.csv` files, `.md` Markdown files, and `.json` files are generated **100% locally in browser memory** and saved directly to your device.
- **No Analytics, Tracking, or Telemetry:** ChatTable does **not** include Google Analytics, crash reporters, advertising SDKs, tracking pixels, or external CDN scripts.
- **No Backend Server:** We do not operate a backend server that receives, logs, or stores any of your browsing history or chat contents.

## 2. Data Stored Locally on Your Device (`chrome.storage.local`)

ChatTable uses Chrome's `storage` permission exclusively to store three small preferences locally in your browser:

1. **Daily Free Export Counter:** The local calendar date (`YYYY-MM-DD`) and count of free `.xlsx` exports used today (0–3).
2. **Theme Preference:** Your chosen popup appearance (`light` or `dark`).
3. **Pro License Status (Optional):** If you activate a ChatTable Pro license, the masked/verified license status and verification timestamp are cached locally so Pro works reliably even offline.

None of this data leaves your browser except during explicit Gumroad license activation (described below).

## 3. Optional External Request: Gumroad License Verification

ChatTable makes **zero network requests** during normal use (table detection, Excel `.xlsx` generation, CSV export, Markdown copy/download, and JSON export all run offline).

The **only** external network request ChatTable ever makes occurs when you voluntarily enter a license key and click **Activate** in the extension popup:

- **Endpoint:** `POST https://api.gumroad.com/v2/licenses/verify`
- **Data Sent:** Your entered `license_key` and ChatTable's `product_id`.
- **Purpose:** Verify whether your one-time Pro purchase on Gumroad is valid and not refunded.
- **Third-Party Policy:** License verification is handled by Gumroad under [Gumroad's Privacy Policy](https://gumroad.com/privacy). No conversation content, page URL, or table data is ever included in this request.

## 4. Permissions Explanation

ChatTable follows the principle of least privilege and never requests `<all_urls>`:

- **`activeTab`:** Allows the popup to communicate with the currently active tab when you click the ChatTable toolbar icon.
- **`storage`:** Saves your daily free export counter, dark/light theme preference, and cached Pro license status in `chrome.storage.local`.
- **Content Script Site Access (`chatgpt.com`, `claude.ai`, `gemini.google.com`):** Runs locally only on these three AI chat sites to detect AI response tables, render the floating Excel/CSV export buttons, and export conversations upon your click.
- **Host Permission (`https://api.gumroad.com/*`):** Used solely to verify your optional Pro license key via Gumroad's official API.

## 5. Data Deletion

You can clear all locally stored ChatTable data at any time by:
1. Clicking **Deactivate** inside the ChatTable popup (removes cached license info), and/or
2. Uninstalling the ChatTable extension from `chrome://extensions`, which automatically deletes all `chrome.storage.local` data for the extension.

## 6. Contact

If you have questions about this Privacy Policy, please contact the developer via the support email listed on the Chrome Web Store page or your Gumroad receipt.
