/**
 * ChatTable — RFC 4180 CSV Builder with UTF-8 BOM (Zero Dependencies)
 * Preserves Korean / CJK / UTF-8 characters when opened directly in Excel on Windows & macOS.
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});
  const UTF8_BOM = '\uFEFF';

  function escapeCsvField(value) {
    const str = value == null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Convert a 2D row array (or parsed TableData object) to UTF-8 BOM CSV string.
   * @param {Array<Array<string>> | {rows: Array<Array<string>>}} tableOrRows
   * @param {{includeBom?: boolean, delimiter?: string}} [options]
   * @returns {string}
   */
  function buildCsv(tableOrRows, options) {
    const opts = options || {};
    const includeBom = opts.includeBom !== false;
    const delimiter = opts.delimiter || ',';
    const rows = Array.isArray(tableOrRows)
      ? tableOrRows
      : (tableOrRows && Array.isArray(tableOrRows.rows) ? tableOrRows.rows : []);

    const lines = rows.map((row) =>
      (Array.isArray(row) ? row : [])
        .map((cell) => {
          const str = cell == null ? '' : String(cell);
          if (str.includes(delimiter) || /[",\r\n]/.test(str)) {
            return '"' + str.replace(/"/g, '""') + '"';
          }
          return str;
        })
        .join(delimiter)
    );

    const body = lines.join('\r\n');
    return (includeBom ? UTF8_BOM : '') + body;
  }

  function buildCsvBytes(tableOrRows, options) {
    return new TextEncoder().encode(buildCsv(tableOrRows, options));
  }

  ns.CsvBuilder = {
    UTF8_BOM,
    escapeCsvField,
    buildCsv,
    buildCsvBytes
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
