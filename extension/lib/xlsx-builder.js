/**
 * ChatTable — Pure JS OOXML (.xlsx) Workbook Builder (Zero Dependencies, MV3 CSP Safe)
 * Generates valid SpreadsheetML workbooks with:
 * - Single & multi-sheet support (Sheet1, Sheet2, ...)
 * - Full UTF-8 / Korean / CJK / Emoji support via xl/sharedStrings.xml
 * - colspan & rowspan preservation via <mergeCells>
 * - Styled header rows, borders, text wrapping, and CJK-aware column auto-width
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  const INVALID_XML_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

  function escapeXml(value) {
    return String(value == null ? '' : value)
      .replace(INVALID_XML_CHARS, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Convert 0-based column index to Excel column letters (0 -> A, 25 -> Z, 26 -> AA).
   */
  function colIndexToLetter(index) {
    let n = index + 1;
    let letters = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      letters = String.fromCharCode(65 + rem) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  }

  function cellRef(rowIdx, colIdx) {
    return colIndexToLetter(colIdx) + (rowIdx + 1);
  }

  /**
   * Sanitize Excel worksheet name (max 31 chars, no : \ / ? * [ ], unique across workbook).
   */
  function sanitizeSheetName(rawName, fallbackIndex, usedNames) {
    let name = String(rawName || '')
      .replace(INVALID_XML_CHARS, '')
      .replace(/[:\\/?*\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '');

    if (!name) {
      name = 'Sheet' + (fallbackIndex + 1);
    }
    if (name.length > 31) {
      name = name.slice(0, 31).trim();
    }

    let candidate = name;
    let suffix = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      const tag = ' (' + suffix + ')';
      candidate = name.slice(0, Math.max(1, 31 - tag.length)) + tag;
      suffix++;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  /**
   * Estimate display width in Excel character units (CJK/Korean characters count as 2).
   */
  function estimateDisplayWidth(text) {
    const lines = String(text || '').split(/\r?\n/);
    let maxLineWidth = 0;
    for (const line of lines) {
      let width = 0;
      for (const ch of line) {
        const cp = ch.codePointAt(0);
        // Hangul, CJK Unified Ideographs, Hiragana, Katakana, Fullwidth Forms
        if (
          (cp >= 0x1100 && cp <= 0x11ff) ||
          (cp >= 0x2e80 && cp <= 0x9fff) ||
          (cp >= 0xac00 && cp <= 0xd7af) ||
          (cp >= 0xf900 && cp <= 0xfaff) ||
          (cp >= 0xff00 && cp <= 0xff60) ||
          cp >= 0x1f300
        ) {
          width += 2.1;
        } else {
          width += 1.05;
        }
      }
      if (width > maxLineWidth) {
        maxLineWidth = width;
      }
    }
    return maxLineWidth;
  }

  /**
   * Detect plain finite numeric values while preserving leading-zero identifiers
   * (e.g. "00123", "010-1234-5678", dates, percentages, currency strings remain text).
   */
  function parsePureNumber(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw;
    }
    if (typeof raw !== 'string') {
      return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    // Reject leading zeros on integers like "007" or "0123"
    if (/^[+-]?0\d+$/.test(trimmed)) {
      return null;
    }
    // Accept plain signed integer or decimal (max 15 significant digits to avoid IEEE-754 precision loss on IDs)
    if (!/^[+-]?(?:\d+|\d*\.\d+)$/.test(trimmed)) {
      return null;
    }
    const digitCount = trimmed.replace(/[^0-9]/g, '').length;
    if (digitCount > 15) {
      return null;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }

  function createSharedStringsCollector() {
    const indexMap = new Map();
    const strings = [];
    let totalCount = 0;

    return {
      add(str) {
        const s = String(str == null ? '' : str).replace(INVALID_XML_CHARS, '');
        totalCount++;
        if (indexMap.has(s)) {
          return indexMap.get(s);
        }
        const idx = strings.length;
        indexMap.set(s, idx);
        strings.push(s);
        return idx;
      },
      toXml() {
        const items = strings
          .map((s) => {
            const needsPreserve = /^\s|\s$|\n|\t|  /.test(s);
            const spaceAttr = needsPreserve ? ' xml:space="preserve"' : '';
            return '<si><t' + spaceAttr + '>' + escapeXml(s) + '</t></si>';
          })
          .join('');
        return (
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
          'count="' + totalCount + '" uniqueCount="' + strings.length + '">' +
          items +
          '</sst>'
        );
      }
    };
  }

  function buildStylesXml() {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2">' +
        '<font><sz val="11"/><color rgb="FF111827"/><name val="Malgun Gothic"/></font>' +
        '<font><b/><sz val="11"/><color rgb="FF111827"/><name val="Malgun Gothic"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
        '<fill><patternFill patternType="none"/></fill>' +
        '<fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
        '<border><left/><right/><top/><bottom/><diagonal/></border>' +
        '<border>' +
          '<left style="thin"><color rgb="FFD1D5DB"/></left>' +
          '<right style="thin"><color rgb="FFD1D5DB"/></right>' +
          '<top style="thin"><color rgb="FFD1D5DB"/></top>' +
          '<bottom style="thin"><color rgb="FFD1D5DB"/></bottom>' +
          '<diagonal/>' +
        '</border>' +
      '</borders>' +
      '<cellStyleXfs count="1">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
      '</cellStyleXfs>' +
      '<cellXfs count="4">' +
        // 0: Default unstyled
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        // 1: Normal table body text cell
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">' +
          '<alignment vertical="center" wrapText="1"/>' +
        '</xf>' +
        // 2: Header cell (bold + light indigo fill + centered vertically)
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
          '<alignment horizontal="center" vertical="center" wrapText="1"/>' +
        '</xf>' +
        // 3: Numeric body cell
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">' +
          '<alignment horizontal="right" vertical="center"/>' +
        '</xf>' +
      '</cellXfs>' +
      '<cellStyles count="1">' +
        '<cellStyle name="Normal" xfId="0" builtinId="0"/>' +
      '</cellStyles>' +
      '</styleSheet>'
    );
  }

  function buildWorksheetXml(sheet, sharedStrings) {
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const headerRowCount = Math.max(0, Number(sheet.headerRowCount || 0));
    const merges = Array.isArray(sheet.merges) ? sheet.merges : [];

    // Determine exact rectangular dimensions
    const rowCount = Math.max(1, rows.length);
    let colCount = 1;
    for (const row of rows) {
      if (Array.isArray(row) && row.length > colCount) {
        colCount = row.length;
      }
    }
    for (const m of merges) {
      if (m && m.e) {
        if (m.e.c + 1 > colCount) colCount = m.e.c + 1;
      }
    }

    // Track cells that are covered by a merge (excluding the top-left anchor cell)
    const coveredCells = new Set();
    const validMerges = [];
    for (const m of merges) {
      if (!m || !m.s || !m.e) continue;
      const r1 = Math.max(0, Math.min(rowCount - 1, m.s.r));
      const c1 = Math.max(0, Math.min(colCount - 1, m.s.c));
      const r2 = Math.max(r1, Math.min(rowCount - 1, m.e.r));
      const c2 = Math.max(c1, Math.min(colCount - 1, m.e.c));
      if (r1 === r2 && c1 === c2) continue;
      validMerges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          if (r !== r1 || c !== c1) {
            coveredCells.add(r + ':' + c);
          }
        }
      }
    }

    // Compute auto column widths (ignoring wide horizontally-merged header titles)
    const colWidths = new Array(colCount).fill(10);
    const horizontalMergeAnchors = new Set(
      validMerges.filter((m) => m.e.c > m.s.c).map((m) => m.s.r + ':' + m.s.c)
    );

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      for (let c = 0; c < colCount; c++) {
        if (coveredCells.has(r + ':' + c)) continue;
        const val = row[c] == null ? '' : String(row[c]);
        let w = estimateDisplayWidth(val) + 3;
        if (horizontalMergeAnchors.has(r + ':' + c)) {
          // Distribute width across merged columns lightly
          const m = validMerges.find((item) => item.s.r === r && item.s.c === c);
          const span = m ? (m.e.c - m.s.c + 1) : 1;
          w = w / span;
        }
        if (w > colWidths[c]) {
          colWidths[c] = Math.min(52, Math.max(10, w));
        }
      }
    }

    const colsXml =
      '<cols>' +
      colWidths
        .map((w, idx) => {
          const n = idx + 1;
          return '<col min="' + n + '" max="' + n + '" width="' + w.toFixed(2) + '" customWidth="1"/>';
        })
        .join('') +
      '</cols>';

    // Build rows & cells
    const rowXmlParts = [];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const isHeader = r < headerRowCount;
      const cellParts = [];

      for (let c = 0; c < colCount; c++) {
        const ref = cellRef(r, c);
        const key = r + ':' + c;

        if (coveredCells.has(key)) {
          // Styled blank placeholder so borders render continuously across merged regions
          const styleId = isHeader ? 2 : 1;
          cellParts.push('<c r="' + ref + '" s="' + styleId + '"/>');
          continue;
        }

        const rawVal = c < row.length ? row[c] : '';
        const textVal = rawVal == null ? '' : String(rawVal);

        if (textVal === '') {
          const styleId = isHeader ? 2 : 1;
          cellParts.push('<c r="' + ref + '" s="' + styleId + '"/>');
        } else if (!isHeader) {
          const numVal = parsePureNumber(rawVal);
          if (numVal !== null) {
            cellParts.push('<c r="' + ref + '" s="3"><v>' + numVal + '</v></c>');
          } else {
            const sstIdx = sharedStrings.add(textVal);
            cellParts.push('<c r="' + ref + '" t="s" s="1"><v>' + sstIdx + '</v></c>');
          }
        } else {
          const sstIdx = sharedStrings.add(textVal);
          cellParts.push('<c r="' + ref + '" t="s" s="2"><v>' + sstIdx + '</v></c>');
        }
      }

      rowXmlParts.push('<row r="' + (r + 1) + '">' + cellParts.join('') + '</row>');
    }

    const dimensionRef = 'A1:' + cellRef(Math.max(0, rows.length - 1), colCount - 1);

    let mergeXml = '';
    if (validMerges.length > 0) {
      mergeXml =
        '<mergeCells count="' + validMerges.length + '">' +
        validMerges
          .map((m) => '<mergeCell ref="' + cellRef(m.s.r, m.s.c) + ':' + cellRef(m.e.r, m.e.c) + '"/>')
          .join('') +
        '</mergeCells>';
    }

    const sheetViewsXml =
      headerRowCount > 0 && rows.length > headerRowCount
        ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' +
          headerRowCount +
          '" topLeftCell="A' +
          (headerRowCount + 1) +
          '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="' + dimensionRef + '"/>' +
      sheetViewsXml +
      '<sheetFormatPr defaultRowHeight="18"/>' +
      colsXml +
      '<sheetData>' + rowXmlParts.join('') + '</sheetData>' +
      mergeXml +
      '</worksheet>'
    );
  }

  /**
   * Build a valid OOXML .xlsx binary (Uint8Array) from one or more sheets.
   * @param {Array<{name?: string, rows: string[][], merges?: Array, headerRowCount?: number}>} sheets
   * @returns {Uint8Array}
   */
  function buildWorkbook(sheets) {
    if (!ns.ZipBuilder) {
      throw new Error('ChatTable.ZipBuilder must be loaded before XlsxBuilder');
    }
    const inputSheets = Array.isArray(sheets) && sheets.length > 0
      ? sheets
      : [{ name: 'Sheet1', rows: [['']], merges: [], headerRowCount: 0 }];

    const sharedStrings = createSharedStringsCollector();
    const usedNames = new Set();
    const normalizedSheets = inputSheets.map((s, idx) => ({
      name: sanitizeSheetName(s.name || ('Sheet' + (idx + 1)), idx, usedNames),
      rows: s.rows || [['']],
      merges: s.merges || [],
      headerRowCount: s.headerRowCount != null ? s.headerRowCount : 1
    }));

    const worksheetFiles = normalizedSheets.map((sheet, idx) => ({
      path: 'xl/worksheets/sheet' + (idx + 1) + '.xml',
      relTarget: 'worksheets/sheet' + (idx + 1) + '.xml',
      rId: 'rId' + (idx + 1),
      sheetId: idx + 1,
      name: sheet.name,
      xml: buildWorksheetXml(sheet, sharedStrings)
    }));

    const stylesRelId = 'rId' + (worksheetFiles.length + 1);
    const sharedStringsRelId = 'rId' + (worksheetFiles.length + 2);

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      worksheetFiles
        .map(
          (w) =>
            '<Override PartName="/' + w.path + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        )
        .join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      '</Types>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' +
      worksheetFiles
        .map(
          (w) =>
            '<sheet name="' + escapeXml(w.name) + '" sheetId="' + w.sheetId + '" r:id="' + w.rId + '"/>'
        )
        .join('') +
      '</sheets>' +
      '</workbook>';

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      worksheetFiles
        .map(
          (w) =>
            '<Relationship Id="' + w.rId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="' + w.relTarget + '"/>'
        )
        .join('') +
      '<Relationship Id="' + stylesRelId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="' + sharedStringsRelId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' +
      '</Relationships>';

    const zipEntries = [
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
      { name: 'xl/styles.xml', data: buildStylesXml() },
      { name: 'xl/sharedStrings.xml', data: sharedStrings.toXml() }
    ];

    for (const wf of worksheetFiles) {
      zipEntries.push({ name: wf.path, data: wf.xml });
    }

    return ns.ZipBuilder.createZip(zipEntries);
  }

  function buildSingleSheet(tableData, sheetName) {
    return buildWorkbook([
      {
        name: sheetName || 'Sheet1',
        rows: tableData.rows || [],
        merges: tableData.merges || [],
        headerRowCount: tableData.headerRowCount != null ? tableData.headerRowCount : 1
      }
    ]);
  }

  function buildMultiSheet(tables) {
    const sheets = (tables || []).map((t, idx) => ({
      name: 'Sheet' + (idx + 1),
      rows: t.rows || [],
      merges: t.merges || [],
      headerRowCount: t.headerRowCount != null ? t.headerRowCount : 1
    }));
    return buildWorkbook(sheets);
  }

  ns.XlsxBuilder = {
    buildWorkbook,
    buildSingleSheet,
    buildMultiSheet,
    colIndexToLetter,
    sanitizeSheetName,
    escapeXml
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
