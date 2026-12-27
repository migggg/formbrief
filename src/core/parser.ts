import Papa from 'papaparse';
import { read, utils } from 'xlsx';
import type { RawTable } from './types';

function normalizeGrid(fileName: string, grid: unknown[][]): RawTable {
  const cleaned = grid
    .map((row) =>
      Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  if (cleaned.length === 0) {
    return { fileName, headers: [], rows: [] };
  }

  const headers = cleaned[0] ?? [];
  const columnCount = headers.length;
  const rows = cleaned.slice(1).map((row) => {
    const padded = new Array<string>(columnCount).fill('');
    for (let i = 0; i < columnCount; i++) {
      padded[i] = row[i] ?? '';
    }
    return padded;
  });

  return { fileName, headers, rows };
}

export function parseCsvText(fileName: string, csvText: string): RawTable {
  const parsed = Papa.parse<string[]>(csvText, {
    header: false,
    skipEmptyLines: 'greedy',
  });

  return normalizeGrid(fileName, parsed.data);
}

export function parseXlsxBase64(
  fileName: string,
  base64: string,
  sheetIndex = 0
): RawTable {
  const workbook = read(base64, { type: 'base64' });
  const sheetName = workbook.SheetNames[sheetIndex];
  if (!sheetName) {
    return { fileName, headers: [], rows: [] };
  }
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return { fileName, headers: [], rows: [] };
  }
  const grid = utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  return normalizeGrid(fileName, grid);
}

export function parseXlsxArrayBuffer(
  fileName: string,
  buffer: ArrayBuffer,
  sheetIndex = 0
): RawTable {
  const workbook = read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[sheetIndex];
  if (!sheetName) {
    return { fileName, headers: [], rows: [] };
  }
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return { fileName, headers: [], rows: [] };
  }
  const grid = utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  return normalizeGrid(fileName, grid);
}