import type { RawTable } from './types';

export type ExploreColumnType =
  | 'numeric'
  | 'date'
  | 'boolean'
  | 'category'
  | 'text'
  | 'id'
  | 'empty';

export type ExploreColumnFlag =
  | 'high_missing'
  | 'constant'
  | 'all_unique'
  | 'outliers_detected'
  | 'mixed_types';

export type ExploreTone = 'positive' | 'warning' | 'neutral';

export interface ExploreValueCount {
  value: string;
  count: number;
  percent: number;
}

export interface ExploreHistogramBin {
  min: number;
  max: number;
  label: string;
  count: number;
  percent: number;
}

export interface ExploreNumericStats {
  count: number;
  isPercent: boolean;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  outlierCount: number;
  histogram: ExploreHistogramBin[];
}

export interface ExplorePeriodCount {
  period: string;
  label: string;
  count: number;
}

export interface ExploreDateStats {
  count: number;
  earliest: string;
  latest: string;
  spanDays: number;
  granularity: 'day' | 'month';
  byPeriod: ExplorePeriodCount[];
}

export interface ExploreBooleanStats {
  trueCount: number;
  falseCount: number;
  trueLabel: string;
  falseLabel: string;
  truePercent: number;
}

export interface ExploreTextStats {
  avgLength: number;
  minLength: number;
  maxLength: number;
  sampleValues: string[];
}

export interface ExploreColumnProfile {
  index: number;
  header: string;
  inferredType: ExploreColumnType;
  filledCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  uniquenessPercent: number;
  topValues: ExploreValueCount[];
  numericStats?: ExploreNumericStats;
  dateStats?: ExploreDateStats;
  booleanStats?: ExploreBooleanStats;
  textStats?: ExploreTextStats;
  flags: ExploreColumnFlag[];
}

export interface ExploreTypeBreakdown {
  numeric: number;
  date: number;
  boolean: number;
  category: number;
  text: number;
  id: number;
  empty: number;
}

export interface ExploreSummary {
  rowCount: number;
  rawRowCount: number;
  blankRowCount: number;
  columnCount: number;
  totalCells: number;
  filledCells: number;
  missingCells: number;
  completenessPercent: number;
  duplicateRowCount: number;
  typeBreakdown: ExploreTypeBreakdown;
}

export interface ExploreInsight {
  id: string;
  tone: ExploreTone;
  headline: string;
  detail: string;
  metric?: string;
  columnIndex?: number;
}

export interface ExploreSnapshot {
  fileName: string;
  summary: ExploreSummary;
  columns: ExploreColumnProfile[];
  highlightedNumeric?: ExploreColumnProfile;
  highlightedCategory?: ExploreColumnProfile;
  highlightedDate?: ExploreColumnProfile;
  previewHeaders: string[];
  previewRows: string[][];
  headline: string;
  insights: ExploreInsight[];
}

const NOISE_RE = /^(?:-|–|—|n\/?a|na|none|nil|null)$/i;

const ID_HEADER_RE =
  /^(?:id|no\.?|#|num|number|index|idx|row|seq|sku|code|ref(?:erence)?)$|\b(student\s*id|employee\s*id|member\s*id|order\s*id|txn\s*id|ref(?:erence)?\s*(?:no\.?|#|number)|phone|mobile|tel(?:ephone)?|contact\s*(?:no\.?|#|number)|zip(?:\s*code)?|postal(?:\s*code)?|barcode|isbn|serial(?:\s*(?:no\.?|#|number))?)\b/i;

const NON_BOOL_HEADER_RE =
  /\b(qty|quantity|count|score|rating|rate|grade|points?|rank|level|age|year)\b/i;

const BOOL_TRUE_RE = /^(?:true|yes|y|✓|✔|☑)$/i;
const BOOL_FALSE_RE = /^(?:false|no|n|✗|✘|×)$/i;

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const PREVIEW_ROW_LIMIT = 8;
const MAX_TOP_VALUES = 5;
const MAX_HISTOGRAM_BINS = 6;
const DAY_MS = 86_400_000;

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function plural(
  count: number,
  singular: string,
  pluralForm = `${singular}s`
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function formatPct(value: number): string {
  return `${Math.round(value)}%`;
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Number.isInteger(value)) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const fixed = abs >= 100 ? value.toFixed(1) : value.toFixed(2);
  return fixed.replace(/\.?0+$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function isMissingCell(raw: string): boolean {
  const s = normalizeSpaces(raw);
  return !s || NOISE_RE.test(s);
}

function parseNumericCell(
  raw: string
): { value: number; isPercent: boolean } | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return null;
  // Reject leading-zero multi-digit identifiers / phone numbers like "09171234567" or "00123"
  if (/^0\d+$/.test(s)) return null;

  let working = s;
  let isPercent = false;
  if (working.endsWith('%')) {
    isPercent = true;
    working = working.slice(0, -1).trim();
  }

  let negative = false;
  if (working.startsWith('(') && working.endsWith(')')) {
    negative = true;
    working = working.slice(1, -1).trim();
  }

  working = working.replace(/,/g, '');
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(working)) return null;

  const parsed = Number(working);
  if (!Number.isFinite(parsed)) return null;

  return { value: negative ? -Math.abs(parsed) : parsed, isPercent };
}

function toValidDateIso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseDateIso(raw: string): string | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return null;

  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\b|[ T])/);
  if (m) {
    return toValidDateIso(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\b|[ T])/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (a > 12 && b <= 12) return toValidDateIso(y, b, a);
    return toValidDateIso(y, a, b);
  }

  const currentYear = new Date().getFullYear();

  m = s.match(
    /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{2,4}))?$/i
  );
  if (m) {
    const mo = MONTHS[(m[1] ?? '').toLowerCase()];
    const d = Number(m[2]);
    let y = m[3] ? Number(m[3]) : currentYear;
    if (y < 100) y += 2000;
    if (mo) return toValidDateIso(y, mo, d);
  }

  m = s.match(
    /^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:\s+(\d{2,4}))?$/i
  );
  if (m) {
    const d = Number(m[1]);
    const mo = MONTHS[(m[2] ?? '').toLowerCase()];
    let y = m[3] ? Number(m[3]) : currentYear;
    if (y < 100) y += 2000;
    if (mo) return toValidDateIso(y, mo, d);
  }

  return null;
}

function isoToUtcMs(iso: string): number {
  const parts = iso.split('-').map(Number);
  return Date.UTC(parts[0] ?? 0, (parts[1] ?? 1) - 1, parts[2] ?? 1);
}

function formatPeriodLabel(
  period: string,
  granularity: 'day' | 'month'
): string {
  const parts = period.split('-').map(Number);
  const year = parts[0] ?? 0;
  const monthName = MONTH_LABELS[(parts[1] ?? 1) - 1] ?? period;
  if (granularity === 'month') return `${monthName} ${year}`;
  return `${monthName} ${parts[2] ?? 1}`;
}

function computeQuantile(sorted: number[], q: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0] ?? 0;
  const pos = (n - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const loVal = sorted[lo] ?? 0;
  const hiVal = sorted[hi] ?? loVal;
  if (lo === hi) return loVal;
  return loVal + (hiVal - loVal) * (pos - lo);
}

function buildHistogram(
  sorted: number[],
  isPercent: boolean
): ExploreHistogramBin[] {
  const n = sorted.length;
  if (n === 0) return [];
  const suffix = isPercent ? '%' : '';
  const min = sorted[0] ?? 0;
  const max = sorted[n - 1] ?? min;

  if (min === max) {
    return [
      {
        min,
        max,
        label: `${formatCompactNumber(min)}${suffix}`,
        count: n,
        percent: 100,
      },
    ];
  }

  const binCount = Math.min(
    MAX_HISTOGRAM_BINS,
    Math.max(2, Math.round(Math.sqrt(n)))
  );
  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (const v of sorted) {
    let idx = Math.floor((v - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    counts[idx] = (counts[idx] ?? 0) + 1;
  }

  return counts.map((count, i) => {
    const bMin = min + i * width;
    const bMax = i === binCount - 1 ? max : min + (i + 1) * width;
    return {
      min: bMin,
      max: bMax,
      label: `${formatCompactNumber(bMin)}${suffix}–${formatCompactNumber(bMax)}${suffix}`,
      count,
      percent: (count / n) * 100,
    };
  });
}

function buildNumericStats(
  nums: number[],
  isPercent: boolean
): ExploreNumericStats {
  const sorted = [...nums].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const median = computeQuantile(sorted, 0.5);
  const min = sorted[0] ?? 0;
  const max = sorted[count - 1] ?? min;
  const range = max - min;
  const variance =
    sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const q1 = computeQuantile(sorted, 0.25);
  const q3 = computeQuantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outlierCount =
    iqr > 0
      ? sorted.filter((v) => v < lowerFence || v > upperFence).length
      : 0;

  return {
    count,
    isPercent,
    sum,
    mean,
    median,
    min,
    max,
    range,
    stdDev,
    q1,
    q3,
    iqr,
    outlierCount,
    histogram: buildHistogram(sorted, isPercent),
  };
}

function buildDateStats(isoDates: string[]): ExploreDateStats {
  const sorted = [...isoDates].sort((a, b) => a.localeCompare(b));
  const earliest = sorted[0] ?? '';
  const latest = sorted[sorted.length - 1] ?? earliest;
  const spanDays =
    earliest && latest
      ? Math.max(0, Math.round((isoToUtcMs(latest) - isoToUtcMs(earliest)) / DAY_MS))
      : 0;

  const uniqueDays = new Set(sorted).size;
  const granularity: 'day' | 'month' = uniqueDays > 31 ? 'month' : 'day';
  const periodMap = new Map<string, number>();

  for (const iso of sorted) {
    const period = granularity === 'month' ? iso.slice(0, 7) : iso;
    periodMap.set(period, (periodMap.get(period) ?? 0) + 1);
  }

  const byPeriod: ExplorePeriodCount[] = Array.from(periodMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, count]) => ({
      period,
      label: formatPeriodLabel(period, granularity),
      count,
    }));

  return {
    count: sorted.length,
    earliest,
    latest,
    spanDays,
    granularity,
    byPeriod,
  };
}

function isSequentialIntegers(sortedNums: number[]): boolean {
  if (sortedNums.length < 5) return false;
  for (let i = 0; i < sortedNums.length; i++) {
    const val = sortedNums[i];
    if (val === undefined || !Number.isInteger(val)) return false;
    if (i > 0 && val - (sortedNums[i - 1] ?? 0) !== 1) return false;
  }
  return true;
}

function detectBooleanColumn(
  header: string,
  values: string[]
): ExploreBooleanStats | null {
  if (values.length === 0) return null;

  let trueCount = 0;
  let falseCount = 0;
  let firstTrue = 'True';
  let firstFalse = 'False';
  let matchedAll = true;

  for (const v of values) {
    if (BOOL_TRUE_RE.test(v)) {
      if (trueCount === 0) firstTrue = v;
      trueCount++;
    } else if (BOOL_FALSE_RE.test(v)) {
      if (falseCount === 0) firstFalse = v;
      falseCount++;
    } else {
      matchedAll = false;
      break;
    }
  }

  if (matchedAll) {
    return {
      trueCount,
      falseCount,
      trueLabel: firstTrue,
      falseLabel: firstFalse,
      truePercent: (trueCount / values.length) * 100,
    };
  }

  // Handle strict 0/1 binary flags when header isn't a count/rating
  if (!NON_BOOL_HEADER_RE.test(header) && values.length >= 3) {
    let ones = 0;
    let zeros = 0;
    let binaryOnly = true;
    for (const v of values) {
      if (v === '1') ones++;
      else if (v === '0') zeros++;
      else {
        binaryOnly = false;
        break;
      }
    }
    if (binaryOnly && ones > 0 && zeros > 0) {
      return {
        trueCount: ones,
        falseCount: zeros,
        trueLabel: '1',
        falseLabel: '0',
        truePercent: (ones / values.length) * 100,
      };
    }
  }

  return null;
}

function buildTopValues(
  values: string[],
  totalFilled: number
): { topValues: ExploreValueCount[]; uniqueCount: number } {
  const freq = new Map<string, { display: string; count: number }>();
  for (const v of values) {
    const key = v.toLowerCase();
    const entry = freq.get(key);
    if (entry) {
      entry.count++;
    } else {
      freq.set(key, { display: v, count: 1 });
    }
  }

  const topValues: ExploreValueCount[] = Array.from(freq.values())
    .sort((a, b) => b.count - a.count || a.display.localeCompare(b.display))
    .slice(0, MAX_TOP_VALUES)
    .map((entry) => ({
      value: entry.display,
      count: entry.count,
      percent: totalFilled > 0 ? (entry.count / totalFilled) * 100 : 0,
    }));

  return { topValues, uniqueCount: freq.size };
}

function profileColumn(
  rawHeader: string,
  index: number,
  activeRows: string[][]
): ExploreColumnProfile {
  const header = normalizeSpaces(rawHeader) || `Column ${index + 1}`;
  const filledValues: string[] = [];

  for (const row of activeRows) {
    const cell = row[index] ?? '';
    if (!isMissingCell(cell)) {
      filledValues.push(normalizeSpaces(cell));
    }
  }

  const totalRows = activeRows.length;
  const filledCount = filledValues.length;
  const missingCount = totalRows - filledCount;
  const missingPercent = totalRows > 0 ? (missingCount / totalRows) * 100 : 0;

  if (filledCount === 0) {
    return {
      index,
      header,
      inferredType: 'empty',
      filledCount: 0,
      missingCount,
      missingPercent,
      uniqueCount: 0,
      uniquenessPercent: 0,
      topValues: [],
      flags: ['high_missing'],
    };
  }

  const { topValues, uniqueCount } = buildTopValues(filledValues, filledCount);
  const uniquenessPercent = (uniqueCount / filledCount) * 100;

  const flags: ExploreColumnFlag[] = [];
  if (missingPercent >= 20) flags.push('high_missing');
  if (uniqueCount === 1 && filledCount >= 2) flags.push('constant');
  if (uniqueCount === filledCount && filledCount >= 3) flags.push('all_unique');

  // Check boolean, numeric, date, id, category, text
  const booleanStats = detectBooleanColumn(header, filledValues);

  const parsedNums: number[] = [];
  let percentHits = 0;
  for (const v of filledValues) {
    const parsed = parseNumericCell(v);
    if (parsed !== null) {
      parsedNums.push(parsed.value);
      if (parsed.isPercent) percentHits++;
    }
  }
  const numericRatio = parsedNums.length / filledCount;

  const parsedDates: string[] = [];
  for (const v of filledValues) {
    const iso = parseDateIso(v);
    if (iso !== null) parsedDates.push(iso);
  }
  const dateRatio = parsedDates.length / filledCount;

  const avgLength =
    filledValues.reduce((sum, v) => sum + v.length, 0) / filledCount;
  const isIdHeader = ID_HEADER_RE.test(header);
  const sortedNums =
    numericRatio >= 0.8 ? [...parsedNums].sort((a, b) => a - b) : [];

  let inferredType: ExploreColumnType;
  let numericStats: ExploreNumericStats | undefined;
  let dateStats: ExploreDateStats | undefined;
  let finalBooleanStats: ExploreBooleanStats | undefined;
  let textStats: ExploreTextStats | undefined;

  if (booleanStats) {
    inferredType = 'boolean';
    finalBooleanStats = booleanStats;
  } else if (dateRatio >= 0.8) {
    inferredType = 'date';
    dateStats = buildDateStats(parsedDates);
    if (dateRatio < 1) flags.push('mixed_types');
  } else if (
    isIdHeader &&
    (uniquenessPercent >= 85 || numericRatio < 0.8 || /^0\d+$/.test(filledValues[0] ?? ''))
  ) {
    inferredType = 'id';
  } else if (numericRatio >= 0.8) {
    if (
      uniqueCount === filledCount &&
      isSequentialIntegers(sortedNums) &&
      !NON_BOOL_HEADER_RE.test(header)
    ) {
      inferredType = 'id';
    } else {
      inferredType = 'numeric';
      numericStats = buildNumericStats(
        parsedNums,
        percentHits / parsedNums.length >= 0.6
      );
      if (numericRatio < 1) flags.push('mixed_types');
      if (numericStats.outlierCount > 0 && numericStats.count >= 6) {
        flags.push('outliers_detected');
      }
    }
  } else if (
    uniqueCount === filledCount &&
    filledCount >= 5 &&
    avgLength <= 24 &&
    filledValues.every((v) => !/\s/.test(v))
  ) {
    inferredType = 'id';
  } else if (
    uniqueCount <= 20 &&
    avgLength <= 40 &&
    (uniquenessPercent <= 50 || (filledCount <= 10 && uniqueCount < filledCount))
  ) {
    inferredType = 'category';
  } else {
    inferredType = 'text';
    const lengths = filledValues.map((v) => v.length);
    const sampleValues: string[] = [];
    const seen = new Set<string>();
    for (const v of filledValues) {
      const k = v.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      sampleValues.push(v);
      if (sampleValues.length >= 3) break;
    }
    textStats = {
      avgLength,
      minLength: Math.min(...lengths),
      maxLength: Math.max(...lengths),
      sampleValues,
    };
  }

  return {
    index,
    header,
    inferredType,
    filledCount,
    missingCount,
    missingPercent,
    uniqueCount,
    uniquenessPercent,
    topValues,
    ...(numericStats ? { numericStats } : {}),
    ...(dateStats ? { dateStats } : {}),
    ...(finalBooleanStats ? { booleanStats: finalBooleanStats } : {}),
    ...(textStats ? { textStats } : {}),
    flags,
  };
}

function countDuplicateRows(rows: string[][]): number {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const key = row.map((cell) => normalizeSpaces(cell).toLowerCase()).join('\u001f');
    if (seen.has(key)) duplicates++;
    else seen.add(key);
  }
  return duplicates;
}

export function analyzeExplore(table: RawTable): ExploreSnapshot {
  const rawRowCount = table.rows.length;
  const activeRows = table.rows.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );
  const rowCount = activeRows.length;
  const blankRowCount = rawRowCount - rowCount;
  const columnCount = table.headers.length;

  const columns: ExploreColumnProfile[] = table.headers.map((header, index) =>
    profileColumn(header, index, activeRows)
  );

  const typeBreakdown: ExploreTypeBreakdown = {
    numeric: 0,
    date: 0,
    boolean: 0,
    category: 0,
    text: 0,
    id: 0,
    empty: 0,
  };
  let filledCells = 0;
  let missingCells = 0;

  for (const col of columns) {
    typeBreakdown[col.inferredType]++;
    filledCells += col.filledCount;
    missingCells += col.missingCount;
  }

  const totalCells = rowCount * columnCount;
  const completenessPercent =
    totalCells > 0 ? (filledCells / totalCells) * 100 : 0;
  const duplicateRowCount = countDuplicateRows(activeRows);

  // Pick standout columns for Bento hero cards
  const highlightedNumeric = [...columns]
    .filter(
      (c) => c.inferredType === 'numeric' && c.numericStats && c.numericStats.range > 0
    )
    .sort(
      (a, b) =>
        (b.numericStats?.count ?? 0) - (a.numericStats?.count ?? 0) ||
        (b.numericStats?.outlierCount ?? 0) - (a.numericStats?.outlierCount ?? 0)
    )[0];

  const highlightedCategory = [...columns]
    .filter(
      (c) =>
        c.inferredType === 'category' &&
        c.uniqueCount >= 2 &&
        c.uniqueCount <= 12
    )
    .sort(
      (a, b) =>
        b.filledCount - a.filledCount ||
        (b.topValues[0]?.percent ?? 0) - (a.topValues[0]?.percent ?? 0)
    )[0];

  const highlightedDate = [...columns]
    .filter((c) => c.inferredType === 'date' && c.dateStats)
    .sort((a, b) => (b.dateStats?.spanDays ?? 0) - (a.dateStats?.spanDays ?? 0))[0];

  const previewHeaders = columns.map((c) => c.header);
  const previewRows = activeRows
    .slice(0, PREVIEW_ROW_LIMIT)
    .map((row) => columns.map((_, idx) => normalizeSpaces(row[idx] ?? '')));

  const summary: ExploreSummary = {
    rowCount,
    rawRowCount,
    blankRowCount,
    columnCount,
    totalCells,
    filledCells,
    missingCells,
    completenessPercent,
    duplicateRowCount,
    typeBreakdown,
  };

  // Rule-based TL;DR insights
  const insights: ExploreInsight[] = [];
  let headline = 'Empty dataset — no rows to profile';

  if (rowCount === 0 || columnCount === 0) {
    insights.push({
      id: 'empty-dataset',
      tone: 'neutral',
      headline,
      detail: 'Make sure the file includes a header row and at least one non-empty data row.',
      metric: '0 rows',
    });
  } else {
    headline = `${plural(rowCount, 'row')} × ${plural(columnCount, 'column')} • ${formatPct(completenessPercent)} complete`;

    const typeParts: string[] = [];
    if (typeBreakdown.numeric > 0) typeParts.push(`${typeBreakdown.numeric} numeric`);
    if (typeBreakdown.category > 0) typeParts.push(`${typeBreakdown.category} category`);
    if (typeBreakdown.date > 0) typeParts.push(`${typeBreakdown.date} date`);
    if (typeBreakdown.boolean > 0) typeParts.push(`${typeBreakdown.boolean} boolean`);
    if (typeBreakdown.text > 0) typeParts.push(`${typeBreakdown.text} text`);
    if (typeBreakdown.id > 0) typeParts.push(`${typeBreakdown.id} ID`);
    if (typeBreakdown.empty > 0) typeParts.push(`${typeBreakdown.empty} empty`);

    insights.push({
      id: 'dataset-shape',
      tone: completenessPercent >= 85 ? 'positive' : 'neutral',
      headline: `${formatPct(completenessPercent)} overall data completeness`,
      detail: `${plural(rowCount, 'active row')} profiled across ${typeParts.join(', ')} column${columnCount === 1 ? '' : 's'}.`,
      metric: `${rowCount}×${columnCount}`,
    });

    if (duplicateRowCount > 0) {
      const dupShare = (duplicateRowCount / rowCount) * 100;
      insights.push({
        id: 'duplicate-rows',
        tone: dupShare >= 5 ? 'warning' : 'neutral',
        headline: `${plural(duplicateRowCount, 'duplicate row')} detected`,
        detail: `${formatPct(dupShare)} of active rows match an earlier row across all columns.`,
        metric: `${duplicateRowCount} dupes`,
      });
    }

    const worstMissing = [...columns]
      .filter((c) => c.missingPercent >= 20 && c.inferredType !== 'empty')
      .sort((a, b) => b.missingPercent - a.missingPercent)[0];
    if (worstMissing) {
      insights.push({
        id: 'missing-data',
        tone: worstMissing.missingPercent >= 50 ? 'warning' : 'neutral',
        headline: `"${worstMissing.header}" is ${formatPct(worstMissing.missingPercent)} blank`,
        detail: `${plural(worstMissing.missingCount, 'row')} missing a value out of ${rowCount}.`,
        metric: `${formatPct(worstMissing.missingPercent)} empty`,
        columnIndex: worstMissing.index,
      });
    }

    const emptyCols = columns.filter((c) => c.inferredType === 'empty');
    if (emptyCols.length > 0) {
      const names = emptyCols.slice(0, 3).map((c) => c.header).join(', ');
      const extra = emptyCols.length > 3 ? ` +${emptyCols.length - 3} more` : '';
      insights.push({
        id: 'empty-columns',
        tone: 'neutral',
        headline: `${plural(emptyCols.length, 'completely empty column')}`,
        detail: `No usable values found in: ${names}${extra}.`,
        metric: `${emptyCols.length} blank`,
      });
    }

    if (highlightedNumeric?.numericStats) {
      const ns = highlightedNumeric.numericStats;
      const sfx = ns.isPercent ? '%' : '';
      insights.push({
        id: 'numeric-highlight',
        tone: ns.outlierCount > 0 ? 'warning' : 'neutral',
        headline: `"${highlightedNumeric.header}" averages ${formatCompactNumber(ns.mean)}${sfx}`,
        detail: `Ranges from ${formatCompactNumber(ns.min)}${sfx} to ${formatCompactNumber(ns.max)}${sfx} (median ${formatCompactNumber(ns.median)}${sfx}${ns.outlierCount > 0 ? `, ${plural(ns.outlierCount, 'outlier')}` : ''}).`,
        metric: `med ${formatCompactNumber(ns.median)}${sfx}`,
        columnIndex: highlightedNumeric.index,
      });
    }

    if (highlightedCategory && highlightedCategory.topValues[0]) {
      const top = highlightedCategory.topValues[0];
      insights.push({
        id: 'category-concentration',
        tone: top.percent >= 70 ? 'neutral' : 'positive',
        headline: `"${top.value}" leads "${highlightedCategory.header}" (${formatPct(top.percent)})`,
        detail: `Appears in ${plural(top.count, 'row')} across ${highlightedCategory.uniqueCount} distinct categories.`,
        metric: `${formatPct(top.percent)} share`,
        columnIndex: highlightedCategory.index,
      });
    }

    if (highlightedDate?.dateStats) {
      const ds = highlightedDate.dateStats;
      insights.push({
        id: 'date-span',
        tone: 'neutral',
        headline: `"${highlightedDate.header}" spans ${plural(ds.spanDays, 'day')}`,
        detail: `Entries run from ${ds.earliest} to ${ds.latest} (${plural(ds.count, 'valid date')}).`,
        metric: `${ds.spanDays}d span`,
        columnIndex: highlightedDate.index,
      });
    }

    const constantCols = columns.filter((c) => c.flags.includes('constant'));
    if (constantCols.length > 0) {
      const sample = constantCols
        .slice(0, 3)
        .map((c) => c.header)
        .join(', ');
      insights.push({
        id: 'constant-columns',
        tone: 'neutral',
        headline: `${plural(constantCols.length, 'single-value column')} found`,
        detail: `Every filled row has the exact same value in: ${sample}.`,
        metric: `${constantCols.length} static`,
      });
    }
  }

  return {
    fileName: table.fileName,
    summary,
    columns,
    ...(highlightedNumeric ? { highlightedNumeric } : {}),
    ...(highlightedCategory ? { highlightedCategory } : {}),
    ...(highlightedDate ? { highlightedDate } : {}),
    previewHeaders,
    previewRows,
    headline,
    insights,
  };
}