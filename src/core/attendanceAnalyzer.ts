import type { RawTable } from './types';

export type AttendanceLayout = 'matrix' | 'log' | 'unknown';
export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'excused'
  | 'absent'
  | 'unmarked';
export type AttendanceTone = 'positive' | 'warning' | 'neutral';

export interface AttendanceColumnMap {
  fullNameIndex?: number;
  firstNameIndex?: number;
  lastNameIndex?: number;
  middleNameIndex?: number;
  idIndex?: number;
  groupIndex?: number;
  roleIndex?: number;
  dateIndex?: number;
  statusIndex?: number;
  timeInIndex?: number;
  timeOutIndex?: number;
  sessionIndices: number[];
}

export interface AttendanceSessionStats {
  label: string;
  sortKey: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
  totalTracked: number;
  attendanceRate: number;
}

export interface AttendancePersonStats {
  name: string;
  id?: string;
  group?: string;
  role?: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
  totalTracked: number;
  attendanceRate: number;
  flaggedLow: boolean;
}

export interface AttendanceGroupStats {
  label: string;
  peopleCount: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  totalTracked: number;
  attendanceRate: number;
}

export interface AttendanceArrivalStats {
  timedCount: number;
  earliestTimeIn: string;
  latestTimeIn: string;
  averageTimeIn: string;
  durationCount: number;
  averageDurationMinutes?: number;
  medianDurationMinutes?: number;
}

export interface AttendanceInsight {
  id: string;
  tone: AttendanceTone;
  headline: string;
  detail: string;
  metric?: string;
}

export interface AttendanceSummary {
  totalRecords: number;
  totalTracked: number;
  uniquePeople: number;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  unmarkedCount: number;
  attendanceRate: number;
  punctualityRate: number;
  skippedSummaryRows: number;
  unknownStatusCells: number;
}

export interface AttendanceSnapshot {
  fileName: string;
  layout: AttendanceLayout;
  columns: AttendanceColumnMap;
  summary: AttendanceSummary;
  sessions: AttendanceSessionStats[];
  people: AttendancePersonStats[];
  byGroup: AttendanceGroupStats[];
  peakSession?: AttendanceSessionStats;
  lowestSession?: AttendanceSessionStats;
  flaggedPeople: AttendancePersonStats[];
  perfectAttendancePeople: AttendancePersonStats[];
  arrivalStats?: AttendanceArrivalStats;
  headline: string;
  insights: AttendanceInsight[];
}

const DATE_COL_RE =
  /^(?:\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{2,4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:\s+\d{2,4})?|(?:day|week|wk|session|meeting|mtg|class|lec|lab)\s*#?\d+(?:\s*[-:(].*)?)$/i;

const FULL_NAME_COL_RE =
  /\b(full\s*name|student\s*name|attendee\s*name|participant\s*name|employee\s*name|member\s*name|person\s*name|attendee|participant|student|employee|member)\b|^(?:your\s+)?name$/i;
const BAD_NAME_COL_RE =
  /\b(event|file|sheet|store|shop|company|school|campus|course|program|section|group|team|department|branch|session|class|subject|room|venue|product|item)\s*name\b/i;
const FIRST_NAME_COL_RE = /\b(first\s*name|given\s*name|fname)\b/i;
const LAST_NAME_COL_RE = /\b(last\s*name|surname|family\s*name|lname)\b/i;
const MIDDLE_NAME_COL_RE = /\b(middle\s*name|middle\s*initial|mname|m\.?i\.?)\b/i;
const ID_COL_RE =
  /\b(student\s*(?:id|no\.?|#|number)|employee\s*(?:id|no\.?|#|number)|id\s*(?:no\.?|#|number)|member\s*id|badge|roll\s*(?:no\.?|#))\b|^id$/i;
const GROUP_COL_RE =
  /\b(section|course|year\s*(?:and|&|\/)\s*section|yr\.?\s*(?:and|&|\/)\s*sec\.?|grade\s*(?:and|&|\/)\s*section|class|block|batch|strand|program|department|dept|team|group|unit|branch)\b/i;
const ROLE_COL_RE =
  /\b(role|respondent\s*type|position|designation|affiliation|classification|member\s*type)\b/i;
const LOG_DATE_COL_RE =
  /\b(date|day|timestamp|datetime|session|meeting|event\s*date|log\s*date|attended\s*on)\b/i;
const STATUS_COL_RE =
  /\b(attendance\s*status|status|attendance|attended|remarks?|mark|result|presence)\b/i;
const TIME_IN_COL_RE =
  /\b(time[\s_-]*in|check[\s_-]*in|sign[\s_-]*in|log[\s_-]*in|clock[\s_-]*in|arrival(?:\s*time)?|in[\s_-]*time)\b/i;
const TIME_OUT_COL_RE =
  /\b(time[\s_-]*out|check[\s_-]*out|sign[\s_-]*out|log[\s_-]*out|clock[\s_-]*out|departure(?:\s*time)?|out[\s_-]*time)\b/i;

const PRESENT_RE =
  /^(?:present|p|on[\s-]*time|attended|checked[\s-]*in|signed[\s-]*in|in[\s-]*person|online|remote|wfh|yes|y|✓|✔|☑)$/i;
const LATE_RE = /^(?:late|l|tardy|t|half[\s-]*day|delayed)$/i;
const EXCUSED_RE =
  /^(?:excused|e|ex|official[\s-]*business|ob|leave|sick\s+leave|sl|vl|medical|approved\s+absence|justified)$/i;
const ABSENT_RE =
  /^(?:absent|a|ab|unexcused|did\s+not\s+attend|dna|no[\s-]*show|missing|cutting|dropped|no|n|✗|✘|×|x)$/i;
const NOISE_RE = /^(?:-|–|—|n\/?a|na|none|nil|null)$/i;

const SUMMARY_ROW_RE =
  /^(?:grand\s*total|overall\s*total|total|totals|sum|summary|average|avg|count|headcount|present\s*count|absent\s*count|attendance\s*rate|%?\s*present|%?\s*absent)[\s:]*$/i;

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

export function formatTimeMinutes(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mm = normalized % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

export function formatDurationMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function parseTimeMinutes(raw: string): number | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return null;

  const match = s.match(/(?:^|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = (match[4] ?? '').toLowerCase();

  if (minute < 0 || minute > 59) return null;
  if (ampm) {
    if (hour < 1 || hour > 12) return null;
    if (ampm === 'pm' && hour !== 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
  } else {
    if (hour < 0 || hour > 23) return null;
  }

  return hour * 60 + minute;
}

function parseDateIso(raw: string): string | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return null;

  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\b|[ T])/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\b|[ T])/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    let mo = a;
    let d = b;
    if (a > 12 && b <= 12) {
      d = a;
      mo = b;
    }
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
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
    if (mo && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  m = s.match(
    /^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:\s+(\d{2,4}))?$/i
  );
  if (m) {
    const d = Number(m[1]);
    const mo = MONTHS[(m[2] ?? '').toLowerCase()];
    let y = m[3] ? Number(m[3]) : currentYear;
    if (y < 100) y += 2000;
    if (mo && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function formatDateLabel(iso: string): string {
  const parts = iso.split('-').map(Number);
  const monthIdx = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const monthName = MONTH_LABELS[monthIdx];
  return monthName ? `${monthName} ${day}` : iso;
}

function buildSessionSortKey(header: string, colIndex: number): string {
  const s = normalizeSpaces(header);
  const iso = parseDateIso(s);
  if (iso) return `0-${iso}`;

  const shortSlash = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (shortSlash) {
    const a = Number(shortSlash[1]);
    const b = Number(shortSlash[2]);
    const mo = a > 12 && b <= 12 ? b : a;
    const d = a > 12 && b <= 12 ? a : b;
    return `0-${new Date().getFullYear()}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  const numbered = s.match(
    /^(?:day|week|wk|session|meeting|mtg|class|lec|lab)\s*#?(\d+)/i
  );
  if (numbered) {
    return `1-${String(Number(numbered[1])).padStart(5, '0')}`;
  }

  return `2-${String(colIndex).padStart(5, '0')}`;
}

function classifyStatus(
  raw: string,
  allowNumericMark: boolean
): AttendanceStatus | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return 'unmarked';
  if (PRESENT_RE.test(s)) return 'present';
  if (LATE_RE.test(s)) return 'late';
  if (EXCUSED_RE.test(s)) return 'excused';
  if (ABSENT_RE.test(s)) return 'absent';
  if (allowNumericMark) {
    if (/^1(?:\.0+)?$/.test(s)) return 'present';
    if (/^0(?:\.0+)?$/.test(s)) return 'absent';
  }
  return null;
}

function computeAttendanceRate(
  present: number,
  late: number,
  absent: number
): number {
  const denom = present + late + absent;
  if (denom <= 0) return 0;
  return ((present + late) / denom) * 100;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function isSummaryRow(row: string[]): boolean {
  const nonEmpty = row.map(normalizeSpaces).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  return nonEmpty.slice(0, 2).some((cell) => SUMMARY_ROW_RE.test(cell));
}

function extractPersonIdentity(
  row: string[],
  columns: AttendanceColumnMap,
  fallbackIndex: number
): { name: string; id?: string; group?: string; role?: string } {
  const get = (idx?: number) =>
    idx !== undefined ? normalizeSpaces(row[idx] ?? '') : '';

  const fullName = get(columns.fullNameIndex);
  const first = get(columns.firstNameIndex);
  const middle = get(columns.middleNameIndex);
  const last = get(columns.lastNameIndex);
  const composed = [first, middle, last].filter(Boolean).join(' ');
  const id = get(columns.idIndex);
  const group = get(columns.groupIndex);
  const role = get(columns.roleIndex);

  const name = fullName || composed || id || `Person ${fallbackIndex + 1}`;
  return {
    name,
    ...(id ? { id } : {}),
    ...(group ? { group } : {}),
    ...(role ? { role } : {}),
  };
}

function detectAttendanceColumns(
  headers: string[],
  rows: string[][]
): { layout: AttendanceLayout; columns: AttendanceColumnMap } {
  const colStats = headers.map((rawHeader, index) => {
    const header = normalizeSpaces(rawHeader);
    const vals = rows.map((r) => normalizeSpaces(r[index] ?? '')).filter(Boolean);
    const count = vals.length;

    const statusStrictRatio =
      count > 0
        ? vals.filter((v) => {
            const st = classifyStatus(v, false);
            return st !== null && st !== 'unmarked';
          }).length / count
        : 0;

    const markRatio =
      count > 0
        ? vals.filter((v) => {
            const st = classifyStatus(v, true);
            return st !== null && st !== 'unmarked';
          }).length / count
        : 0;

    const timeRatio =
      count > 0
        ? vals.filter((v) => parseTimeMinutes(v) !== null).length / count
        : 0;

    const dateRatio =
      count > 0
        ? vals.filter((v) => parseDateIso(v) !== null).length / count
        : 0;

    const isDateHeader = DATE_COL_RE.test(header);
    return {
      index,
      header,
      vals,
      statusStrictRatio,
      markRatio,
      timeRatio,
      dateRatio,
      isDateHeader,
    };
  });

  const used = new Set<number>();
  const pick = (
    predicate: (s: (typeof colStats)[number]) => boolean
  ): number | undefined => {
    const found = colStats.find((s) => !used.has(s.index) && predicate(s));
    if (!found) return undefined;
    used.add(found.index);
    return found.index;
  };

  const sessionIndices = colStats
    .filter((s) => s.isDateHeader && s.vals.length > 0 && s.markRatio >= 0.5)
    .map((s) => s.index);

  if (sessionIndices.length >= 2) {
    sessionIndices.forEach((idx) => used.add(idx));
  }

  const timeInIndex = pick(
    (s) => TIME_IN_COL_RE.test(s.header) && s.timeRatio >= 0.4
  );
  const timeOutIndex = pick(
    (s) => TIME_OUT_COL_RE.test(s.header) && s.timeRatio >= 0.4
  );

  const statusIndex =
    sessionIndices.length < 2
      ? (pick(
          (s) =>
            STATUS_COL_RE.test(s.header) &&
            (s.statusStrictRatio >= 0.4 || s.markRatio >= 0.6)
        ) ?? pick((s) => s.statusStrictRatio >= 0.65 && s.vals.length > 0))
      : undefined;

  const firstNameIndex = pick((s) => FIRST_NAME_COL_RE.test(s.header));
  const lastNameIndex = pick((s) => LAST_NAME_COL_RE.test(s.header));
  const middleNameIndex = pick((s) => MIDDLE_NAME_COL_RE.test(s.header));
  const fullNameIndex =
    firstNameIndex === undefined && lastNameIndex === undefined
      ? pick(
          (s) =>
            FULL_NAME_COL_RE.test(s.header) && !BAD_NAME_COL_RE.test(s.header)
        )
      : undefined;

  const idIndex = pick((s) => ID_COL_RE.test(s.header));
  const groupIndex = pick((s) => GROUP_COL_RE.test(s.header));
  const roleIndex = pick((s) => ROLE_COL_RE.test(s.header));
  const dateIndex =
    sessionIndices.length < 2
      ? (pick((s) => LOG_DATE_COL_RE.test(s.header) && s.dateRatio >= 0.4) ??
        pick((s) => s.dateRatio >= 0.7 && s.vals.length > 0))
      : undefined;

  // Fallback for full name: first remaining text column that isn't numeric/date
  let resolvedFullNameIndex = fullNameIndex;
  if (
    resolvedFullNameIndex === undefined &&
    firstNameIndex === undefined &&
    lastNameIndex === undefined
  ) {
    resolvedFullNameIndex = pick(
      (s) =>
        s.vals.length > 0 &&
        s.dateRatio < 0.5 &&
        s.timeRatio < 0.5 &&
        s.statusStrictRatio < 0.5
    );
  }

  let layout: AttendanceLayout = 'unknown';
  if (sessionIndices.length >= 2) {
    layout = 'matrix';
  } else if (
    statusIndex !== undefined ||
    timeInIndex !== undefined ||
    timeOutIndex !== undefined
  ) {
    layout = 'log';
  } else if (sessionIndices.length === 1) {
    layout = 'matrix';
    used.add(sessionIndices[0] ?? -1);
  }

  const columns: AttendanceColumnMap = {
    ...(resolvedFullNameIndex !== undefined
      ? { fullNameIndex: resolvedFullNameIndex }
      : {}),
    ...(firstNameIndex !== undefined ? { firstNameIndex } : {}),
    ...(lastNameIndex !== undefined ? { lastNameIndex } : {}),
    ...(middleNameIndex !== undefined ? { middleNameIndex } : {}),
    ...(idIndex !== undefined ? { idIndex } : {}),
    ...(groupIndex !== undefined ? { groupIndex } : {}),
    ...(roleIndex !== undefined ? { roleIndex } : {}),
    ...(dateIndex !== undefined ? { dateIndex } : {}),
    ...(statusIndex !== undefined ? { statusIndex } : {}),
    ...(timeInIndex !== undefined ? { timeInIndex } : {}),
    ...(timeOutIndex !== undefined ? { timeOutIndex } : {}),
    sessionIndices: layout === 'matrix' ? sessionIndices : [],
  };

  return { layout, columns };
}

interface PersonAccumulator {
  name: string;
  id?: string;
  group?: string;
  role?: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
}

interface SessionAccumulator {
  label: string;
  sortKey: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
}

function recordStatus(
  target: {
    present: number;
    late: number;
    absent: number;
    excused: number;
    unmarked: number;
  },
  status: AttendanceStatus
): void {
  if (status === 'present') target.present++;
  else if (status === 'late') target.late++;
  else if (status === 'absent') target.absent++;
  else if (status === 'excused') target.excused++;
  else target.unmarked++;
}

export function analyzeAttendance(table: RawTable): AttendanceSnapshot {
  const nonEmptyRows = table.rows.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );

  let skippedSummaryRows = 0;
  const activeRows: string[][] = [];
  for (const row of nonEmptyRows) {
    if (isSummaryRow(row)) {
      skippedSummaryRows++;
      continue;
    }
    activeRows.push(row);
  }

  const { layout, columns } = detectAttendanceColumns(
    table.headers,
    activeRows
  );

  const personMap = new Map<string, PersonAccumulator>();
  const sessionMap = new Map<string, SessionAccumulator>();
  const timeInValues: number[] = [];
  const durationValues: number[] = [];

  let totalRecords = 0;
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let excusedCount = 0;
  let unmarkedCount = 0;
  let unknownStatusCells = 0;

  const getOrCreatePerson = (
    row: string[],
    rowIdx: number
  ): PersonAccumulator => {
    const identity = extractPersonIdentity(row, columns, rowIdx);
    const key = identity.id
      ? `id:${identity.id.toLowerCase()}`
      : `name:${identity.name.toLowerCase()}`;

    let acc = personMap.get(key);
    if (!acc) {
      acc = {
        name: identity.name,
        ...(identity.id ? { id: identity.id } : {}),
        ...(identity.group ? { group: identity.group } : {}),
        ...(identity.role ? { role: identity.role } : {}),
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        unmarked: 0,
      };
      personMap.set(key, acc);
    } else {
      if (!acc.group && identity.group) acc.group = identity.group;
      if (!acc.role && identity.role) acc.role = identity.role;
    }
    return acc;
  };

  if (layout === 'matrix') {
    const sessionDefs = columns.sessionIndices.map((colIdx) => {
      const label = normalizeSpaces(table.headers[colIdx] ?? `Col ${colIdx + 1}`);
      return {
        colIdx,
        label,
        sortKey: buildSessionSortKey(label, colIdx),
      };
    });

    for (const def of sessionDefs) {
      sessionMap.set(def.sortKey + '|' + def.label, {
        label: def.label,
        sortKey: def.sortKey,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        unmarked: 0,
      });
    }

    activeRows.forEach((row, rowIdx) => {
      const person = getOrCreatePerson(row, rowIdx);

      for (const def of sessionDefs) {
        const rawCell = row[def.colIdx] ?? '';
        const classified = classifyStatus(rawCell, true);
        const session = sessionMap.get(def.sortKey + '|' + def.label);

        if (classified === null) {
          unknownStatusCells++;
          person.unmarked++;
          if (session) session.unmarked++;
          unmarkedCount++;
          continue;
        }

        totalRecords++;
        recordStatus(person, classified);
        if (session) recordStatus(session, classified);
        if (classified === 'present') presentCount++;
        else if (classified === 'late') lateCount++;
        else if (classified === 'absent') absentCount++;
        else if (classified === 'excused') excusedCount++;
        else unmarkedCount++;
      }
    });
  } else if (layout === 'log') {
    activeRows.forEach((row, rowIdx) => {
      const person = getOrCreatePerson(row, rowIdx);
      const rawDate =
        columns.dateIndex !== undefined
          ? normalizeSpaces(row[columns.dateIndex] ?? '')
          : '';
      const rawTimeIn =
        columns.timeInIndex !== undefined
          ? normalizeSpaces(row[columns.timeInIndex] ?? '')
          : '';
      const rawTimeOut =
        columns.timeOutIndex !== undefined
          ? normalizeSpaces(row[columns.timeOutIndex] ?? '')
          : '';
      const rawStatus =
        columns.statusIndex !== undefined
          ? normalizeSpaces(row[columns.statusIndex] ?? '')
          : '';

      const timeInMin = rawTimeIn ? parseTimeMinutes(rawTimeIn) : null;
      const timeOutMin = rawTimeOut ? parseTimeMinutes(rawTimeOut) : null;

      if (timeInMin !== null) {
        timeInValues.push(timeInMin);
        if (timeOutMin !== null) {
          let duration = timeOutMin - timeInMin;
          if (duration < 0 && timeInMin >= 18 * 60 && timeOutMin <= 6 * 60) {
            duration += 1440;
          }
          if (duration >= 0 && duration <= 1440) {
            durationValues.push(duration);
          }
        }
      }

      let status: AttendanceStatus | null = null;
      if (columns.statusIndex !== undefined) {
        status = classifyStatus(rawStatus, true);
        if (status === null) {
          unknownStatusCells++;
          status = timeInMin !== null ? 'present' : 'unmarked';
        }
      } else if (timeInMin !== null || timeOutMin !== null) {
        status = 'present';
      } else {
        status = 'unmarked';
      }

      // Infer session date from Date column or leading date in Time In
      const isoDate =
        (rawDate ? parseDateIso(rawDate) : null) ??
        (rawTimeIn ? parseDateIso(rawTimeIn) : null);
      const sessionLabel = isoDate
        ? formatDateLabel(isoDate)
        : rawDate || 'Check-in Log';
      const sessionSortKey = isoDate ? `0-${isoDate}` : `2-${sessionLabel}`;
      const sessionKey = `${sessionSortKey}|${sessionLabel}`;

      let session = sessionMap.get(sessionKey);
      if (!session) {
        session = {
          label: sessionLabel,
          sortKey: sessionSortKey,
          present: 0,
          late: 0,
          absent: 0,
          excused: 0,
          unmarked: 0,
        };
        sessionMap.set(sessionKey, session);
      }

      totalRecords++;
      recordStatus(person, status);
      recordStatus(session, status);
      if (status === 'present') presentCount++;
      else if (status === 'late') lateCount++;
      else if (status === 'absent') absentCount++;
      else if (status === 'excused') excusedCount++;
      else unmarkedCount++;
    });
  }

  const sessions: AttendanceSessionStats[] = Array.from(sessionMap.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((s) => {
      const totalTracked = s.present + s.late + s.absent;
      return {
        label: s.label,
        sortKey: s.sortKey,
        present: s.present,
        late: s.late,
        absent: s.absent,
        excused: s.excused,
        unmarked: s.unmarked,
        totalTracked,
        attendanceRate: computeAttendanceRate(s.present, s.late, s.absent),
      };
    });

  const people: AttendancePersonStats[] = Array.from(personMap.values())
    .map((p) => {
      const totalTracked = p.present + p.late + p.absent;
      const attendanceRate = computeAttendanceRate(
        p.present,
        p.late,
        p.absent
      );
      const flaggedLow =
        totalTracked > 0 &&
        ((totalTracked >= 2 && attendanceRate < 75) || p.absent >= 3);
      return {
        name: p.name,
        ...(p.id ? { id: p.id } : {}),
        ...(p.group ? { group: p.group } : {}),
        ...(p.role ? { role: p.role } : {}),
        present: p.present,
        late: p.late,
        absent: p.absent,
        excused: p.excused,
        unmarked: p.unmarked,
        totalTracked,
        attendanceRate,
        flaggedLow,
      };
    })
    .sort(
      (a, b) =>
        b.attendanceRate - a.attendanceRate ||
        b.present - a.present ||
        a.name.localeCompare(b.name)
    );

  const flaggedPeople = [...people]
    .filter((p) => p.flaggedLow)
    .sort(
      (a, b) =>
        a.attendanceRate - b.attendanceRate ||
        b.absent - a.absent ||
        a.name.localeCompare(b.name)
    );

  const perfectAttendancePeople = people.filter(
    (p) => p.totalTracked >= 2 && p.absent === 0 && p.late === 0
  );

  // Breakdown by Section / Group (or Role fallback when no section column exists)
  const groupMap = new Map<
    string,
    {
      label: string;
      peopleCount: number;
      present: number;
      late: number;
      absent: number;
      excused: number;
    }
  >();
  for (const p of people) {
    const label = p.group || p.role;
    if (!label) continue;
    const key = label.toLowerCase();
    const bucket = groupMap.get(key) ?? {
      label,
      peopleCount: 0,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
    };
    bucket.peopleCount++;
    bucket.present += p.present;
    bucket.late += p.late;
    bucket.absent += p.absent;
    bucket.excused += p.excused;
    groupMap.set(key, bucket);
  }
  const byGroup: AttendanceGroupStats[] = Array.from(groupMap.values())
    .map((g) => {
      const totalTracked = g.present + g.late + g.absent;
      return {
        label: g.label,
        peopleCount: g.peopleCount,
        present: g.present,
        late: g.late,
        absent: g.absent,
        excused: g.excused,
        totalTracked,
        attendanceRate: computeAttendanceRate(g.present, g.late, g.absent),
      };
    })
    .sort((a, b) => b.attendanceRate - a.attendanceRate || b.peopleCount - a.peopleCount);

  const trackedSessions = sessions.filter((s) => s.totalTracked > 0);
  const peakSession =
    trackedSessions.length >= 2
      ? [...trackedSessions].sort(
          (a, b) =>
            b.attendanceRate - a.attendanceRate ||
            b.present + b.late - (a.present + a.late)
        )[0]
      : undefined;
  const lowestSession =
    trackedSessions.length >= 2
      ? [...trackedSessions].sort(
          (a, b) =>
            a.attendanceRate - b.attendanceRate || b.absent - a.absent
        )[0]
      : undefined;

  let arrivalStats: AttendanceArrivalStats | undefined;
  if (timeInValues.length > 0) {
    const earliest = Math.min(...timeInValues);
    const latest = Math.max(...timeInValues);
    const avgIn =
      timeInValues.reduce((sum, v) => sum + v, 0) / timeInValues.length;
    const avgDur =
      durationValues.length > 0
        ? durationValues.reduce((sum, v) => sum + v, 0) / durationValues.length
        : undefined;
    const medDur =
      durationValues.length > 0 ? computeMedian(durationValues) : undefined;

    arrivalStats = {
      timedCount: timeInValues.length,
      earliestTimeIn: formatTimeMinutes(earliest),
      latestTimeIn: formatTimeMinutes(latest),
      averageTimeIn: formatTimeMinutes(avgIn),
      durationCount: durationValues.length,
      ...(avgDur !== undefined ? { averageDurationMinutes: avgDur } : {}),
      ...(medDur !== undefined ? { medianDurationMinutes: medDur } : {}),
    };
  }

  const totalTracked = presentCount + lateCount + absentCount;
  const attendanceRate = computeAttendanceRate(
    presentCount,
    lateCount,
    absentCount
  );
  const attendedCount = presentCount + lateCount;
  const punctualityRate =
    attendedCount > 0 ? (presentCount / attendedCount) * 100 : 0;

  const summary: AttendanceSummary = {
    totalRecords,
    totalTracked,
    uniquePeople: people.length,
    totalSessions: sessions.length,
    presentCount,
    lateCount,
    absentCount,
    excusedCount,
    unmarkedCount,
    attendanceRate,
    punctualityRate,
    skippedSummaryRows,
    unknownStatusCells,
  };

  // Rule-based TL;DR insights
  const insights: AttendanceInsight[] = [];
  let headline = 'No attendance marks or check-in times detected';

  if (layout === 'unknown' || totalTracked === 0) {
    insights.push({
      id: 'no-attendance',
      tone: 'neutral',
      headline,
      detail:
        'Check that the sheet has date columns (with P/A/L, 1/0, or ✓/✗) or Status / Time In columns.',
      metric: '0 tracked',
    });
  } else {
    const overallTone: AttendanceTone =
      attendanceRate >= 85
        ? 'positive'
        : attendanceRate >= 70
          ? 'neutral'
          : 'warning';

    headline = `${formatPct(attendanceRate)} attendance across ${plural(people.length, 'person', 'people')}`;

    const excusedNote =
      excusedCount > 0 ? `, ${excusedCount} excused (excluded from rate)` : '';
    insights.push({
      id: 'attendance-headline',
      tone: overallTone,
      headline: `${formatPct(attendanceRate)} overall attendance rate`,
      detail: `${presentCount} present, ${lateCount} late, and ${absentCount} absent across ${plural(sessions.length, 'session')}${excusedNote}.`,
      metric: formatPct(attendanceRate),
    });

    if (lateCount > 0 && attendedCount > 0) {
      const lateShare = (lateCount / attendedCount) * 100;
      insights.push({
        id: 'punctuality',
        tone: lateShare >= 20 ? 'warning' : 'neutral',
        headline: `${formatPct(punctualityRate)} on-time punctuality`,
        detail: `${plural(lateCount, 'arrival')} (${formatPct(lateShare)} of attendees) were marked late.`,
        metric: `${lateCount} late`,
      });
    }

    if (peakSession && lowestSession && peakSession.label !== lowestSession.label) {
      const drop = peakSession.attendanceRate - lowestSession.attendanceRate;
      insights.push({
        id: 'session-swing',
        tone: drop >= 20 ? 'warning' : 'neutral',
        headline: `${peakSession.label} peaked; ${lowestSession.label} dipped lowest`,
        detail: `Turnout ranged from ${formatPct(peakSession.attendanceRate)} (${peakSession.present + peakSession.late}/${peakSession.totalTracked}) down to ${formatPct(lowestSession.attendanceRate)} (${lowestSession.present + lowestSession.late}/${lowestSession.totalTracked}).`,
        metric: `${Math.round(drop)} pt gap`,
      });
    }

    const comparableGroups = byGroup.filter((g) => g.totalTracked >= 2);
    if (comparableGroups.length >= 2) {
      const topGroup = comparableGroups[0];
      const lowGroup = comparableGroups[comparableGroups.length - 1];
      if (topGroup && lowGroup && topGroup.label !== lowGroup.label) {
        insights.push({
          id: 'group-comparison',
          tone:
            topGroup.attendanceRate - lowGroup.attendanceRate >= 15
              ? 'warning'
              : 'neutral',
          headline: `${topGroup.label} leads group turnout (${formatPct(topGroup.attendanceRate)})`,
          detail: `${lowGroup.label} trails at ${formatPct(lowGroup.attendanceRate)} (${plural(lowGroup.peopleCount, 'person', 'people')}).`,
          metric: formatPct(topGroup.attendanceRate),
        });
      }
    }

    if (arrivalStats) {
      const durText =
        arrivalStats.averageDurationMinutes !== undefined
          ? ` Average stay: ${formatDurationMinutes(arrivalStats.averageDurationMinutes)}.`
          : '';
      insights.push({
        id: 'arrival-window',
        tone: 'neutral',
        headline: `Average check-in at ${arrivalStats.averageTimeIn}`,
        detail: `Arrivals spanned ${arrivalStats.earliestTimeIn} to ${arrivalStats.latestTimeIn} (${plural(arrivalStats.timedCount, 'timed entry', 'timed entries')}).${durText}`,
        metric: arrivalStats.averageTimeIn,
      });
    }

    if (flaggedPeople.length > 0) {
      const namesPreview = flaggedPeople
        .slice(0, 3)
        .map((p) => p.name)
        .join(', ');
      const extra =
        flaggedPeople.length > 3 ? ` +${flaggedPeople.length - 3} more` : '';
      insights.push({
        id: 'flagged-people',
        tone: 'warning',
        headline: `${plural(flaggedPeople.length, 'person', 'people')} flagged for low attendance`,
        detail: `Below 75% attendance or 3+ absences: ${namesPreview}${extra}.`,
        metric: `${flaggedPeople.length} flagged`,
      });
    }

    if (sessions.length >= 2 && perfectAttendancePeople.length > 0) {
      insights.push({
        id: 'perfect-attendance',
        tone: 'positive',
        headline: `${plural(perfectAttendancePeople.length, 'person', 'people')} with perfect attendance`,
        detail: `Zero absences and zero lates across ${plural(sessions.length, 'tracked session')}.`,
        metric: `${perfectAttendancePeople.length} perfect`,
      });
    }

    if (skippedSummaryRows > 0 || unknownStatusCells > 0) {
      const notes: string[] = [];
      if (skippedSummaryRows > 0) {
        notes.push(
          `Skipped ${plural(skippedSummaryRows, 'Total/Summary row')}.`
        );
      }
      if (unknownStatusCells > 0) {
        notes.push(
          `${plural(unknownStatusCells, 'unrecognized status cell')} treated as unmarked.`
        );
      }
      insights.push({
        id: 'data-cleanup',
        tone: 'neutral',
        headline: 'Sheet cleanup applied',
        detail: notes.join(' '),
        metric:
          unknownStatusCells > 0
            ? `${unknownStatusCells} unknown`
            : `${skippedSummaryRows} skipped`,
      });
    }
  }

  return {
    fileName: table.fileName,
    layout,
    columns,
    summary,
    sessions,
    people,
    byGroup,
    ...(peakSession ? { peakSession } : {}),
    ...(lowestSession ? { lowestSession } : {}),
    flaggedPeople,
    perfectAttendancePeople,
    ...(arrivalStats ? { arrivalStats } : {}),
    headline,
    insights,
  };
}