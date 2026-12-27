import type {
  ColumnConfig,
  ColumnRole,
  MetaField,
  RawTable,
  ReportConfig,
} from './types';

export const GENERAL_GROUP_KEY = 'general';
export const GENERAL_GROUP_LABEL = 'General Suggestions';

const AGREEMENT_SCALES: string[][] = [
  ['strongly disagree', 'disagree', 'neutral', 'agree', 'strongly agree'],
  [
    'strongly disagree',
    'disagree',
    'neither agree nor disagree',
    'agree',
    'strongly agree',
  ],
  [
    'very dissatisfied',
    'dissatisfied',
    'neutral',
    'satisfied',
    'very satisfied',
  ],
  ['very poor', 'poor', 'fair', 'good', 'excellent'],
];

const GENERAL_SUGGESTION_WORDS_RE =
  /\b(other|others|suggestion|suggestions|comment|comments|feedback|remarks)\b/i;

const ONLY_SUGGESTION_LABEL_RE =
  /^(general\s+|other\s+|additional\s+|any\s+)*(other|others|suggestion|suggestions|comment|comments|feedback|remarks)(\s+or\s+(suggestion|suggestions|comment|comments|feedback))?[\s:.?!-]*$/i;

const ROLE_HEADER_RE =
  /(?:\b(role|respondent\s*type|type\s*of\s*respondent|user\s*type|respondent\s*classification|classification\s*of\s*respondent|position|designation|affiliation|occupation|persona)\b|^(i\s+am|i'?m\s+a|you\s+are|are\s+you|who\s+are\s+you|select\s+your\s+role|what\s+is\s+your\s+role|respondent\s+is)\b)/i;

const SECTION_HEADER_RE =
  /\b(section|course|year\s*(?:and|&|\/)\s*section|yr\.?\s*(?:and|&|\/)\s*sec\.?|year\s*level|yr\.?\s*level|grade\s*level|grade\s*(?:and|&|\/)\s*section|class\s*section|program|department|strand|academic\s*track|block|batch|bsit|bsed|bsba|bsoa|bscs|bsece|bsme|bsce|bsee|bspsy|bspsych|bshrm|bshm|bstm|dit|domt|stem|humss|abm|gas|tvl)\b/i;

const CORE_ROLE_VALUE_RE =
  /^(student|admin|administrator|faculty|staff|teacher|professor|instructor|employee|personnel|non[\s-]?teaching|utility|guard|security|visitor|guest|alumni|alumnus|alumna|parent|guardian|outsider|client|customer|member|officer|volunteer|intern|trainee|ojt|participant|attendee|speaker|organizer)s?$/i;

const OTHER_ROLE_VALUE_RE = /^(other|others|n\/?a|none|prefer not to say)$/i;
const NOISE_VALUE_RE = /^(n\/?a|na|none|nothing|nil|-+|_+|\.+)$/i;

const SECTION_VALUE_RE =
  /(?:\b(?:bs|ba|ab|be|bped|bsed|bsit|bsba|bsoa|bsece|bsme|bsce|bsee|bscpe|bsie|bsa|bsma|bsais|bspsy|bspsych|bsmm|bshrm|bshm|bstm|bscs|bsis|bsemc|bsn|bsp|dit|domt|dmm|hrm|mm|oa|it|cs|ece|me|ce|ee|ie|abm|stem|humss|gas|tvl|he|ict|arts|grade)\b[\s\-./,()]*[a-z]*[\s\-./,()]*\d+(?:\s*[-–/.,]?\s*(?:\d+|l|[a-z]|ladderized?))?\b|\b[a-z]{2,10}[\s\-]+\d+\s*(?:[-–,]\s*(?:\d+|l|[a-z]))\b|\b(?:[a-z]{2,10}\s*[-–]?\s*[1-4]\s*[-–]?\s*[a-zl])\b|^\d{1,2}\s*[-–]\s*[a-z]{2,10}(?:\s*[-–]\s*[a-z0-9]+)?$)/i;

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function stripTrailingNumber(header: string): string {
  return normalizeSpaces(header).replace(/\s+\d+$/, '').trim();
}

function toGroupKey(label: string): string {
  return normalizeSpaces(label).toLowerCase();
}

function detectMetaField(rawHeader: string): MetaField | undefined {
  const h = normalizeSpaces(rawHeader).toLowerCase();

  if (/\btimestamp\b/.test(h)) return 'timestamp';
  if (/\be-?mail\b/.test(h)) return 'email';
  if (/\b(first\s*name|given\s*name|fname)\b/.test(h)) return 'firstName';
  if (/\b(middle\s*name|middle\s*initial|mname)\b/.test(h)) return 'middleName';
  if (/\b(last\s*name|surname|family\s*name|lname)\b/.test(h)) return 'lastName';
  if (/^(your\s+)?(full\s+)?name$/.test(h)) return 'fullName';
  if (ROLE_HEADER_RE.test(h)) return 'role';
  if (SECTION_HEADER_RE.test(h)) return 'section';
  return undefined;
}

function detectMetaFieldByValues(
  rawHeader: string,
  values: string[]
): MetaField | undefined {
  const header = normalizeSpaces(rawHeader);
  if (
    ONLY_SUGGESTION_LABEL_RE.test(header) ||
    GENERAL_SUGGESTION_WORDS_RE.test(header) ||
    values.length === 0
  ) {
    return undefined;
  }

  let coreHits = 0;
  let validRoleHits = 0;
  let allShort = true;
  const uniqueRoles = new Set<string>();

  for (const raw of values) {
    const v = normalizeSpaces(raw);
    if (v.length > 30) {
      allShort = false;
      break;
    }
    if (CORE_ROLE_VALUE_RE.test(v)) {
      coreHits++;
      validRoleHits++;
      uniqueRoles.add(v.toLowerCase());
    } else if (OTHER_ROLE_VALUE_RE.test(v)) {
      validRoleHits++;
      uniqueRoles.add(v.toLowerCase());
    }
  }

  if (
    allShort &&
    coreHits >= 1 &&
    validRoleHits / values.length >= 0.75 &&
    uniqueRoles.size <= 12
  ) {
    return 'role';
  }

  const meaningful = values
    .map(normalizeSpaces)
    .filter((v) => v.length > 0 && !NOISE_VALUE_RE.test(v));

  if (meaningful.length > 0) {
    const secHits = meaningful.filter(
      (v) => v.length <= 45 && SECTION_VALUE_RE.test(v)
    ).length;
    const minHits = meaningful.length <= 2 ? 1 : 2;
    if (secHits >= minHits && secHits / meaningful.length >= 0.6) {
      return 'section';
    }
  }

  return undefined;
}

function detectNumericRating(values: string[]): boolean {
  if (values.length === 0) return false;
  let valid = 0;
  for (const v of values) {
    if (/^[1-5](\.0+)?$/.test(v)) valid++;
  }
  return valid / values.length >= 0.8;
}

function detectAgreementScale(values: string[]): string[] | undefined {
  if (values.length === 0) return undefined;
  const lowered = values.map((v) => normalizeSpaces(v).toLowerCase());

  for (const scale of AGREEMENT_SCALES) {
    const scaleSet = new Set(scale);
    let matches = 0;
    for (const v of lowered) {
      if (scaleSet.has(v)) matches++;
    }
    if (matches / lowered.length >= 0.7) {
      return scale.map((label) =>
        label.replace(/\b\w/g, (ch) => ch.toUpperCase())
      );
    }
  }
  return undefined;
}

function extractBracketTopic(header: string): {
  base: string;
  bracket?: string;
} {
  const match = header.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!match) return { base: header };
  return {
    base: normalizeSpaces(match[1] ?? header),
    bracket: normalizeSpaces(match[2] ?? ''),
  };
}

export function detectReportConfig(
  table: RawTable,
  groupingEnabled = true
): ReportConfig {
  const columns: ColumnConfig[] = [];
  const groupLabels: Record<string, string> = {};
  const knownRatingGroups: { key: string; label: string }[] = [];
  const questionCounter: Record<string, number> = {};

  const interim = table.headers.map((rawHeader, index) => {
    const header = normalizeSpaces(rawHeader);
    const values = table.rows
      .map((r) => (r[index] ?? '').trim())
      .filter((v) => v.length > 0);

    const metaFieldByHeader = detectMetaField(header);
    const isNumericRating = !metaFieldByHeader && detectNumericRating(values);
    const scaleLabels =
      !metaFieldByHeader && !isNumericRating
        ? detectAgreementScale(values)
        : undefined;
    const metaField =
      metaFieldByHeader ??
      (!isNumericRating && !scaleLabels
        ? detectMetaFieldByValues(header, values)
        : undefined);

    let role: ColumnRole = 'comment';
    if (metaField) {
      role = 'metadata';
    } else if (isNumericRating || scaleLabels) {
      role = 'rating';
    }

    const { base, bracket } = extractBracketTopic(header);
    const groupedBase = groupingEnabled ? stripTrailingNumber(base) : base;

    return {
      index,
      rawHeader: header,
      values,
      metaField,
      scaleLabels,
      role,
      groupedBase: groupedBase || header || `Column ${index + 1}`,
      bracket,
    };
  });

  for (const col of interim) {
    if (col.role !== 'rating') continue;
    const key = toGroupKey(col.groupedBase);
    if (!groupLabels[key]) {
      groupLabels[key] = col.groupedBase;
      knownRatingGroups.push({ key, label: col.groupedBase });
    }
  }

  knownRatingGroups.sort((a, b) => b.label.length - a.label.length);

  for (const col of interim) {
    if (col.role === 'metadata') {
      columns.push({
        index: col.index,
        rawHeader: col.rawHeader,
        role: 'metadata',
        groupKey: 'metadata',
        groupLabel: 'Respondent Metadata',
        questionLabel: col.rawHeader,
        metaField: col.metaField,
      });
      continue;
    }

    if (col.role === 'rating') {
      const key = toGroupKey(col.groupedBase);
      const nextQ = (questionCounter[key] ?? 0) + 1;
      questionCounter[key] = nextQ;

      columns.push({
        index: col.index,
        rawHeader: col.rawHeader,
        role: 'rating',
        groupKey: key,
        groupLabel: groupLabels[key] ?? col.groupedBase,
        questionLabel: col.bracket || `Q${nextQ}`,
        scaleLabels: col.scaleLabels,
      });
      continue;
    }

    const headerLower = col.rawHeader.toLowerCase();
    let matchedGroupKey = GENERAL_GROUP_KEY;
    let matchedGroupLabel = GENERAL_GROUP_LABEL;

    if (!ONLY_SUGGESTION_LABEL_RE.test(col.rawHeader)) {
      const hit = knownRatingGroups.find((g) => {
        const escaped = g.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`, 'i').test(headerLower);
      });

      if (hit) {
        matchedGroupKey = hit.key;
        matchedGroupLabel = hit.label;
      } else if (!GENERAL_SUGGESTION_WORDS_RE.test(col.rawHeader)) {
        const key = toGroupKey(col.groupedBase);
        matchedGroupKey = key;
        matchedGroupLabel = col.groupedBase;
      }
    }

    if (!groupLabels[matchedGroupKey]) {
      groupLabels[matchedGroupKey] = matchedGroupLabel;
    }

    columns.push({
      index: col.index,
      rawHeader: col.rawHeader,
      role: col.values.length === 0 ? 'ignore' : 'comment',
      groupKey: matchedGroupKey,
      groupLabel: groupLabels[matchedGroupKey] ?? matchedGroupLabel,
      questionLabel: col.rawHeader,
    });
  }

  return { groupingEnabled, groupLabels, columns };
}