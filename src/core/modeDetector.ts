import type { RawTable } from './types';

export type DatasetMode = 'survey' | 'money' | 'attendance' | 'explore';

export type ModeConfidence = 'high' | 'medium' | 'low';

export interface ModeScores {
  survey: number;
  money: number;
  attendance: number;
  explore: number;
}

export interface ModeMatchedColumns {
  ratingColumns: number[];
  moneyColumns: number[];
  attendanceColumns: number[];
  dateColumns: number[];
}

export interface ModeDetectionResult {
  mode: DatasetMode;
  confidence: ModeConfidence;
  scores: ModeScores;
  reasons: string[];
  matchedColumns: ModeMatchedColumns;
}

const LIKERT_VALUES = new Set<string>([
  'strongly disagree',
  'disagree',
  'neutral',
  'neither agree nor disagree',
  'agree',
  'strongly agree',
  'very dissatisfied',
  'dissatisfied',
  'satisfied',
  'very satisfied',
  'very poor',
  'poor',
  'fair',
  'good',
  'excellent',
]);

const ONE_TO_FIVE_RE = /^[1-5](\.0+)?$/;

const DATE_HEADER_RE =
  /^(?:\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{2,4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:\s+\d{2,4})?|(?:day|week|session|meeting|class)\s*#?\d+)$/i;

const MONEY_HEADER_RE =
  /\b(amount|amt|price|unit\s*price|cost|subtotal|sub-?total|grand\s*total|total|balance|bal|fee|fees|tax|vat|discount|paid|payment|pay|revenue|sales|income|expense|expenses|expenditure|budget|fund|funds|collection|remittance|deposit|withdrawal|debit|credit|cash|gcash|maya|php|peso|pesos|usd|salary|wage|allowance|profit|loss|net|gross|receipt|invoice|change|tendered|refund|bill|fare)\b/i;

const MONEY_TX_META_HEADER_RE =
  /\b(date|transaction|txn|ref(?:erence)?|or\s*(?:no\.?|#|number)|receipt|invoice|vendor|merchant|supplier|payee|category|item|description|particulars|payment\s*method|mode\s*of\s*payment|mop|qty|quantity|pcs|units?|status)\b/i;

const CURRENCY_VALUE_RE =
  /^(?:[+-]?\s*(?:₱|php\.?|[$€£¥]|usd)\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|[+-]?\s*p(?:\s+\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{2})|\(?[+-]?\s*(?:₱|php\.?|[$€£¥]|usd)?\s*\d{1,3}(?:,\d{3})+\.\d{1,2}\)?|\(?[+-]?\s*(?:₱|php\.?|[$€£¥]|usd)?\s*\d+\.\d{2}\)?)$/i;

const PLAIN_NUMBER_RE =
  /^[+-]?\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^[+-]?\d+(?:\.\d+)?$/;

const ATTENDANCE_HEADER_RE =
  /\b(attendance|attended|present|absent|late|tardy|excused|time[\s_-]*in|time[\s_-]*out|check[\s_-]*in|check[\s_-]*out|sign[\s_-]*in|sign[\s_-]*out|log[\s_-]*in|log[\s_-]*out|arrival|departure|roll\s*call|status)\b/i;

const STRONG_ATTENDANCE_HEADER_RE =
  /\b(attendance|attended|present|absent|late|tardy|excused|time[\s_-]*in|time[\s_-]*out|check[\s_-]*in|check[\s_-]*out|sign[\s_-]*in|sign[\s_-]*out|log[\s_-]*in|log[\s_-]*out|roll\s*call)\b/i;

const ATTENDANCE_STATUS_FULL_RE =
  /^(?:present|absent|late|tardy|excused|unexcused|on[\s-]*time|checked[\s-]*in|signed[\s-]*in|attended|did\s+not\s+attend|no[\s-]*show|half[\s-]*day|leave|sick\s+leave|official\s+business|ob|wfh|remote|in[\s-]*person|online|cutting|dropped)$/i;

const ATTENDANCE_STATUS_SHORT_RE = /^(?:p|a|l|e|t|ob|✓|✔|✗|✘|×|x)$/i;

const ATTENDANCE_MARK_RE = /^(?:p|a|l|e|t|✓|✔|✗|✘|×|x|1|0|yes|no|y|n)$/i;

const TIME_VALUE_RE = /^\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?$/i;

const SURVEY_HEADER_RE =
  /\b(rate|rating|ratings|score|satisf|agree|disagree|opinion|feedback|suggestion|suggestions|comment|comments|remarks|recommend|quality|service|evaluation|evaluate|survey|likelihood|experience|strongly|fair|poor|excellent)\b/i;

const SURVEY_QUESTION_HEADER_RE = /\[.+\]|\?|\bhow\b|\bto what extent\b/i;

const NON_RATING_HEADER_RE =
  /^(?:id|no\.?|#|num|number|index|idx|row|seq|rank)$|\b(qty|quantity|pcs|pieces|units?|count|number\s+of|items?\s+sold|stock|inventory|age|year\s*level|grade\s*level|batch|hours?|mins?|minutes?)\b/i;

const MIN_MODE_SCORE = 40;

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function parsePlainNumber(value: string): number | null {
  if (!PLAIN_NUMBER_RE.test(value)) return null;
  const parsed = Number(value.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

export function detectDatasetMode(table: RawTable): ModeDetectionResult {
  const activeRows = table.rows.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );

  const emptyResult: ModeDetectionResult = {
    mode: 'explore',
    confidence: 'low',
    scores: { survey: 0, money: 0, attendance: 0, explore: 100 },
    reasons: ['Not enough headers or data rows to detect a specialized mode'],
    matchedColumns: {
      ratingColumns: [],
      moneyColumns: [],
      attendanceColumns: [],
      dateColumns: [],
    },
  };

  if (table.headers.length === 0 || activeRows.length === 0) {
    return emptyResult;
  }

  const totalCols = Math.max(1, table.headers.length);

  const ratingColumns: number[] = [];
  const moneyColumns: number[] = [];
  const attendanceColumns: number[] = [];
  const dateColumns: number[] = [];

  let currencyCols = 0;
  let numericMoneyCols = 0;
  let moneyMetaCols = 0;
  let moneyHeaderCols = 0;

  let strongAttHeaders = 0;
  let fullStatusCols = 0;
  let timeInOutCols = 0;

  let likertCols = 0;
  let numericRatingCols = 0;
  let surveyTextCols = 0;

  table.headers.forEach((rawHeader, index) => {
    const header = normalizeSpaces(rawHeader);
    const values = activeRows
      .map((row) => normalizeSpaces(row[index] ?? ''))
      .filter((v) => v.length > 0);

    if (values.length === 0) return;

    const isMoneyHeader = MONEY_HEADER_RE.test(header);
    const isMoneyMetaHeader = MONEY_TX_META_HEADER_RE.test(header);
    const isNonRatingHeader = NON_RATING_HEADER_RE.test(header);
    const isSurveyHeader =
      SURVEY_HEADER_RE.test(header) || SURVEY_QUESTION_HEADER_RE.test(header);
    const isDateHeader = DATE_HEADER_RE.test(header);
    const isStrongAttHeader = STRONG_ATTENDANCE_HEADER_RE.test(header);
    const isAttHeader = ATTENDANCE_HEADER_RE.test(header);

    if (isMoneyHeader) moneyHeaderCols++;
    if (isMoneyMetaHeader) moneyMetaCols++;
    if (isStrongAttHeader) strongAttHeaders++;

    const count = values.length;
    const currencyRatio =
      values.filter((v) => CURRENCY_VALUE_RE.test(v)).length / count;
    const plainNumRatio =
      values.filter((v) => PLAIN_NUMBER_RE.test(v)).length / count;
    const oneToFiveRatio =
      values.filter((v) => ONE_TO_FIVE_RE.test(v)).length / count;
    const likertRatio =
      values.filter((v) => LIKERT_VALUES.has(v.toLowerCase())).length / count;

    let isMoneyCol = false;
    if (currencyRatio >= 0.6) {
      currencyCols++;
      isMoneyCol = true;
      moneyColumns.push(index);
    } else if (
      isMoneyHeader &&
      plainNumRatio >= 0.7 &&
      !(oneToFiveRatio >= 0.8 && isSurveyHeader)
    ) {
      const nums = values
        .map(parsePlainNumber)
        .filter((n): n is number => n !== null);
      if (nums.some((n) => n > 5 || n <= 0 || !Number.isInteger(n))) {
        numericMoneyCols++;
        isMoneyCol = true;
        moneyColumns.push(index);
      }
    }

    const fullStatusRatio =
      values.filter((v) => ATTENDANCE_STATUS_FULL_RE.test(v)).length / count;
    const shortStatusRatio =
      values.filter((v) => ATTENDANCE_STATUS_SHORT_RE.test(v)).length / count;
    const markRatio =
      values.filter((v) => ATTENDANCE_MARK_RE.test(v)).length / count;
    const timeRatio =
      values.filter((v) => TIME_VALUE_RE.test(v)).length / count;

    let isAttCol = false;
    if (fullStatusRatio >= 0.6 || (isAttHeader && shortStatusRatio >= 0.7)) {
      fullStatusCols++;
      isAttCol = true;
      attendanceColumns.push(index);
    }

    const isDateMatrixCol =
      isDateHeader && (markRatio >= 0.6 || fullStatusRatio >= 0.6);
    if (isDateMatrixCol) {
      dateColumns.push(index);
      if (!isAttCol) {
        isAttCol = true;
        attendanceColumns.push(index);
      }
    }

    if (timeRatio >= 0.6 && isStrongAttHeader) {
      timeInOutCols++;
      if (!isAttCol) {
        attendanceColumns.push(index);
      }
    }

    if (likertRatio >= 0.7) {
      likertCols++;
      ratingColumns.push(index);
    } else if (
      oneToFiveRatio >= 0.8 &&
      !isNonRatingHeader &&
      !isDateMatrixCol &&
      !isMoneyCol
    ) {
      numericRatingCols++;
      ratingColumns.push(index);
    }

    if (
      isSurveyHeader &&
      likertRatio < 0.7 &&
      oneToFiveRatio < 0.8 &&
      !isMoneyHeader &&
      !isStrongAttHeader
    ) {
      surveyTextCols++;
    }
  });

  const totalRatingCols = likertCols + numericRatingCols;

  let surveyScore = 0;
  if (totalRatingCols >= 1) {
    surveyScore += Math.min(55, totalRatingCols * 18);
    surveyScore += Math.min(25, Math.round((totalRatingCols / totalCols) * 40));
  }
  if (likertCols >= 1) surveyScore += 15;
  if (surveyTextCols >= 1) surveyScore += Math.min(15, surveyTextCols * 8);
  if (dateColumns.length >= 3) surveyScore = Math.max(0, surveyScore - 35);
  if (currencyCols >= 1 || numericMoneyCols >= 2) {
    surveyScore = Math.max(0, surveyScore - 25);
  }
  surveyScore = Math.min(100, surveyScore);

  let moneyScore = 0;
  if (currencyCols >= 1) moneyScore += Math.min(50, currencyCols * 28);
  if (numericMoneyCols >= 1) moneyScore += Math.min(45, numericMoneyCols * 24);
  if (currencyCols + numericMoneyCols >= 1) {
    moneyScore += Math.min(20, moneyMetaCols * 6);
    moneyScore += Math.min(15, moneyHeaderCols * 5);
  } else if (moneyHeaderCols >= 2 && moneyMetaCols >= 1) {
    moneyScore += 25;
  }
  moneyScore = Math.min(100, moneyScore);

  let attendanceScore = 0;
  if (fullStatusCols >= 1) {
    attendanceScore += Math.min(50, fullStatusCols * 35);
  }
  if (dateColumns.length >= 1) {
    attendanceScore += Math.min(65, 25 + dateColumns.length * 14);
  }
  if (timeInOutCols >= 1) {
    attendanceScore += Math.min(55, 20 + timeInOutCols * 25);
  }
  if (strongAttHeaders >= 1) {
    attendanceScore += Math.min(30, strongAttHeaders * 18);
  }
  attendanceScore = Math.min(100, attendanceScore);

  let bestMode: Exclude<DatasetMode, 'explore'> = 'survey';
  let bestScore = surveyScore;
  if (moneyScore > bestScore) {
    bestMode = 'money';
    bestScore = moneyScore;
  }
  if (attendanceScore > bestScore) {
    bestMode = 'attendance';
    bestScore = attendanceScore;
  }

  const mode: DatasetMode = bestScore >= MIN_MODE_SCORE ? bestMode : 'explore';
  const exploreScore =
    mode === 'explore'
      ? Math.max(60, 100 - bestScore)
      : Math.max(0, 100 - bestScore);

  const confidence: ModeConfidence =
    mode === 'explore'
      ? bestScore < 20
        ? 'high'
        : 'medium'
      : bestScore >= 70
        ? 'high'
        : 'medium';

  const reasons: string[] = [];
  if (mode === 'survey') {
    if (numericRatingCols > 0) {
      reasons.push(
        `${numericRatingCols} numeric 1–5 rating column${numericRatingCols === 1 ? '' : 's'} detected`
      );
    }
    if (likertCols > 0) {
      reasons.push(
        `${likertCols} Likert scale column${likertCols === 1 ? '' : 's'} detected`
      );
    }
    if (surveyTextCols > 0) {
      reasons.push(
        `${surveyTextCols} open-feedback/comment column${surveyTextCols === 1 ? '' : 's'} detected`
      );
    }
  } else if (mode === 'money') {
    if (currencyCols > 0) {
      reasons.push(
        `${currencyCols} currency/decimal column${currencyCols === 1 ? '' : 's'} detected`
      );
    }
    if (numericMoneyCols > 0) {
      reasons.push(
        `${numericMoneyCols} numeric financial column${numericMoneyCols === 1 ? '' : 's'} detected`
      );
    }
    if (moneyMetaCols > 0) {
      reasons.push(
        `${moneyMetaCols} transaction metadata column${moneyMetaCols === 1 ? '' : 's'} detected`
      );
    }
  } else if (mode === 'attendance') {
    if (fullStatusCols > 0) {
      reasons.push(
        `${fullStatusCols} attendance status column${fullStatusCols === 1 ? '' : 's'} detected`
      );
    }
    if (dateColumns.length > 0) {
      reasons.push(
        `${dateColumns.length} date/session matrix column${dateColumns.length === 1 ? '' : 's'} detected`
      );
    }
    if (timeInOutCols > 0) {
      reasons.push(
        `${timeInOutCols} time-in/time-out column${timeInOutCols === 1 ? '' : 's'} detected`
      );
    }
  } else {
    reasons.push(
      'No strong survey, money, or attendance pattern crossed the detection threshold'
    );
  }

  return {
    mode,
    confidence,
    scores: {
      survey: surveyScore,
      money: moneyScore,
      attendance: attendanceScore,
      explore: exploreScore,
    },
    reasons,
    matchedColumns: {
      ratingColumns,
      moneyColumns,
      attendanceColumns,
      dateColumns,
    },
  };
}