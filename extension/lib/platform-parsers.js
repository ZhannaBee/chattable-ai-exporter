/**
 * ChatTable — Platform DOM Parsers for ChatGPT, Claude, and Gemini
 * Automatically identifies AI response tables and full conversation threads.
 * Works identically on live pages and mock DOM trees for automated tests.
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  const PLATFORM_INFO = {
    chatgpt: { id: 'chatgpt', label: 'ChatGPT', host: 'chatgpt.com' },
    claude: { id: 'claude', label: 'Claude', host: 'claude.ai' },
    gemini: { id: 'gemini', label: 'Gemini', host: 'gemini.google.com' },
    unknown: { id: 'unknown', label: 'AI Chat', host: '' }
  };

  function detectPlatform(hostnameOrUrl) {
    const raw = String(hostnameOrUrl || (typeof location !== 'undefined' ? location.hostname : '')).toLowerCase();
    if (raw.includes('chatgpt.com')) return PLATFORM_INFO.chatgpt;
    if (raw.includes('claude.ai')) return PLATFORM_INFO.claude;
    if (raw.includes('gemini.google.com')) return PLATFORM_INFO.gemini;
    return PLATFORM_INFO.unknown;
  }

  function sortByDocumentOrder(elements) {
    return elements.slice().sort((a, b) => {
      if (a === b) return 0;
      const pos = a.compareDocumentPosition(b);
      if (pos & 4) return -1; // Node.DOCUMENT_POSITION_FOLLOWING
      if (pos & 2) return 1;  // Node.DOCUMENT_POSITION_PRECEDING
      return 0;
    });
  }

  function dedupeOutermost(elements) {
    const unique = Array.from(new Set(elements));
    return unique.filter((el) => !unique.some((other) => other !== el && other.contains(el)));
  }

  function isValidExportTable(tableEl) {
    if (!tableEl || tableEl.tagName.toUpperCase() !== 'TABLE') return false;
    if (tableEl.closest('[data-chattable-ui]')) return false;
    // Skip nested sub-tables inside another table cell
    if (tableEl.parentElement && tableEl.parentElement.closest('table')) return false;
    const rows = tableEl.querySelectorAll('tr');
    if (rows.length < 1) return false;
    const cells = tableEl.querySelectorAll('th, td');
    if (cells.length < 2) return false;
    const text = (tableEl.textContent || '').trim();
    return text.length > 0;
  }

  function extractTitle(doc, platformId) {
    const rawTitle = (doc.title || '').trim();
    if (platformId === 'chatgpt') {
      const cleaned = rawTitle.replace(/\s*[-|]\s*ChatGPT\s*$/i, '').trim();
      if (cleaned && cleaned.toLowerCase() !== 'chatgpt') return cleaned;
    } else if (platformId === 'claude') {
      const titleBtn = doc.querySelector('[data-testid="chat-title-button"], header h1, main h1');
      if (titleBtn && titleBtn.textContent.trim()) return titleBtn.textContent.trim();
      const cleaned = rawTitle.replace(/\s*[-|]\s*Claude\s*$/i, '').trim();
      if (cleaned && cleaned.toLowerCase() !== 'claude') return cleaned;
    } else if (platformId === 'gemini') {
      const titleEl = doc.querySelector('.conversation-title, [data-test-id="conversation-title"], [data-testid="conversation-title"]');
      if (titleEl && titleEl.textContent.trim()) return titleEl.textContent.trim();
      const cleaned = rawTitle.replace(/\s*[-|]\s*(?:Google\s+)?Gemini\s*$/i, '').trim();
      if (cleaned && !/^(google\s+)?gemini$/i.test(cleaned)) return cleaned;
    }
    const h1 = doc.querySelector('main h1, article h1, h1');
    if (h1 && h1.textContent.trim()) return h1.textContent.trim().slice(0, 80);
    return PLATFORM_INFO[platformId] ? PLATFORM_INFO[platformId].label + ' Conversation' : 'AI Conversation';
  }

  /**
   * Extract ordered turn elements { role: 'user'|'assistant', element: Element } per platform.
   */
  function extractTurnElements(doc, platformId) {
    const turns = [];

    if (platformId === 'chatgpt') {
      // Primary: ChatGPT message role markers
      const roleNodes = Array.from(doc.querySelectorAll('[data-message-author-role]'));
      if (roleNodes.length > 0) {
        for (const node of dedupeOutermost(roleNodes)) {
          const rawRole = (node.getAttribute('data-message-author-role') || '').toLowerCase();
          if (rawRole !== 'user' && rawRole !== 'assistant') continue;
          const contentEl =
            rawRole === 'assistant'
              ? (node.querySelector('.markdown, .prose') || node)
              : (node.querySelector('.whitespace-pre-wrap') || node);
          turns.push({ role: rawRole, element: contentEl, container: node });
        }
        return turns;
      }

      // Fallback: conversation-turn articles
      const articles = Array.from(doc.querySelectorAll('article[data-testid^="conversation-turn-"]'));
      for (const art of articles) {
        const isAssistant = Boolean(art.querySelector('.markdown, .prose'));
        turns.push({
          role: isAssistant ? 'assistant' : 'user',
          element: isAssistant ? (art.querySelector('.markdown, .prose') || art) : art,
          container: art
        });
      }
      return turns;
    }

    if (platformId === 'claude') {
      const userNodes = dedupeOutermost(
        Array.from(doc.querySelectorAll('[data-testid="user-message"], .font-user-message'))
      );
      const assistantNodes = dedupeOutermost(
        Array.from(
          doc.querySelectorAll(
            '[data-testid="assistant-message"], .font-claude-message, .font-claude-response, [data-is-streaming] .standard-markdown, [data-is-streaming] .prose'
          )
        )
      );

      const combined = [];
      for (const el of userNodes) {
        combined.push({ role: 'user', element: el, container: el });
      }
      for (const el of assistantNodes) {
        // Avoid duplicating if a user node contains or overlaps
        if (userNodes.some((u) => u === el || u.contains(el))) continue;
        combined.push({ role: 'assistant', element: el, container: el });
      }

      combined.sort((a, b) => {
        if (a.element === b.element) return 0;
        return (a.element.compareDocumentPosition(b.element) & 4) ? -1 : 1;
      });
      return combined;
    }

    if (platformId === 'gemini') {
      const userNodes = dedupeOutermost(
        Array.from(
          doc.querySelectorAll(
            'user-query, .user-query-container, [data-testid="user-query"], [data-test-id="user-query"]'
          )
        )
      );
      const modelNodes = dedupeOutermost(
        Array.from(
          doc.querySelectorAll(
            'model-response, .model-response-container, [data-testid="model-response"], [data-test-id="model-response"]'
          )
        )
      );

      const combined = [];
      for (const el of userNodes) {
        const contentEl = el.querySelector('.query-text, .user-query-bubble-with-background, p') || el;
        combined.push({ role: 'user', element: contentEl, container: el });
      }
      for (const el of modelNodes) {
        const contentEl = el.querySelector('message-content, .markdown-main-panel, .markdown, .model-response-text') || el;
        combined.push({ role: 'assistant', element: contentEl, container: el });
      }

      // Fallback if only <message-content> exists without <model-response> wrapper
      if (modelNodes.length === 0) {
        const msgNodes = dedupeOutermost(Array.from(doc.querySelectorAll('message-content')));
        for (const el of msgNodes) {
          combined.push({ role: 'assistant', element: el, container: el });
        }
      }

      combined.sort((a, b) => {
        if (a.container === b.container) return 0;
        return (a.container.compareDocumentPosition(b.container) & 4) ? -1 : 1;
      });
      return combined;
    }

    return turns;
  }

  /**
   * Find all AI-response <table> elements on the page in document order.
   */
  function findAiTables(doc, platformOverride) {
    const platform = platformOverride
      ? (PLATFORM_INFO[platformOverride] || detectPlatform(platformOverride))
      : detectPlatform();
    const turns = extractTurnElements(doc, platform.id);
    const tables = [];

    for (const turn of turns) {
      if (turn.role !== 'assistant') continue;
      const found = Array.from(turn.container.querySelectorAll('table'));
      for (const tableEl of found) {
        if (isValidExportTable(tableEl) && !tables.includes(tableEl)) {
          tables.push(tableEl);
        }
      }
    }

    // Resilient fallback if a platform changed wrapper classes: scan inside <main>
    if (tables.length === 0) {
      const rootScope = doc.querySelector('main') || doc.body || doc;
      if (rootScope && rootScope.querySelectorAll) {
        for (const tableEl of Array.from(rootScope.querySelectorAll('table'))) {
          if (isValidExportTable(tableEl)) {
            tables.push(tableEl);
          }
        }
      }
    }

    return sortByDocumentOrder(tables);
  }

  /**
   * Extract the complete structured conversation (metadata, turns, and parsed tables).
   */
  function extractConversation(doc, options) {
    const opts = options || {};
    const platform = opts.platform
      ? (PLATFORM_INFO[opts.platform] || detectPlatform(opts.platform))
      : detectPlatform(opts.url);
    const title = extractTitle(doc, platform.id);
    const turnEls = extractTurnElements(doc, platform.id);
    const mdConv = ns.MarkdownConverter;
    const tableParser = ns.TableParser;

    const turns = turnEls
      .map((t, index) => {
        const markdown = mdConv ? mdConv.domToMarkdown(t.element) : (t.element.textContent || '').trim();
        const text = (t.element.textContent || '').replace(/\s+/g, ' ').trim();
        return {
          index: index + 1,
          role: t.role,
          markdown,
          text
        };
      })
      .filter((t) => t.markdown.length > 0 || t.text.length > 0);

    const tableEls = findAiTables(doc, platform.id);
    const tables = tableEls.map((el, idx) =>
      tableParser ? tableParser.parseTable(el, idx) : { title: 'Table ' + (idx + 1), rows: [], merges: [], headerRowCount: 0, rowCount: 0, colCount: 0 }
    );

    return {
      platform: platform.id,
      platformLabel: platform.label,
      title,
      url: opts.url || (typeof location !== 'undefined' ? location.href : ''),
      exportedAt: opts.exportedAt || new Date().toISOString(),
      turnCount: turns.length,
      tableCount: tables.length,
      turns,
      tables
    };
  }

  ns.PlatformParsers = {
    PLATFORM_INFO,
    detectPlatform,
    extractTitle,
    extractTurnElements,
    findAiTables,
    extractConversation
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
