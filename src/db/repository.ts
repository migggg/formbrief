import type { PaperSizeKey } from '../constants/defaults';
import type { DatasetMode } from '../core/analysisRunner';
import type { RawTable, ReportConfig, SurveySnapshot } from '../core/types';
import { initDatabase } from './schema';

export type ReportSourceType = 'local' | 'drive' | 'sample';
export type RespondentFormat = 'list' | 'table';

export interface PresetRecord {
  id: string;
  name: string;
  orgTitle: string;
  footerText: string;
  accentColor: string;
  paperSize: PaperSizeKey;
  logoUri: string | null;
  isDefault: boolean;
}

export interface ReportSummaryItem {
  id: string;
  title: string;
  sourceType: ReportSourceType;
  presetId: string | null;
  respondentCount: number;
  modeOverride: DatasetMode | null;
  updatedAt: string;
}

export interface ReportRecord {
  id: string;
  title: string;
  sourceType: ReportSourceType;
  sourceRef: string | null;
  rawFilePath: string | null;
  presetId: string | null;
  respondentCount: number;
  groupingEnabled: boolean;
  includeRespondents: boolean;
  respondentFormat: RespondentFormat;
  modeOverride: DatasetMode | null;
  rawTable: RawTable;
  config: ReportConfig;
  snapshot: SurveySnapshot;
  createdAt: string;
  updatedAt: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export interface DriveSourceRecord {
  id: string;
  folderId: string;
  folderLabel: string;
  sourceUrl: string;
  cachedListing: DriveFileItem[];
  lastSyncedAt: string;
}

interface RawPresetRow {
  id: string;
  name: string;
  org_title: string;
  footer_text: string;
  accent_color: string;
  paper_size: string;
  logo_uri: string | null;
  is_default: number;
}

interface RawReportSummaryRow {
  id: string;
  title: string;
  source_type: string;
  preset_id: string | null;
  respondent_count: number;
  mode_override: string | null;
  updated_at: string;
}

interface RawReportRow extends RawReportSummaryRow {
  source_ref: string | null;
  raw_file_path: string | null;
  grouping_enabled: number;
  include_respondents: number;
  respondent_format: string;
  raw_table_json: string;
  config_json: string;
  snapshot_json: string;
  created_at: string;
}

interface RawDriveSourceRow {
  id: string;
  folder_id: string;
  folder_label: string;
  source_url: string;
  cached_listing_json: string;
  last_synced_at: string;
}

function parseModeOverride(raw: string | null | undefined): DatasetMode | null {
  if (
    raw === 'survey' ||
    raw === 'money' ||
    raw === 'attendance' ||
    raw === 'explore'
  ) {
    return raw;
  }
  return null;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function mapPreset(row: RawPresetRow): PresetRecord {
  return {
    id: row.id,
    name: row.name,
    orgTitle: row.org_title,
    footerText: row.footer_text,
    accentColor: row.accent_color,
    paperSize: (row.paper_size as PaperSizeKey) || 'letter',
    logoUri: row.logo_uri,
    isDefault: row.is_default === 1,
  };
}

export function listPresets(): PresetRecord[] {
  const db = initDatabase();
  const rows = db.getAllSync<RawPresetRow>(
    'SELECT * FROM presets ORDER BY is_default DESC, name ASC'
  );
  return rows.map(mapPreset);
}

export function getPresetById(id: string): PresetRecord | null {
  const db = initDatabase();
  const row = db.getFirstSync<RawPresetRow>(
    'SELECT * FROM presets WHERE id = ?',
    [id]
  );
  return row ? mapPreset(row) : null;
}

export function getDefaultPreset(): PresetRecord | null {
  const db = initDatabase();
  const row = db.getFirstSync<RawPresetRow>(
    'SELECT * FROM presets ORDER BY is_default DESC, name ASC LIMIT 1'
  );
  return row ? mapPreset(row) : null;
}

export function savePreset(
  preset: Omit<PresetRecord, 'id'> & { id?: string }
): PresetRecord {
  const db = initDatabase();
  const id = preset.id ?? makeId('preset');

  if (preset.isDefault) {
    db.runSync('UPDATE presets SET is_default = 0');
  }

  db.runSync(
    `INSERT INTO presets (
      id, name, org_title, footer_text, accent_color, paper_size, logo_uri, is_default
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      org_title = excluded.org_title,
      footer_text = excluded.footer_text,
      accent_color = excluded.accent_color,
      paper_size = excluded.paper_size,
      logo_uri = excluded.logo_uri,
      is_default = excluded.is_default`,
    [
      id,
      preset.name,
      preset.orgTitle,
      preset.footerText,
      preset.accentColor,
      preset.paperSize,
      preset.logoUri,
      preset.isDefault ? 1 : 0,
    ]
  );

  return { ...preset, id };
}

export function deletePreset(id: string): void {
  const db = initDatabase();
  const existing = listPresets();
  if (existing.length <= 1) return;

  const target = existing.find((p) => p.id === id);
  db.runSync('DELETE FROM presets WHERE id = ?', [id]);

  if (target?.isDefault) {
    const fallback = existing.find((p) => p.id !== id);
    if (fallback) {
      db.runSync('UPDATE presets SET is_default = 1 WHERE id = ?', [fallback.id]);
    }
  }
}

export interface CreateReportInput {
  title: string;
  sourceType: ReportSourceType;
  sourceRef?: string | null;
  rawFilePath?: string | null;
  presetId?: string | null;
  modeOverride?: DatasetMode | null;
  rawTable: RawTable;
  config: ReportConfig;
  snapshot: SurveySnapshot;
}

export function createReport(input: CreateReportInput): string {
  const db = initDatabase();
  const id = makeId('rpt');
  const now = new Date().toISOString();
  const presetId = input.presetId ?? getDefaultPreset()?.id ?? null;

  db.runSync(
    `INSERT INTO reports (
      id, title, source_type, source_ref, raw_file_path, preset_id,
      respondent_count, grouping_enabled, include_respondents, respondent_format,
      mode_override, raw_table_json, config_json, snapshot_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.title,
      input.sourceType,
      input.sourceRef ?? null,
      input.rawFilePath ?? null,
      presetId,
      input.snapshot.totalRespondents,
      input.config.groupingEnabled ? 1 : 0,
      0,
      'table',
      input.modeOverride ?? null,
      JSON.stringify(input.rawTable),
      JSON.stringify(input.config),
      JSON.stringify(input.snapshot),
      now,
      now,
    ]
  );

  return id;
}

export function listReportSummaries(): ReportSummaryItem[] {
  const db = initDatabase();
  const rows = db.getAllSync<RawReportSummaryRow>(
    `SELECT id, title, source_type, preset_id, respondent_count, mode_override, updated_at
     FROM reports
     ORDER BY updated_at DESC`
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    sourceType: row.source_type as ReportSourceType,
    presetId: row.preset_id,
    respondentCount: row.respondent_count,
    modeOverride: parseModeOverride(row.mode_override),
    updatedAt: row.updated_at,
  }));
}

export function getReportById(id: string): ReportRecord | null {
  const db = initDatabase();
  const row = db.getFirstSync<RawReportRow>(
    'SELECT * FROM reports WHERE id = ?',
    [id]
  );
  if (!row) return null;

  return {
    id: row.id,
    title: row.title,
    sourceType: row.source_type as ReportSourceType,
    sourceRef: row.source_ref,
    rawFilePath: row.raw_file_path,
    presetId: row.preset_id,
    respondentCount: row.respondent_count,
    groupingEnabled: row.grouping_enabled === 1,
    includeRespondents: row.include_respondents === 1,
    respondentFormat: (row.respondent_format as RespondentFormat) || 'table',
    modeOverride: parseModeOverride(row.mode_override),
    rawTable: JSON.parse(row.raw_table_json) as RawTable,
    config: JSON.parse(row.config_json) as ReportConfig,
    snapshot: JSON.parse(row.snapshot_json) as SurveySnapshot,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function updateReportAnalysis(
  id: string,
  updates: {
    title: string;
    presetId: string | null;
    config: ReportConfig;
    snapshot: SurveySnapshot;
  }
): void {
  const db = initDatabase();
  const now = new Date().toISOString();

  db.runSync(
    `UPDATE reports
     SET title = ?,
         preset_id = ?,
         respondent_count = ?,
         grouping_enabled = ?,
         config_json = ?,
         snapshot_json = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      updates.title,
      updates.presetId,
      updates.snapshot.totalRespondents,
      updates.config.groupingEnabled ? 1 : 0,
      JSON.stringify(updates.config),
      JSON.stringify(updates.snapshot),
      now,
      id,
    ]
  );
}

export function updateReportModeOverride(
  id: string,
  modeOverride: DatasetMode | null
): void {
  const db = initDatabase();
  const now = new Date().toISOString();

  db.runSync(
    `UPDATE reports
     SET mode_override = ?,
         updated_at = ?
     WHERE id = ?`,
    [modeOverride, now, id]
  );
}

export function updateReportDisplayOptions(
  id: string,
  updates: {
    includeRespondents: boolean;
    respondentFormat: RespondentFormat;
  }
): void {
  const db = initDatabase();
  const now = new Date().toISOString();

  db.runSync(
    `UPDATE reports
     SET include_respondents = ?,
         respondent_format = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      updates.includeRespondents ? 1 : 0,
      updates.respondentFormat,
      now,
      id,
    ]
  );
}

export function deleteReport(id: string): void {
  const db = initDatabase();
  db.runSync('DELETE FROM reports WHERE id = ?', [id]);
}

export function upsertDriveSource(input: {
  folderId: string;
  folderLabel: string;
  sourceUrl: string;
  cachedListing: DriveFileItem[];
}): void {
  const db = initDatabase();
  const now = new Date().toISOString();

  db.runSync(
    `INSERT INTO drive_sources (
      id, folder_id, folder_label, source_url, cached_listing_json, last_synced_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(folder_id) DO UPDATE SET
      folder_label = excluded.folder_label,
      source_url = excluded.source_url,
      cached_listing_json = excluded.cached_listing_json,
      last_synced_at = excluded.last_synced_at`,
    [
      makeId('drv'),
      input.folderId,
      input.folderLabel,
      input.sourceUrl,
      JSON.stringify(input.cachedListing),
      now,
    ]
  );
}

export function listDriveSources(): DriveSourceRecord[] {
  const db = initDatabase();
  const rows = db.getAllSync<RawDriveSourceRow>(
    'SELECT * FROM drive_sources ORDER BY last_synced_at DESC'
  );

  return rows.map((row) => ({
    id: row.id,
    folderId: row.folder_id,
    folderLabel: row.folder_label,
    sourceUrl: row.source_url,
    cachedListing: JSON.parse(row.cached_listing_json) as DriveFileItem[],
    lastSyncedAt: row.last_synced_at,
  }));
}