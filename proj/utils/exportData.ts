import type { ExportFormat, ProductDataItem } from '../types';

export const EXPORT_FORMATS: { value: ExportFormat; label: string; ext: string }[] = [
  { value: 'csv', label: 'CSV (.csv)', ext: 'csv' },
  { value: 'xlsx', label: 'Excel (.xlsx)', ext: 'xlsx' },
  { value: 'json', label: 'JSON (.json)', ext: 'json' },
  { value: 'tsv', label: 'Tab-separated (.tsv)', ext: 'tsv' },
];

type Header = keyof ProductDataItem;

const BASE_HEADERS: Header[] = [
  'Name', 'Description', 'Current_Price', 'Original_Price', 'Price_Prefix',
  'Price_Main_Display', 'Price_Suffix', 'Sales_Story', 'Disclaimer', 'Brand', 'Category',
];

/** Bilingual (Marché) layout, same order and header names as the approved sheet. */
const BILINGUAL_HEADERS: Header[] = [
  'Name', 'Name_French', 'Description', 'Description_French', 'Current_Price', 'Original_Price',
  'Price_Prefix', 'Price_Main_Display', 'Price_Suffix', 'Current_Price_French', 'Original_Price_French',
  'Price_Prefix_French', 'Price_Main_Display_French', 'Price_Suffix_French', 'Sales_Story', 'Sales_Story_French',
  'Disclaimer', 'Disclaimer_French', 'Brand', 'Brand_French', 'Category', 'Category_French',
];

export const isBilingual = (data: ProductDataItem[]): boolean =>
  data.some(i => BILINGUAL_HEADERS.some(h => h.endsWith('_French') && !!i[h]));

export const getExportHeaders = (data: ProductDataItem[], includePage: boolean): Header[] => {
  const headers: Header[] = isBilingual(data) ? [...BILINGUAL_HEADERS] : [...BASE_HEADERS];
  if (includePage) headers.unshift('Source_Page');
  return headers;
};

export const headerLabel = (h: Header): string =>
  h === 'Source_Page' ? 'Page' : h === 'Original_Price_French' ? 'OriginalPriceFrench' : h.replace(/_/g, ' ');

const cellText = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

// ---------- CSV / TSV ----------

const escapeCSV = (value: unknown): string => {
  let str = cellText(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const toCSV = (data: ProductDataItem[], includePage: boolean): string => {
  const headers = getExportHeaders(data, includePage);
  return [
    headers.map(headerLabel).join(','),
    ...data.map(item => headers.map(h => escapeCSV(item[h])).join(',')),
  ].join('\n');
};

export const toTSV = (data: ProductDataItem[], includePage: boolean): string => {
  const headers = getExportHeaders(data, includePage);
  const clean = (v: unknown) => cellText(v).replace(/[\t\r\n]+/g, ' ');
  return [
    headers.map(headerLabel).join('\t'),
    ...data.map(item => headers.map(h => clean(item[h])).join('\t')),
  ].join('\n');
};

export const toJSON = (data: ProductDataItem[], includePage: boolean): string => {
  const headers = getExportHeaders(data, includePage);
  const rows = data.map(item => {
    const row: Record<string, unknown> = {};
    headers.forEach(h => { row[h] = item[h] ?? ''; });
    return row;
  });
  return JSON.stringify(rows, null, 2);
};

// ---------- XLSX (dependency-free: minimal OOXML package in an uncompressed ZIP) ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const zipStore = (files: { name: string; content: string }[]): Uint8Array => {
  const enc = new TextEncoder();
  const entries = files.map(f => ({ nameBytes: enc.encode(f.name), data: enc.encode(f.content) }));

  let size = 22;
  for (const e of entries) size += 30 + e.nameBytes.length + e.data.length + 46 + e.nameBytes.length;

  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let p = 0;
  const offsets: number[] = [];
  const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
  const FLAGS = 0x0800; // UTF-8 file names

  for (const e of entries) {
    offsets.push(p);
    view.setUint32(p, 0x04034b50, true);
    view.setUint16(p + 4, 20, true);
    view.setUint16(p + 6, FLAGS, true);
    view.setUint16(p + 8, 0, true); // stored
    view.setUint16(p + 10, 0, true);
    view.setUint16(p + 12, DOS_DATE, true);
    view.setUint32(p + 14, crc32(e.data), true);
    view.setUint32(p + 18, e.data.length, true);
    view.setUint32(p + 22, e.data.length, true);
    view.setUint16(p + 26, e.nameBytes.length, true);
    view.setUint16(p + 28, 0, true);
    p += 30;
    out.set(e.nameBytes, p); p += e.nameBytes.length;
    out.set(e.data, p); p += e.data.length;
  }

  const cdStart = p;
  entries.forEach((e, i) => {
    view.setUint32(p, 0x02014b50, true);
    view.setUint16(p + 4, 20, true);
    view.setUint16(p + 6, 20, true);
    view.setUint16(p + 8, FLAGS, true);
    view.setUint16(p + 10, 0, true);
    view.setUint16(p + 12, 0, true);
    view.setUint16(p + 14, DOS_DATE, true);
    view.setUint32(p + 16, crc32(e.data), true);
    view.setUint32(p + 20, e.data.length, true);
    view.setUint32(p + 24, e.data.length, true);
    view.setUint16(p + 28, e.nameBytes.length, true);
    view.setUint16(p + 30, 0, true);
    view.setUint16(p + 32, 0, true);
    view.setUint16(p + 34, 0, true);
    view.setUint16(p + 36, 0, true);
    view.setUint32(p + 38, 0, true);
    view.setUint32(p + 42, offsets[i], true);
    p += 46;
    out.set(e.nameBytes, p); p += e.nameBytes.length;
  });

  view.setUint32(p, 0x06054b50, true);
  view.setUint16(p + 4, 0, true);
  view.setUint16(p + 6, 0, true);
  view.setUint16(p + 8, entries.length, true);
  view.setUint16(p + 10, entries.length, true);
  view.setUint32(p + 12, p - cdStart, true);
  view.setUint32(p + 16, cdStart, true);
  view.setUint16(p + 20, 0, true);
  return out;
};

const xmlEscape = (s: string): string =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const colName = (i: number): string => {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const COL_WIDTHS: Partial<Record<Header, number>> = {
  Name: 28, Description: 34, Sales_Story: 28, Disclaimer: 40,
  Name_French: 28, Description_French: 34, Sales_Story_French: 28, Disclaimer_French: 40, Source_Page: 8,
};

export const toXLSXBytes = (data: ProductDataItem[], includePage: boolean): Uint8Array => {
  const headers = getExportHeaders(data, includePage);

  const cell = (r: number, c: number, text: string, style = 0): string => {
    if (!text) return '';
    return `<c r="${colName(c)}${r}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
  };

  const rows: string[] = [];
  rows.push(`<row r="1">${headers.map((h, c) => cell(1, c, headerLabel(h), 1)).join('')}</row>`);
  data.forEach((item, i) => {
    const r = i + 2;
    rows.push(`<row r="${r}">${headers.map((h, c) => cell(r, c, cellText(item[h]))).join('')}</row>`);
  });

  const cols = headers
    .map((h, c) => `<col min="${c + 1}" max="${c + 1}" width="${COL_WIDTHS[h] ?? 16}" customWidth="1"/>`)
    .join('');

  const sheet =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;

  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  return zipStore([
    {
      name: '[Content_Types].xml',
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        `</Types>`,
    },
    {
      name: '_rels/.rels',
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    },
    { name: 'xl/styles.xml', content: styles },
    { name: 'xl/worksheets/sheet1.xml', content: sheet },
  ]);
};

// ---------- Public API ----------

export interface ExportPayload {
  blob: Blob;
  extension: string;
}

export const buildExportBlob = (
  data: ProductDataItem[],
  format: ExportFormat,
  includePage: boolean
): ExportPayload => {
  switch (format) {
    case 'xlsx':
      return {
        blob: new Blob([toXLSXBytes(data, includePage).buffer as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        extension: 'xlsx',
      };
    case 'json':
      return { blob: new Blob([toJSON(data, includePage)], { type: 'application/json;charset=utf-8;' }), extension: 'json' };
    case 'tsv':
      return { blob: new Blob([toTSV(data, includePage)], { type: 'text/tab-separated-values;charset=utf-8;' }), extension: 'tsv' };
    case 'csv':
    default:
      return { blob: new Blob([toCSV(data, includePage)], { type: 'text/csv;charset=utf-8;' }), extension: 'csv' };
  }
};

/** Text for the clipboard. Excel isn't text, so it falls back to TSV (pastes straight into cells). */
export const buildClipboardText = (
  data: ProductDataItem[],
  format: ExportFormat,
  includePage: boolean
): string => {
  if (format === 'json') return toJSON(data, includePage);
  if (format === 'csv') return toCSV(data, includePage);
  return toTSV(data, includePage);
};

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
