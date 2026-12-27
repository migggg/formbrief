import * as SQLite from 'expo-sqlite';
import { SEED_PRESETS } from '../constants/defaults';

const DB_NAME = 'formbrief.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initialized = false;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
}

export function initDatabase(): SQLite.SQLiteDatabase {
  const db = getDatabase();
  if (initialized) return db;

  db.execSync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS presets (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      org_title TEXT NOT NULL,
      footer_text TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT '#1E3A5F',
      paper_size TEXT NOT NULL DEFAULT 'letter',
      logo_uri TEXT,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_ref TEXT,
      raw_file_path TEXT,
      preset_id TEXT,
      respondent_count INTEGER NOT NULL DEFAULT 0,
      grouping_enabled INTEGER NOT NULL DEFAULT 1,
      include_respondents INTEGER NOT NULL DEFAULT 0,
      respondent_format TEXT NOT NULL DEFAULT 'table',
      mode_override TEXT,
      raw_table_json TEXT NOT NULL,
      config_json TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (preset_id) REFERENCES presets(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS drive_sources (
      id TEXT PRIMARY KEY NOT NULL,
      folder_id TEXT NOT NULL UNIQUE,
      folder_label TEXT NOT NULL,
      source_url TEXT NOT NULL,
      cached_listing_json TEXT NOT NULL DEFAULT '[]',
      last_synced_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing databases created before mode_override was added
  const reportCols = db.getAllSync<{ name: string }>(
    'PRAGMA table_info(reports)'
  );
  if (!reportCols.some((c) => c.name === 'mode_override')) {
    db.execSync('ALTER TABLE reports ADD COLUMN mode_override TEXT;');
  }

  const countRow = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM presets'
  );

  if (!countRow || countRow.count === 0) {
    for (const preset of SEED_PRESETS) {
      db.runSync(
        `INSERT INTO presets (
          id, name, org_title, footer_text, accent_color, paper_size, logo_uri, is_default
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          preset.id,
          preset.name,
          preset.orgTitle,
          preset.footerText,
          preset.accentColor,
          preset.paperSize,
          null,
          preset.isDefault ? 1 : 0,
        ]
      );
    }
  }

  initialized = true;
  return db;
}