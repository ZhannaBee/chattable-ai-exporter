/**
 * ChatTable — Clean HTML-to-Markdown Converter (Zero Dependencies)
 * Preserves conversation turns, fenced code blocks with language tags,
 * GFM tables (via TableParser), headings, lists, blockquotes, links, and inline styles.
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'BUTTON', 'TEMPLATE', 'NAV']);

  function shouldSkipElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (SKIP_TAGS.has(tag)) return true;
    if (el.hasAttribute('data-chattable-ui')) return true;
    if (el.getAttribute('aria-hidden') === 'true') return true;
    if (el.hasAttribute('hidden')) return true;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (/\bsr-only\b|\bvisually-hidden\b/.test(cls)) return true;
    return false;
  }

  function escapeMarkdownTableCell(text) {
    return String(text == null ? '' : text)
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/\r?\n/g, '<br>')
      .trim();
  }

  /**
   * Convert a parsed table (or DOM <table>) to a clean GFM Markdown table.
   */
  function tableToMarkdown(tableEl) {
    const parsed = ns.TableParser ? ns.TableParser.parseTable(tableEl, 0) : null;
    if (!parsed || parsed.rows.length === 0 || parsed.colCount === 0) {
      return '';
    }

    const colCount = parsed.colCount;
    const headerCount = parsed.headerRowCount > 0 ? parsed.headerRowCount : 1;

    // Combine multi-row headers into a single GFM header line if needed
    const headerCells = new Array(colCount).fill('');
    for (let r = 0; r < Math.min(headerCount, parsed.rows.length); r++) {
      for (let c = 0; c < colCount; c++) {
        const val = parsed.rows[r][c];
        if (val) {
          headerCells[c] = headerCells[c] ? headerCells[c] + ' / ' + val : val;
        }
      }
    }

    const lines = [];
    lines.push('| ' + headerCells.map(escapeMarkdownTableCell).join(' | ') + ' |');
    lines.push('| ' + new Array(colCount).fill('---').join(' | ') + ' |');

    for (let r = headerCount; r < parsed.rows.length; r++) {
      const row = parsed.rows[r];
      lines.push('| ' + row.map(escapeMarkdownTableCell).join(' | ') + ' |');
    }

    return lines.join('\n');
  }

  function detectCodeLanguage(containerEl, codeEl) {
    const candidates = [codeEl, containerEl].filter(Boolean);
    for (const el of candidates) {
      const cls = typeof el.className === 'string' ? el.className : '';
      const match = cls.match(/(?:language-|lang-)([a-zA-Z0-9_+#.-]+)/);
      if (match) return match[1].toLowerCase();
      const dataLang = el.getAttribute && (el.getAttribute('data-language') || el.getAttribute('data-lang'));
      if (dataLang) return dataLang.trim().toLowerCase();
    }

    // ChatGPT / Claude / Gemini often render the language label in a sibling header bar
    if (containerEl) {
      const headerLabel = containerEl.querySelector(
        '.code-block-decoration span, [class*="code-header"] span, [data-testid="code-block-language"], .flex.items-center > span:first-child'
      );
      if (headerLabel && headerLabel.textContent) {
        const raw = headerLabel.textContent.trim().toLowerCase();
        if (raw && raw.length <= 24 && !/copy|복사|run|export/.test(raw) && /^[a-z0-9_+#.-]+$/.test(raw)) {
          return raw;
        }
      }
    }
    return '';
  }

  function formatFencedCode(codeText, lang) {
    const cleaned = String(codeText || '').replace(/\r\n/g, '\n').replace(/\n$/, '');
    const fence = cleaned.includes('```') ? '````' : '```';
    return fence + (lang || '') + '\n' + cleaned + '\n' + fence;
  }

  function domToMarkdown(rootEl) {
    if (!rootEl) return '';

    function renderChildren(node, ctx) {
      let out = '';
      for (let child = node.firstChild; child; child = child.nextSibling) {
        out += renderNode(child, ctx);
      }
      return out;
    }

    function renderNode(node, ctx) {
      if (!node) return '';
      if (node.nodeType === 3) {
        const text = node.nodeValue || '';
        if (ctx.inPre) return text;
        return text.replace(/[ \t\r\n]+/g, ' ');
      }
      if (node.nodeType !== 1) return '';
      if (shouldSkipElement(node)) return '';

      const tag = node.tagName ? node.tagName.toUpperCase() : '';

      // Gemini <code-block> custom element
      if (tag === 'CODE-BLOCK') {
        const codeEl = node.querySelector('pre code') || node.querySelector('code') || node.querySelector('pre');
        const lang = detectCodeLanguage(node, codeEl);
        const codeText = codeEl ? codeEl.textContent : node.textContent;
        return '\n\n' + formatFencedCode(codeText, lang) + '\n\n';
      }

      if (tag === 'PRE') {
        const codeEl = node.querySelector('code');
        const lang = detectCodeLanguage(node.parentElement, codeEl || node);
        const codeText = codeEl ? codeEl.textContent : node.textContent;
        return '\n\n' + formatFencedCode(codeText, lang) + '\n\n';
      }

      if (tag === 'CODE') {
        const inner = (node.textContent || '').replace(/\r?\n/g, ' ');
        if (!inner) return '';
        const tick = inner.includes('`') ? '``' : '`';
        return tick + inner + tick;
      }

      if (tag === 'TABLE') {
        const mdTable = tableToMarkdown(node);
        return mdTable ? '\n\n' + mdTable + '\n\n' : '';
      }

      if (/^H[1-6]$/.test(tag)) {
        const level = Number(tag.charAt(1));
        const content = renderChildren(node, ctx).trim();
        return content ? '\n\n' + '#'.repeat(level) + ' ' + content + '\n\n' : '';
      }

      if (tag === 'P') {
        const content = renderChildren(node, ctx).trim();
        return content ? '\n\n' + content + '\n\n' : '';
      }

      if (tag === 'BR') {
        return '\n';
      }

      if (tag === 'HR') {
        return '\n\n---\n\n';
      }

      if (tag === 'STRONG' || tag === 'B') {
        const content = renderChildren(node, ctx).trim();
        return content ? '**' + content + '**' : '';
      }

      if (tag === 'EM' || tag === 'I') {
        const content = renderChildren(node, ctx).trim();
        return content ? '*' + content + '*' : '';
      }

      if (tag === 'DEL' || tag === 'S') {
        const content = renderChildren(node, ctx).trim();
        return content ? '~~' + content + '~~' : '';
      }

      if (tag === 'A') {
        const href = node.getAttribute('href') || '';
        const label = renderChildren(node, ctx).trim() || href;
        if (!href || href.startsWith('javascript:')) return label;
        return '[' + label + '](' + href + ')';
      }

      if (tag === 'BLOCKQUOTE') {
        const inner = renderChildren(node, ctx).trim();
        if (!inner) return '';
        const quoted = inner
          .split('\n')
          .map((line) => '> ' + line)
          .join('\n');
        return '\n\n' + quoted + '\n\n';
      }

      if (tag === 'UL' || tag === 'OL') {
        const isOrdered = tag === 'OL';
        const depth = ctx.listDepth || 0;
        const indent = '  '.repeat(depth);
        const lines = [];
        let itemIndex = parseInt(node.getAttribute('start') || '1', 10) || 1;

        for (let child = node.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === 1 && child.tagName.toUpperCase() === 'LI') {
            const bullet = isOrdered ? itemIndex++ + '. ' : '- ';
            const rawItem = renderChildren(child, { ...ctx, listDepth: depth + 1 }).trim();
            const itemLines = rawItem.split('\n');
            const formatted = itemLines
              .map((line, i) => (i === 0 ? indent + bullet + line : indent + '  ' + line))
              .join('\n');
            lines.push(formatted);
          }
        }
        return lines.length ? '\n\n' + lines.join('\n') + '\n\n' : '';
      }

      // Skip decorative code-block headers that only hold language name + copy button
      if (tag === 'DIV') {
        const hasCodeChild = node.querySelector && node.querySelector(':scope > pre');
        if (hasCodeChild) {
          // Render only the <pre> child to avoid duplicating language header text
          const preEl = node.querySelector(':scope > pre');
          const codeEl = preEl.querySelector('code');
          const lang = detectCodeLanguage(node, codeEl || preEl);
          const codeText = codeEl ? codeEl.textContent : preEl.textContent;
          return '\n\n' + formatFencedCode(codeText, lang) + '\n\n';
        }
      }

      const content = renderChildren(node, ctx);
      if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') {
        return content ? '\n' + content + '\n' : '';
      }
      return content;
    }

    const raw = renderNode(rootEl, { inPre: false, listDepth: 0 });
    return raw
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Format an entire parsed conversation into clean Markdown.
   */
  function conversationToMarkdown(conversation) {
    const title = conversation.title || 'AI Conversation';
    const platformLabel = conversation.platformLabel || conversation.platform || 'AI Chat';
    const exportedAt = conversation.exportedAt || new Date().toISOString();
    const url = conversation.url || '';
    const turns = Array.isArray(conversation.turns) ? conversation.turns : [];

    const headerLines = [
      '# ' + title,
      '',
      '- **Platform**: ' + platformLabel,
      '- **Exported**: ' + exportedAt
    ];
    if (url) {
      headerLines.push('- **Source**: ' + url);
    }
    headerLines.push('- **Turns**: ' + turns.length);
    headerLines.push('');
    headerLines.push('---');

    const bodySections = turns.map((turn) => {
      const roleHeading = turn.role === 'user' ? '## User' : '## ' + platformLabel;
      const md = (turn.markdown || turn.text || '').trim();
      return roleHeading + '\n\n' + md;
    });

    return headerLines.join('\n') + '\n\n' + bodySections.join('\n\n---\n\n') + '\n';
  }

  ns.MarkdownConverter = {
    domToMarkdown,
    tableToMarkdown,
    conversationToMarkdown,
    detectCodeLanguage
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
