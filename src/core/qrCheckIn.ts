import type { RawTable } from './types';

export type CheckInMode = 'check_in' | 'check_out';
export type CheckInStatus = 'present' | 'late' | 'excused';
export type CheckInSource = 'qr' | 'manual';

export type ScanOutcome =
  | 'checked_in'
  | 'checked_in_late'
  | 'checked_out'
  | 'duplicate'
  | 'already_checked_out'
  | 'not_on_roster'
  | 'wrong_event'
  | 'invalid_payload';

export interface AttendeeBadge {
  id: string;
  name: string;
  group?: string;
  role?: string;
}

export interface DecodedQrPayload {
  kind: 'cp1' | 'json' | 'delimited' | 'plain_id';
  id: string;
  name?: string;
  group?: string;
  role?: string;
  eventId?: string;
  raw: string;
}

export interface CheckInEventConfig {
  eventId: string;
  eventName: string;
  dateIso: string;
  lateCutoffTime?: string;
  allowWalkIns: boolean;
  mode: CheckInMode;
  expectedRoster: AttendeeBadge[];
}

export interface CheckInRecord {
  id: string;
  name: string;
  group?: string;
  role?: string;
  status: CheckInStatus;
  dateIso: string;
  timeIn?: string;
  timeOut?: string;
  timeInMs?: number;
  timeOutMs?: number;
  source: CheckInSource;
  notes?: string;
}

export interface CheckInSession {
  config: CheckInEventConfig;
  records: CheckInRecord[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ScanResult {
  outcome: ScanOutcome;
  message: string;
  payload?: DecodedQrPayload;
  record?: CheckInRecord;
  duplicateOf?: CheckInRecord;
  session: CheckInSession;
}

export interface CheckInStats {
  totalCheckedIn: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  checkedOutCount: number;
  walkInCount: number;
  rosterCount: number;
  rosterMatchedCount: number;
  rosterPending: AttendeeBadge[];
  attendanceRate: number;
}

const CP1_PREFIX = 'CP1:';
const URL_SCHEME_RE = /^[a-z]+:\/\//i;
const PLAIN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_./:-]{1,47}$/;

const ROSTER_ID_RE =
  /\b(student\s*(?:id|no\.?|#|number)|employee\s*(?:id|no\.?|#|number)|id\s*(?:no\.?|#|number)|member\s*id|badge|roll\s*(?:no\.?|#))\b|^id$/i;
const ROSTER_FULL_NAME_RE =
  /\b(full\s*name|student\s*name|attendee\s*name|participant\s*name|employee\s*name|member\s*name|attendee|participant|student|employee|member)\b|^(?:your\s+)?name$/i;
const ROSTER_FIRST_NAME_RE = /\b(first\s*name|given\s*name|fname)\b/i;
const ROSTER_LAST_NAME_RE = /\b(last\s*name|surname|family\s*name|lname)\b/i;
const ROSTER_GROUP_RE =
  /\b(section|course|year\s*(?:and|&|\/)\s*section|yr\.?\s*(?:and|&|\/)\s*sec\.?|grade\s*(?:and|&|\/)\s*section|class|block|batch|strand|program|department|dept|team|group|unit|branch)\b/i;
const ROSTER_ROLE_RE =
  /\b(role|position|designation|affiliation|classification|member\s*type)\b/i;

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeKey(value: string): string {
  return normalizeSpaces(value).toLowerCase();
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = normalizeSpaces(value);
  return cleaned.length > 0 ? cleaned : undefined;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'event-check-in'
  );
}

export function formatLocalDateIso(timestampMs = Date.now()): string {
  const dt = new Date(timestampMs);
  const y = String(dt.getFullYear()).padStart(4, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeMinutes(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mm = normalized % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

export function parseTimeMinutes(raw: string): number | null {
  const s = normalizeSpaces(raw);
  const match = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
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

function getLocalMinutesOfDay(timestampMs: number): number {
  const dt = new Date(timestampMs);
  return dt.getHours() * 60 + dt.getMinutes();
}

export function encodeBadgeQrPayload(
  badge: AttendeeBadge,
  eventId?: string
): string {
  const id = normalizeSpaces(badge.id);
  const name = normalizeSpaces(badge.name);
  const group = badge.group ? normalizeSpaces(badge.group) : undefined;
  const role = badge.role ? normalizeSpaces(badge.role) : undefined;
  const cleanedEventId = eventId ? normalizeSpaces(eventId) : undefined;

  const compact: Record<string, string | number> = {
    v: 1,
    i: id,
    n: name,
  };
  if (group) compact.g = group;
  if (role) compact.r = role;
  if (cleanedEventId) compact.e = cleanedEventId;

  return `${CP1_PREFIX}${JSON.stringify(compact)}`;
}

export function decodeQrPayload(rawText: string): DecodedQrPayload | null {
  const raw = rawText.trim();
  if (!raw) return null;

  // 1. Native compact CP1 JSON payload
  if (raw.startsWith(CP1_PREFIX)) {
    try {
      const parsed: unknown = JSON.parse(raw.slice(CP1_PREFIX.length));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const id = asOptionalString(obj.i ?? obj.id);
        const name = asOptionalString(obj.n ?? obj.name);
        const group = asOptionalString(obj.g ?? obj.group ?? obj.section);
        const role = asOptionalString(obj.r ?? obj.role);
        const eventId = asOptionalString(obj.e ?? obj.eventId);
        if (id) {
          return {
            kind: 'cp1',
            id,
            ...(name ? { name } : {}),
            ...(group ? { group } : {}),
            ...(role ? { role } : {}),
            ...(eventId ? { eventId } : {}),
            raw,
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  // 2. Generic JSON object badge
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const id = asOptionalString(
          obj.id ?? obj.studentId ?? obj.student_id ?? obj.employeeId ?? obj.employee_id ?? obj.badgeId
        );
        const name = asOptionalString(
          obj.name ?? obj.fullName ?? obj.full_name ?? obj.studentName ?? obj.attendee
        );
        const group = asOptionalString(
          obj.group ?? obj.section ?? obj.course ?? obj.department ?? obj.dept ?? obj.team
        );
        const role = asOptionalString(obj.role ?? obj.position ?? obj.type);
        const eventId = asOptionalString(obj.eventId ?? obj.event_id ?? obj.event);
        if (id || name) {
          return {
            kind: 'json',
            id: id ?? name ?? '',
            ...(name ? { name } : {}),
            ...(group ? { group } : {}),
            ...(role ? { role } : {}),
            ...(eventId ? { eventId } : {}),
            raw,
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  // 3. Delimited string: ID|Name|Section|Role (also accepts ; or tab)
  const sep = raw.includes('|')
    ? '|'
    : raw.includes('\t')
      ? '\t'
      : raw.includes(';')
        ? ';'
        : null;
  if (sep && !URL_SCHEME_RE.test(raw)) {
    const parts = raw.split(sep).map(normalizeSpaces);
    const id = parts[0];
    if (id) {
      const name = parts[1] || undefined;
      const group = parts[2] || undefined;
      const role = parts[3] || undefined;
      return {
        kind: 'delimited',
        id,
        ...(name ? { name } : {}),
        ...(group ? { group } : {}),
        ...(role ? { role } : {}),
        raw,
      };
    }
  }

  // 4. Bare student/employee ID barcode (ignores URLs & free text)
  if (!URL_SCHEME_RE.test(raw) && PLAIN_ID_RE.test(raw)) {
    return {
      kind: 'plain_id',
      id: raw,
      raw,
    };
  }

  return null;
}

export function rawTableToRoster(table: RawTable): AttendeeBadge[] {
  if (table.headers.length === 0 || table.rows.length === 0) return [];

  const headers = table.headers.map(normalizeSpaces);
  const idIdx = headers.findIndex((h) => ROSTER_ID_RE.test(h));
  const fullNameIdx = headers.findIndex((h) => ROSTER_FULL_NAME_RE.test(h));
  const firstIdx = headers.findIndex((h) => ROSTER_FIRST_NAME_RE.test(h));
  const lastIdx = headers.findIndex((h) => ROSTER_LAST_NAME_RE.test(h));
  const groupIdx = headers.findIndex((h) => ROSTER_GROUP_RE.test(h));
  const roleIdx = headers.findIndex((h) => ROSTER_ROLE_RE.test(h));

  const roster: AttendeeBadge[] = [];
  const seen = new Set<string>();

  for (const row of table.rows) {
    if (!row.some((cell) => cell.trim().length > 0)) continue;
    const get = (idx: number) =>
      idx >= 0 ? normalizeSpaces(row[idx] ?? '') : '';

    const fullName = get(fullNameIdx);
    const composedName = [get(firstIdx), get(lastIdx)]
      .filter(Boolean)
      .join(' ');
    const name = fullName || composedName;
    const rawId = get(idIdx);
    const id = rawId || name;
    if (!id) continue;

    const key = normalizeKey(id);
    if (seen.has(key)) continue;
    seen.add(key);

    const group = get(groupIdx);
    const role = get(roleIdx);
    roster.push({
      id,
      name: name || id,
      ...(group ? { group } : {}),
      ...(role ? { role } : {}),
    });
  }

  return roster;
}

export function createCheckInSession(
  config: Partial<CheckInEventConfig> & Pick<CheckInEventConfig, 'eventName'>,
  nowMs = Date.now()
): CheckInSession {
  const dateIso = config.dateIso
    ? normalizeSpaces(config.dateIso)
    : formatLocalDateIso(nowMs);
  const eventId = config.eventId
    ? normalizeSpaces(config.eventId)
    : `${slugify(config.eventName)}-${dateIso}`;
  const nowIso = new Date(nowMs).toISOString();

  return {
    config: {
      eventId,
      eventName: normalizeSpaces(config.eventName),
      dateIso,
      ...(config.lateCutoffTime
        ? { lateCutoffTime: normalizeSpaces(config.lateCutoffTime) }
        : {}),
      allowWalkIns: config.allowWalkIns ?? true,
      mode: config.mode ?? 'check_in',
      expectedRoster: config.expectedRoster ?? [],
    },
    records: [],
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

function resolveStatusForScan(
  config: CheckInEventConfig,
  nowMs: number
): CheckInStatus {
  if (!config.lateCutoffTime) return 'present';
  const cutoffMinutes = parseTimeMinutes(config.lateCutoffTime);
  if (cutoffMinutes === null) return 'present';
  return getLocalMinutesOfDay(nowMs) > cutoffMinutes ? 'late' : 'present';
}

function findRosterMatch(
  roster: AttendeeBadge[],
  id: string
): AttendeeBadge | undefined {
  const target = normalizeKey(id);
  return roster.find((entry) => normalizeKey(entry.id) === target);
}

function findRecordIndex(records: CheckInRecord[], id: string): number {
  const target = normalizeKey(id);
  return records.findIndex((r) => normalizeKey(r.id) === target);
}

export function processQrScan(
  session: CheckInSession,
  rawText: string,
  nowMs = Date.now()
): ScanResult {
  const payload = decodeQrPayload(rawText);
  if (!payload) {
    return {
      outcome: 'invalid_payload',
      message: 'QR code format was not recognized.',
      session,
    };
  }

  if (
    payload.eventId &&
    normalizeKey(payload.eventId) !== normalizeKey(session.config.eventId)
  ) {
    return {
      outcome: 'wrong_event',
      message: `Badge belongs to a different event (${payload.eventId}).`,
      payload,
      session,
    };
  }

  const rosterEntry = findRosterMatch(
    session.config.expectedRoster,
    payload.id
  );
  if (
    session.config.expectedRoster.length > 0 &&
    !session.config.allowWalkIns &&
    !rosterEntry
  ) {
    return {
      outcome: 'not_on_roster',
      message: `${payload.name || payload.id} is not on the expected roster.`,
      payload,
      session,
    };
  }

  const resolvedId = rosterEntry?.id ?? payload.id;
  const resolvedName = rosterEntry?.name ?? payload.name ?? resolvedId;
  const resolvedGroup = payload.group ?? rosterEntry?.group;
  const resolvedRole = payload.role ?? rosterEntry?.role;
  const formattedTime = formatTimeMinutes(getLocalMinutesOfDay(nowMs));
  const dateIso = formatLocalDateIso(nowMs);
  const existingIdx = findRecordIndex(session.records, resolvedId);
  const nowIso = new Date(nowMs).toISOString();

  if (session.config.mode === 'check_out') {
    if (existingIdx >= 0) {
      const existing = session.records[existingIdx];
      if (existing && existing.timeOut) {
        return {
          outcome: 'already_checked_out',
          message: `${existing.name} already checked out at ${existing.timeOut}.`,
          payload,
          duplicateOf: existing,
          session,
        };
      }
      if (existing) {
        const updated: CheckInRecord = {
          ...existing,
          timeOut: formattedTime,
          timeOutMs: nowMs,
        };
        const nextRecords = [...session.records];
        nextRecords[existingIdx] = updated;
        return {
          outcome: 'checked_out',
          message: `${updated.name} checked out at ${formattedTime}.`,
          payload,
          record: updated,
          session: {
            ...session,
            records: nextRecords,
            updatedAtIso: nowIso,
          },
        };
      }
    }

    const walkOutRecord: CheckInRecord = {
      id: resolvedId,
      name: resolvedName,
      ...(resolvedGroup ? { group: resolvedGroup } : {}),
      ...(resolvedRole ? { role: resolvedRole } : {}),
      status: 'present',
      dateIso,
      timeOut: formattedTime,
      timeOutMs: nowMs,
      source: 'qr',
      notes: 'Checked out without prior check-in',
    };
    return {
      outcome: 'checked_out',
      message: `${walkOutRecord.name} checked out at ${formattedTime} (no prior check-in).`,
      payload,
      record: walkOutRecord,
      session: {
        ...session,
        records: [...session.records, walkOutRecord],
        updatedAtIso: nowIso,
      },
    };
  }

  // Check-in mode
  if (existingIdx >= 0) {
    const existing = session.records[existingIdx];
    if (existing) {
      return {
        outcome: 'duplicate',
        message: `${existing.name} already checked in${existing.timeIn ? ` at ${existing.timeIn}` : ''}.`,
        payload,
        duplicateOf: existing,
        session,
      };
    }
  }

  const status = resolveStatusForScan(session.config, nowMs);
  const record: CheckInRecord = {
    id: resolvedId,
    name: resolvedName,
    ...(resolvedGroup ? { group: resolvedGroup } : {}),
    ...(resolvedRole ? { role: resolvedRole } : {}),
    status,
    dateIso,
    timeIn: formattedTime,
    timeInMs: nowMs,
    source: 'qr',
  };

  return {
    outcome: status === 'late' ? 'checked_in_late' : 'checked_in',
    message:
      status === 'late'
        ? `${record.name} checked in LATE at ${formattedTime}.`
        : `${record.name} checked in at ${formattedTime}.`,
    payload,
    record,
    session: {
      ...session,
      records: [...session.records, record],
      updatedAtIso: nowIso,
    },
  };
}

export function addManualCheckIn(
  session: CheckInSession,
  badge: AttendeeBadge,
  options?: {
    nowMs?: number;
    statusOverride?: CheckInStatus;
    notes?: string;
  }
): ScanResult {
  const nowMs = options?.nowMs ?? Date.now();
  const id = normalizeSpaces(badge.id);
  const name = normalizeSpaces(badge.name);
  if (!id || !name) {
    return {
      outcome: 'invalid_payload',
      message: 'Both ID and Name are required for manual check-in.',
      session,
    };
  }

  const existingIdx = findRecordIndex(session.records, id);
  if (existingIdx >= 0) {
    const existing = session.records[existingIdx];
    if (existing) {
      return {
        outcome: 'duplicate',
        message: `${existing.name} is already recorded${existing.timeIn ? ` at ${existing.timeIn}` : ''}.`,
        duplicateOf: existing,
        session,
      };
    }
  }

  const group = badge.group ? normalizeSpaces(badge.group) : undefined;
  const role = badge.role ? normalizeSpaces(badge.role) : undefined;
  const notes = options?.notes ? normalizeSpaces(options.notes) : undefined;
  const status =
    options?.statusOverride ?? resolveStatusForScan(session.config, nowMs);
  const formattedTime = formatTimeMinutes(getLocalMinutesOfDay(nowMs));

  const record: CheckInRecord = {
    id,
    name,
    ...(group ? { group } : {}),
    ...(role ? { role } : {}),
    status,
    dateIso: formatLocalDateIso(nowMs),
    ...(status !== 'excused'
      ? { timeIn: formattedTime, timeInMs: nowMs }
      : {}),
    source: 'manual',
    ...(notes ? { notes } : {}),
  };

  return {
    outcome: status === 'late' ? 'checked_in_late' : 'checked_in',
    message:
      status === 'excused'
        ? `${record.name} marked excused.`
        : `${record.name} added manually (${status}) at ${formattedTime}.`,
    record,
    session: {
      ...session,
      records: [...session.records, record],
      updatedAtIso: new Date(nowMs).toISOString(),
    },
  };
}

export function removeCheckInRecord(
  session: CheckInSession,
  id: string,
  nowMs = Date.now()
): CheckInSession {
  const target = normalizeKey(id);
  const nextRecords = session.records.filter(
    (r) => normalizeKey(r.id) !== target
  );
  if (nextRecords.length === session.records.length) return session;
  return {
    ...session,
    records: nextRecords,
    updatedAtIso: new Date(nowMs).toISOString(),
  };
}

export function mergeCheckInSessions(
  base: CheckInSession,
  incoming: CheckInSession,
  nowMs = Date.now()
): CheckInSession {
  const merged = new Map<string, CheckInRecord>();
  for (const rec of base.records) {
    merged.set(normalizeKey(rec.id), rec);
  }

  for (const rec of incoming.records) {
    const key = normalizeKey(rec.id);
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, rec);
      continue;
    }

    // Keep earliest check-in time & latest check-out time
    const takeIncomingIn =
      rec.timeInMs !== undefined &&
      (prev.timeInMs === undefined || rec.timeInMs < prev.timeInMs);
    const takeIncomingOut =
      rec.timeOutMs !== undefined &&
      (prev.timeOutMs === undefined || rec.timeOutMs > prev.timeOutMs);

    const group = prev.group ?? rec.group;
    const role = prev.role ?? rec.role;
    const notes =
      prev.notes && rec.notes && prev.notes !== rec.notes
        ? `${prev.notes}; ${rec.notes}`
        : (prev.notes ?? rec.notes);
    const timeIn = takeIncomingIn ? rec.timeIn : (prev.timeIn ?? rec.timeIn);
    const timeInMs = takeIncomingIn
      ? rec.timeInMs
      : (prev.timeInMs ?? rec.timeInMs);
    const timeOut = takeIncomingOut
      ? rec.timeOut
      : (prev.timeOut ?? rec.timeOut);
    const timeOutMs = takeIncomingOut
      ? rec.timeOutMs
      : (prev.timeOutMs ?? rec.timeOutMs);

    merged.set(key, {
      ...prev,
      ...(group ? { group } : {}),
      ...(role ? { role } : {}),
      status: takeIncomingIn ? rec.status : prev.status,
      ...(timeIn ? { timeIn } : {}),
      ...(timeInMs !== undefined ? { timeInMs } : {}),
      ...(timeOut ? { timeOut } : {}),
      ...(timeOutMs !== undefined ? { timeOutMs } : {}),
      source: takeIncomingIn ? rec.source : prev.source,
      ...(notes ? { notes } : {}),
    });
  }

  return {
    ...base,
    records: Array.from(merged.values()),
    updatedAtIso: new Date(nowMs).toISOString(),
  };
}

export function getCheckInStats(session: CheckInSession): CheckInStats {
  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let checkedOutCount = 0;

  const recordedKeys = new Set<string>();
  for (const r of session.records) {
    recordedKeys.add(normalizeKey(r.id));
    if (r.status === 'present') presentCount++;
    else if (r.status === 'late') lateCount++;
    else if (r.status === 'excused') excusedCount++;
    if (r.timeOut) checkedOutCount++;
  }

  const rosterKeys = new Set(
    session.config.expectedRoster.map((entry) => normalizeKey(entry.id))
  );
  const rosterPending = session.config.expectedRoster.filter(
    (entry) => !recordedKeys.has(normalizeKey(entry.id))
  );
  const rosterMatchedCount =
    session.config.expectedRoster.length - rosterPending.length;
  const walkInCount =
    rosterKeys.size > 0
      ? session.records.filter((r) => !rosterKeys.has(normalizeKey(r.id)))
          .length
      : 0;

  const totalCheckedIn = presentCount + lateCount;
  const rateDenom =
    rosterKeys.size > 0
      ? Math.max(0, rosterKeys.size - excusedCount)
      : totalCheckedIn;
  const attendanceRate =
    rateDenom > 0 ? Math.min(100, (totalCheckedIn / rateDenom) * 100) : 0;

  return {
    totalCheckedIn,
    presentCount,
    lateCount,
    excusedCount,
    checkedOutCount,
    walkInCount,
    rosterCount: session.config.expectedRoster.length,
    rosterMatchedCount,
    rosterPending,
    attendanceRate,
  };
}

export function checkInSessionToRawTable(
  session: CheckInSession,
  includeAbsentees = true
): RawTable {
  const headers = [
    'ID',
    'Name',
    'Section',
    'Role',
    'Date',
    'Status',
    'Time In',
    'Time Out',
    'Source',
    'Notes',
  ];

  const rows: string[][] = session.records.map((r) => [
    r.id,
    r.name,
    r.group ?? '',
    r.role ?? '',
    r.dateIso,
    r.status,
    r.timeIn ?? '',
    r.timeOut ?? '',
    r.source,
    r.notes ?? '',
  ]);

  if (includeAbsentees && session.config.expectedRoster.length > 0) {
    const recordedKeys = new Set(
      session.records.map((r) => normalizeKey(r.id))
    );
    for (const entry of session.config.expectedRoster) {
      if (recordedKeys.has(normalizeKey(entry.id))) continue;
      rows.push([
        entry.id,
        entry.name,
        entry.group ?? '',
        entry.role ?? '',
        session.config.dateIso,
        'absent',
        '',
        '',
        'roster',
        'No scan recorded',
      ]);
    }
  }

  return {
    fileName: `${slugify(session.config.eventName)}-${session.config.dateIso}.csv`,
    headers,
    rows,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function checkInSessionToCsv(
  session: CheckInSession,
  includeAbsentees = true
): string {
  const table = checkInSessionToRawTable(session, includeAbsentees);
  const lines = [table.headers, ...table.rows].map((row) =>
    row.map(escapeCsvCell).join(',')
  );
  return lines.join('\r\n');
}

export function serializeCheckInSession(session: CheckInSession): string {
  return JSON.stringify(session);
}

export function deserializeCheckInSession(
  rawJson: string
): CheckInSession | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Partial<CheckInSession>;
    if (
      !obj.config ||
      typeof obj.config.eventId !== 'string' ||
      typeof obj.config.eventName !== 'string' ||
      !Array.isArray(obj.records)
    ) {
      return null;
    }
    return {
      config: {
        ...obj.config,
        expectedRoster: Array.isArray(obj.config.expectedRoster)
          ? obj.config.expectedRoster
          : [],
      },
      records: obj.records,
      createdAtIso:
        typeof obj.createdAtIso === 'string'
          ? obj.createdAtIso
          : new Date().toISOString(),
      updatedAtIso:
        typeof obj.updatedAtIso === 'string'
          ? obj.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}