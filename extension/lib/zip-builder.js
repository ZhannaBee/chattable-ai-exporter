/**
 * ChatTable — Pure JS ZIP Builder (Zero Dependencies, MV3 CSP Safe)
 * Builds standards-compliant ZIP archives (STORE method, IEEE 802.3 CRC-32, UTF-8 filenames).
 * Compatible with Microsoft Excel, Google Sheets, Apple Numbers, LibreOffice, and Python zipfile.
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  // Precompute IEEE 802.3 CRC-32 lookup table
  const CRC32_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC32_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function toDosDateTime(date) {
    const d = date instanceof Date ? date : new Date();
    const year = Math.max(1980, Math.min(2107, d.getFullYear()));
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      ((d.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((d.getMonth() + 1) & 0x0f) << 5) |
      (d.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function toUint8Array(data) {
    if (data instanceof Uint8Array) {
      return data;
    }
    if (data instanceof ArrayBuffer) {
      return new Uint8Array(data);
    }
    return new TextEncoder().encode(String(data));
  }

  /**
   * Build a ZIP archive from an array of { name: string, data: string | Uint8Array }.
   * @param {Array<{name: string, data: string | Uint8Array}>} files
   * @param {Date} [timestamp]
   * @returns {Uint8Array}
   */
  function createZip(files, timestamp) {
    const encoder = new TextEncoder();
    const { dosTime, dosDate } = toDosDateTime(timestamp || new Date());
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const normalizedName = String(file.name).replace(/^\/+/, '').replace(/\\/g, '/');
      const nameBytes = encoder.encode(normalizedName);
      const dataBytes = toUint8Array(file.data);
      const checksum = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // Local file header signature
      lv.setUint16(4, 20, true);         // Version needed to extract (2.0)
      lv.setUint16(6, 0x0800, true);     // General purpose bit flag: UTF-8 filename
      lv.setUint16(8, 0, true);          // Compression method: 0 (STORE)
      lv.setUint16(10, dosTime, true);   // Last mod file time
      lv.setUint16(12, dosDate, true);   // Last mod file date
      lv.setUint32(14, checksum, true);  // CRC-32
      lv.setUint32(18, size, true);      // Compressed size
      lv.setUint32(22, size, true);      // Uncompressed size
      lv.setUint16(26, nameBytes.length, true); // File name length
      lv.setUint16(28, 0, true);         // Extra field length
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      // Central Directory Header (46 bytes + filename)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // Central file header signature
      cv.setUint16(4, 20, true);         // Version made by
      cv.setUint16(6, 20, true);         // Version needed to extract
      cv.setUint16(8, 0x0800, true);     // General purpose bit flag: UTF-8
      cv.setUint16(10, 0, true);         // Compression method: 0 (STORE)
      cv.setUint16(12, dosTime, true);   // Last mod file time
      cv.setUint16(14, dosDate, true);   // Last mod file date
      cv.setUint32(16, checksum, true);  // CRC-32
      cv.setUint32(20, size, true);      // Compressed size
      cv.setUint32(24, size, true);      // Uncompressed size
      cv.setUint16(28, nameBytes.length, true); // File name length
      cv.setUint16(30, 0, true);         // Extra field length
      cv.setUint16(32, 0, true);         // File comment length
      cv.setUint16(34, 0, true);         // Disk number start
      cv.setUint16(36, 0, true);         // Internal file attributes
      cv.setUint32(38, 0, true);         // External file attributes
      cv.setUint32(42, offset, true);    // Relative offset of local header
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const part of centralParts) {
      centralSize += part.length;
    }

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);       // EOCD signature
    ev.setUint16(4, 0, true);                // Number of this disk
    ev.setUint16(6, 0, true);                // Disk where central directory starts
    ev.setUint16(8, files.length, true);     // Total entries on this disk
    ev.setUint16(10, files.length, true);    // Total entries
    ev.setUint32(12, centralSize, true);     // Size of central directory
    ev.setUint32(16, centralOffset, true);   // Offset of start of central directory
    ev.setUint16(20, 0, true);               // Comment length

    const totalSize = centralOffset + centralSize + eocd.length;
    const output = new Uint8Array(totalSize);
    let cursor = 0;
    for (const part of localParts) {
      output.set(part, cursor);
      cursor += part.length;
    }
    for (const part of centralParts) {
      output.set(part, cursor);
      cursor += part.length;
    }
    output.set(eocd, cursor);
    return output;
  }

  ns.ZipBuilder = {
    crc32,
    createZip
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
