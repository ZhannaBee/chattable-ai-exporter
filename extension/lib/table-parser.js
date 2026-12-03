/**
 * ChatTable — HTML <table> Parser with Full colspan / rowspan & UTF-8 Support
 * Converts any DOM <table> into a clean rectangular 2D matrix + OOXML merge ranges.
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  const IGNORED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'BUTTON', 'TEMPLATE']);

  function isHiddenElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute('data-chattable-ui')) return true;
    if (el.getAttribute('aria-hidden') === 'true') return true;
    if (el.hasAttribute('hidden')) return true;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (/\bsr-only\b|\bvisually-hidden\b/.test(cls)) return true;
    return false;
  }

  /**
   * Extract clean readable text from a table cell (<td> or <th>),
   * preserving intentional line breaks (<br>, <p>, <li>) while collapsing noisy whitespace.
   */
  function extractCellText(cellEl) {
    const parts = [];

    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        // Text node
        parts.push(node.nodeValue || '');
        return;
      }
      if (node.nodeType !== 1) return;

      const tag = node.tagName ? node.tagName.toUpperCase() : '';
      if (IGNORED_TAGS.has(tag) || isHiddenElement(node)) {
        return;
      }

      if (tag === 'BR') {
        parts.push('\n');
        return;
      }

      const isBlock = tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'TR' || tag === 'PRE';
      if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
        parts.push('\n');
      }
      if (tag === 'LI') {
        parts.push('• ');
      }

      for (let child = node.firstChild; child; child = child.nextSibling) {
        walk(child);
      }

      if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
        parts.push('\n');
      }
    }

    walk(cellEl);

    return parts
      .join('')
      .replace(/\u00A0/g, ' ')
      .split('\n')
      .map((line) => line.replace(/[ \t\r\f\v]+/g, ' ').trim())
      .filter((line, idx, arr) => line !== '' || (idx > 0 && idx < arr.length - 1 && arr[idx - 1] !== ''))
      .join('\n')
      .trim();
  }

  /**
   * Collect direct <tr> rows belonging to this table (excluding rows from nested sub-tables).
   */
  function collectTableRows(tableEl) {
    const orderedRows = [];
    const headerRows = new Set();

    function processSection(sectionEl, isHead) {
      const children = sectionEl.children || [];
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.tagName && child.tagName.toUpperCase() === 'TR') {
          orderedRows.push({ tr: child, section: sectionEl, isHead });
          if (isHead) headerRows.add(child);
        }
      }
    }

    const theadEls = [];
    const tbodyEls = [];
    const tfootEls = [];
    const directTrs = [];

    const children = tableEl.children || [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const tag = child.tagName ? child.tagName.toUpperCase() : '';
      if (tag === 'THEAD') theadEls.push(child);
      else if (tag === 'TBODY') tbodyEls.push(child);
      else if (tag === 'TFOOT') tfootEls.push(child);
      else if (tag === 'TR') directTrs.push(child);
    }

    for (const el of theadEls) processSection(el, true);
    for (const tr of directTrs) orderedRows.push({ tr, section: tableEl, isHead: false });
    for (const el of tbodyEls) processSection(el, false);
    for (const el of tfootEls) processSection(el, false);

    return { orderedRows, headerRows };
  }

  function getDirectCells(trEl) {
    const cells = [];
    const children = trEl.children || [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const tag = child.tagName ? child.tagName.toUpperCase() : '';
      if (tag === 'TD' || tag === 'TH') {
        cells.push(child);
      }
    }
    return cells;
  }

  function inferTableTitle(tableEl, index) {
    const caption = tableEl.querySelector ? tableEl.querySelector(':scope > caption') : null;
    if (caption && caption.textContent && caption.textContent.trim()) {
      return caption.textContent.trim().slice(0, 60);
    }
    // Check aria-label
    const ariaLabel = tableEl.getAttribute && tableEl.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) {
      return ariaLabel.trim().slice(0, 60);
    }
    // Look at immediately preceding heading sibling (if close)
    let prev = tableEl.previousElementSibling;
    if (!prev && tableEl.parentElement) {
      prev = tableEl.parentElement.previousElementSibling;
    }
    if (prev && /^H[1-6]$/.test(prev.tagName)) {
      const txt = prev.textContent.trim();
      if (txt) return txt.slice(0, 60);
    }
    return 'Table ' + (index + 1);
  }

  /**
   * Parse a DOM <table> into a normalized rectangular matrix with exact merge ranges.
   * @param {HTMLTableElement} tableEl
   * @param {number} [index=0]
   * @returns {{
   *   title: string,
   *   rows: string[][],
   *   headers: string[],
   *   headerRowCount: number,
   *   merges: Array<{s: {r: number, c: number}, e: {r: number, c: number}}>,
   *   rowCount: number,
   *   colCount: number
   * }}
   */
  function parseTable(tableEl, index) {
    const { orderedRows } = collectTableRows(tableEl);
    const totalRows = orderedRows.length;

    // Count remaining rows per section so rowspan="0" stays strictly within its section per HTML5 spec
    const sectionEndRow = new Map();
    for (let r = 0; r < totalRows; r++) {
      sectionEndRow.set(orderedRows[r].section, r);
    }

    // Dynamic occupancy grid: grid[r][c] = { occupied: boolean, value: string }
    const grid = Array.from({ length: totalRows }, () => []);
    const merges = [];
    let maxCols = 0;
    let headerRowCount = 0;

    for (let r = 0; r < totalRows; r++) {
      const { tr, section, isHead } = orderedRows[r];
      const cells = getDirectCells(tr);

      if (isHead) {
        headerRowCount = r + 1;
      }

      let c = 0;
      for (const cellEl of cells) {
        // Advance past slots already occupied by earlier rowspans
        while (grid[r][c] && grid[r][c].occupied) {
          c++;
        }

        const rawColSpan = parseInt(cellEl.getAttribute('colspan') || '1', 10);
        const rawRowSpan = parseInt(cellEl.getAttribute('rowspan') || '1', 10);

        const colSpan = Number.isFinite(rawColSpan) && rawColSpan > 0 ? Math.min(rawColSpan, 200) : 1;
        let rowSpan;
        if (rawRowSpan === 0) {
          // HTML spec: rowspan=0 spans to the end of its row group (thead/tbody/tfoot)
          rowSpan = (sectionEndRow.get(section) - r) + 1;
        } else if (Number.isFinite(rawRowSpan) && rawRowSpan > 0) {
          rowSpan = Math.min(rawRowSpan, totalRows - r);
        } else {
          rowSpan = 1;
        }

        const text = extractCellText(cellEl);

        // Fill occupancy grid
        for (let dr = 0; dr < rowSpan; dr++) {
          const targetRow = r + dr;
          if (!grid[targetRow]) {
            grid[targetRow] = [];
          }
          for (let dc = 0; dc < colSpan; dc++) {
            const targetCol = c + dc;
            grid[targetRow][targetCol] = {
              occupied: true,
              value: dr === 0 && dc === 0 ? text : ''
            };
          }
        }

        if (rowSpan > 1 || colSpan > 1) {
          merges.push({
            s: { r, c },
            e: { r: r + rowSpan - 1, c: c + colSpan - 1 }
          });
        }

        c += colSpan;
        if (c > maxCols) {
          maxCols = c;
        }
      }

      if (grid[r].length > maxCols) {
        maxCols = grid[r].length;
      }
    }

    // If no explicit <thead>, detect if row 0 is composed exclusively of <th> cells
    if (headerRowCount === 0 && totalRows > 0) {
      const firstRowCells = getDirectCells(orderedRows[0].tr);
      if (firstRowCells.length > 0 && firstRowCells.every((el) => el.tagName.toUpperCase() === 'TH')) {
        headerRowCount = 1;
      }
    }

    // Rectangularize rows
    const rows = grid.map((rowArr) => {
      const out = new Array(maxCols);
      for (let c = 0; c < maxCols; c++) {
        out[c] = rowArr[c] ? rowArr[c].value : '';
      }
      return out;
    });

    // Build flattened header summary (useful for previews & Markdown)
    const headers = rows.length > 0 ? rows[0].slice() : [];

    return {
      title: inferTableTitle(tableEl, index || 0),
      rows,
      headers,
      headerRowCount,
      merges,
      rowCount: rows.length,
      colCount: maxCols
    };
  }

  ns.TableParser = {
    parseTable,
    extractCellText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
