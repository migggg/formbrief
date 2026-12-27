import { analyzeSurvey } from '../core/analyzer';
import { detectReportConfig } from '../core/detector';
import { parseCsvText, parseXlsxArrayBuffer } from '../core/parser';
import {
    createReport,
    upsertDriveSource,
    type DriveFileItem,
} from '../db/repository';
import { cleanReportTitle } from './fileImport';

export type ParsedDriveLink =
  | { kind: 'folder'; id: string; url: string }
  | { kind: 'sheet'; id: string; url: string }
  | { kind: 'file'; id: string; url: string };

const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

export function parseDriveUrl(rawInput: string): ParsedDriveLink | null {
  const input = rawInput.trim();
  if (!input) return null;

  let url = input;
  if (!/^https?:\/\//i.test(url)) {
    if (/^(drive|docs)\.google\.com\//i.test(url)) {
      url = `https://${url}`;
    } else {
      return null;
    }
  }

  const folderMatch =
    url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/drive\.google\.com\/(?:embedded)?folderview\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (folderMatch?.[1]) {
    return { kind: 'folder', id: folderMatch[1], url };
  }

  const sheetMatch = url.match(
    /docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/i
  );
  if (sheetMatch?.[1]) {
    return { kind: 'sheet', id: sheetMatch[1], url };
  }

  const fileMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) {
    return { kind: 'file', id: fileMatch[1], url };
  }

  return null;
}

function decodeHtml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .trim();
}

function inferMimeType(name: string, url: string): string {
  if (/docs\.google\.com\/spreadsheets\/d\//i.test(url)) {
    return GOOGLE_SHEET_MIME;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  return 'application/octet-stream';
}

export function isSupportedSpreadsheet(item: DriveFileItem): boolean {
  if (item.mimeType === GOOGLE_SHEET_MIME) return true;
  return /\.(csv|xlsx|xls)$/i.test(item.name);
}

export async function syncDriveFolder(
  folderId: string,
  sourceUrl: string
): Promise<{ folderLabel: string; files: DriveFileItem[] }> {
  const endpoint = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(
    folderId
  )}#list`;

  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(
      `Could not load Google Drive folder (HTTP ${response.status}). Make sure sharing is set to "Anyone with the link".`
    );
  }

  const html = await response.text();
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const rawTitle = titleMatch?.[1]
    ? decodeHtml(titleMatch[1]).replace(/\s*-\s*Google Drive$/i, '')
    : '';
  const folderLabel = rawTitle || `Drive Folder (${folderId.slice(0, 6)})`;

  const items: DriveFileItem[] = [];
  const seen = new Set<string>();
  const entryRegex =
    /<a[^>]+href="(https:\/\/(?:drive|docs)\.google\.com\/[^"]+)"[^>]*>[\s\S]*?<div[^>]*class="[^"]*flip-entry-title[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(html)) !== null) {
    const href = decodeHtml(match[1] ?? '');
    const title = decodeHtml((match[2] ?? '').replace(/<[^>]+>/g, ''));
    const parsed = parseDriveUrl(href);
    if (!parsed || parsed.kind === 'folder' || seen.has(parsed.id)) continue;

    seen.add(parsed.id);
    items.push({
      id: parsed.id,
      name: title || `Spreadsheet_${parsed.id.slice(0, 6)}.csv`,
      mimeType:
        parsed.kind === 'sheet'
          ? GOOGLE_SHEET_MIME
          : inferMimeType(title, href),
    });
  }

  const files = items.filter(isSupportedSpreadsheet);

  if (files.length === 0) {
    throw new Error(
      'No public CSV, Excel, or Google Sheets files found. Confirm the folder is shared as "Anyone with the link — Viewer" and contains supported files.'
    );
  }

  upsertDriveSource({
    folderId,
    folderLabel,
    sourceUrl,
    cachedListing: files,
  });

  return { folderLabel, files };
}

function assertNotHtmlResponse(text: string, fileName: string) {
  const sample = text.slice(0, 250).trim().toLowerCase();
  if (sample.startsWith('<!doctype html') || sample.startsWith('<html')) {
    throw new Error(
      `Google returned a web page instead of "${fileName}". Make sure the file sharing is set to "Anyone with the link — Viewer".`
    );
  }
}

export async function importDriveFileItem(
  item: DriveFileItem,
  sourceRef?: string
): Promise<string> {
  const isSheet = item.mimeType === GOOGLE_SHEET_MIME;
  const isCsv = isSheet || item.name.toLowerCase().endsWith('.csv');

  const downloadUrl = isSheet
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        item.id
      )}/export?format=csv`
    : `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
        item.id
      )}`;

  const response = await fetch(downloadUrl);
  if (!response.ok) {
    throw new Error(
      `Download failed for "${item.name}" (HTTP ${response.status}).`
    );
  }

  const fileName = isSheet
    ? item.name.toLowerCase().endsWith('.csv')
      ? item.name
      : `${item.name}.csv`
    : item.name;

  let rawTable;
  if (isCsv) {
    const text = await response.text();
    assertNotHtmlResponse(text, fileName);
    rawTable = parseCsvText(fileName, text);
  } else {
    const buffer = await response.arrayBuffer();
    const headBytes = new Uint8Array(buffer.slice(0, 64));
    const headText = String.fromCharCode(...Array.from(headBytes));
    assertNotHtmlResponse(headText, fileName);
    rawTable = parseXlsxArrayBuffer(fileName, buffer);
  }

  if (rawTable.headers.length === 0 || rawTable.rows.length === 0) {
    throw new Error(`"${fileName}" appears empty or has no data rows.`);
  }

  const config = detectReportConfig(rawTable, true);
  const snapshot = analyzeSurvey(rawTable, config);

  return createReport({
    title: cleanReportTitle(fileName),
    sourceType: 'drive',
    sourceRef: sourceRef ?? item.id,
    rawTable,
    config,
    snapshot,
  });
}

export async function importDirectDriveLink(
  parsed: Extract<ParsedDriveLink, { kind: 'sheet' | 'file' }>
): Promise<string> {
  const isSheet = parsed.kind === 'sheet';
  const item: DriveFileItem = {
    id: parsed.id,
    name: isSheet
      ? `Google_Sheet_${parsed.id.slice(0, 6)}.csv`
      : `Drive_File_${parsed.id.slice(0, 6)}.xlsx`,
    mimeType: isSheet ? GOOGLE_SHEET_MIME : 'application/octet-stream',
  };

  if (!isSheet) {
    const url = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
      parsed.id
    )}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Download failed (HTTP ${response.status}).`);
    }
    const disposition = response.headers.get('content-disposition') ?? '';
    const nameMatch = disposition.match(/filename="?([^";]+)"?/i);
    const detectedName = nameMatch?.[1] || 'drive_survey.csv';
    const isCsv = detectedName.toLowerCase().endsWith('.csv');

    const rawTable = isCsv
      ? (() => {
          throw new Error('__USE_TEXT__');
        })
      : null;
    void rawTable;

    if (isCsv) {
      const text = await response.text();
      assertNotHtmlResponse(text, detectedName);
      const table = parseCsvText(detectedName, text);
      if (table.headers.length === 0 || table.rows.length === 0) {
        throw new Error(`"${detectedName}" appears empty.`);
      }
      const config = detectReportConfig(table, true);
      const snapshot = analyzeSurvey(table, config);
      return createReport({
        title: cleanReportTitle(detectedName),
        sourceType: 'drive',
        sourceRef: parsed.url,
        rawTable: table,
        config,
        snapshot,
      });
    }

    const buffer = await response.arrayBuffer();
    const headText = String.fromCharCode(
      ...Array.from(new Uint8Array(buffer.slice(0, 64)))
    );
    assertNotHtmlResponse(headText, detectedName);

    let table;
    try {
      table = parseXlsxArrayBuffer(detectedName, buffer);
    } catch {
      const fallbackText = String.fromCharCode(...Array.from(new Uint8Array(buffer)));
      table = parseCsvText(detectedName, fallbackText);
    }

    if (table.headers.length === 0 || table.rows.length === 0) {
      throw new Error(`"${detectedName}" appears empty or unsupported.`);
    }

    const config = detectReportConfig(table, true);
    const snapshot = analyzeSurvey(table, config);
    return createReport({
      title: cleanReportTitle(detectedName),
      sourceType: 'drive',
      sourceRef: parsed.url,
      rawTable: table,
      config,
      snapshot,
    });
  }

  return importDriveFileItem(item, parsed.url);
}