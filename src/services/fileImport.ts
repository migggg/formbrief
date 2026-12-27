import { File } from 'expo-file-system';
import { analyzeSurvey } from '../core/analyzer';
import { detectReportConfig } from '../core/detector';
import { parseCsvText, parseXlsxBase64 } from '../core/parser';
import { createReport } from '../db/repository';

export function cleanReportTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.(csv|xlsx|xls)$/i, '');
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'Imported Survey';
}

function getSafeFileName(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

function isOpaqueAndroidId(name: string): boolean {
  return /^(document|msf|raw|primary|\d+)([:\s_-]*\d+)?$/i.test(name);
}

export async function pickAndImportLocalFile(): Promise<string | null> {
  let picked: File | File[];
  try {
    picked = await File.pickFileAsync(undefined, '*/*');
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/cancel/i.test(msg)) {
      return null;
    }
    throw error;
  }

  const file = Array.isArray(picked) ? picked[0] : picked;
  if (!file) return null;

  const rawName = getSafeFileName(file.name);
  const lower = rawName.toLowerCase();

  let kind: 'csv' | 'xlsx' | 'xls' | null = null;
  if (lower.endsWith('.csv')) {
    kind = 'csv';
  } else if (lower.endsWith('.xlsx')) {
    kind = 'xlsx';
  } else if (lower.endsWith('.xls')) {
    kind = 'xls';
  }

  let cachedBase64: string | null = null;
  let cachedText: string | null = null;

  if (!kind) {
    cachedBase64 = await file.base64();
    const head = cachedBase64.slice(0, 12);

    if (head.startsWith('UEsD')) {
      kind = 'xlsx';
    } else if (head.startsWith('0M8R')) {
      kind = 'xls';
    } else if (
      head.startsWith('JVBERi') || // PDF
      head.startsWith('iVBOR') ||  // PNG
      head.startsWith('/9j/') ||   // JPEG
      head.startsWith('R0lG') ||   // GIF
      head.startsWith('UklGR')     // WebP / RIFF
    ) {
      throw new Error(
        `Unsupported file format (${rawName || 'selected file'}). Please pick a .csv, .xlsx, or .xls file.`
      );
    } else {
      cachedText = await file.text();
      if (cachedText.includes('\u0000') || cachedText.trim().length === 0) {
        throw new Error(
          `Unsupported file format (${rawName || 'selected file'}). Please pick a .csv, .xlsx, or .xls file.`
        );
      }
      kind = 'csv';
    }
  }

  const fileName =
    !rawName || isOpaqueAndroidId(rawName)
      ? `imported_survey.${kind}`
      : rawName;

  let rawTable;
  if (kind === 'csv') {
    const csvText = (cachedText ?? (await file.text())).replace(/^\uFEFF/, '');
    rawTable = parseCsvText(fileName, csvText);
  } else {
    try {
      rawTable = parseXlsxBase64(fileName, cachedBase64 ?? (await file.base64()));
    } catch {
      throw new Error(
        `Could not read "${fileName}" as an Excel spreadsheet. Make sure it is a valid .xlsx or .xls file.`
      );
    }
  }

  if (rawTable.headers.length === 0 || rawTable.rows.length === 0) {
    throw new Error(
      `"${fileName}" appears empty or has no data rows below the header.`
    );
  }

  const config = detectReportConfig(rawTable, true);
  const snapshot = analyzeSurvey(rawTable, config);

  return createReport({
    title: cleanReportTitle(fileName),
    sourceType: 'local',
    sourceRef: fileName,
    rawFilePath: file.uri,
    rawTable,
    config,
    snapshot,
  });
}