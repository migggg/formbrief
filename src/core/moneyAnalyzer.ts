import type { RawTable } from './types';

export type MoneyDirection = 'mixed' | 'inflow' | 'outflow';
export type MoneyTone = 'positive' | 'warning' | 'neutral';

export interface MoneyColumnMap {
  dateIndex?: number;
  amountIndex?: number;
  inflowIndex?: number;
  outflowIndex?: number;
  typeIndex?: number;
  categoryIndex?: number;
  itemIndex?: number;
  quantityIndex?: number;
  unitPriceIndex?: number;
  paymentMethodIndex?: number;
  partyIndex?: number;
  notesIndex?: number;
  usedComputedTotal: boolean;
}

export interface MoneyTransactionRef {
  rowIndex: number;
  label: string;
  amount: number;
  date?: string;
  category?: string;
}

export interface MoneySummary {
  totalInflow: number;
  totalOutflow: number;
  netTotal: number;
  grossVolume: number;
  transactionCount: number;
  inflowCount: number;
  outflowCount: number;
  averageTransaction: number;
  medianTransaction: number;
  largestInflow?: MoneyTransactionRef;
  largestOutflow?: MoneyTransactionRef;
  missingAmountRows: number;
  skippedSummaryRows: number;
}

export interface MoneyCategoryBreakdown {
  label: string;
  inflow: number;
  outflow: number;
  net: number;
  gross: number;
  count: number;
  sharePercent: number;
}

export interface MoneyPaymentBreakdown {
  label: string;
  total: number;
  count: number;
  sharePercent: number;
}

export interface MoneyItemBreakdown {
  label: string;
  total: number;
  quantity: number;
  count: number;
}

export interface MoneyTimelinePoint {
  period: string;
  label: string;
  inflow: number;
  outflow: number;
  net: number;
  count: number;
}

export interface MoneyInsight {
  id: string;
  tone: MoneyTone;
  headline: string;
  detail: string;
  metric?: string;
}

export interface MoneySnapshot {
  fileName: string;
  direction: MoneyDirection;
  currencySymbol: string;
  columns: MoneyColumnMap;
  summary: MoneySummary;
  byCategory: MoneyCategoryBreakdown[];
  byPaymentMethod: MoneyPaymentBreakdown[];
  topItems: MoneyItemBreakdown[];
  timeline: MoneyTimelinePoint[];
  timelineGranularity: 'day' | 'month';
  headline: string;
  insights: MoneyInsight[];
}

const DATE_COL_RE =
  /\b(date|day|timestamp|datetime|txn\s*date|transaction\s*date|paid\s*on|period)\b/i;
const INFLOW_COL_RE =
  /\b(income|inflow|cash[\s_-]*in|sales|revenue|receipts?|collections?|deposits?|credit|received|money[\s_-]*in)\b/i;
const OUTFLOW_COL_RE =
  /\b(expense|expenses|outflow|cash[\s_-]*out|cost|costs|spend|spending|expenditure|withdrawals?|debit|disbursement|payout|paid[\s_-]*out|money[\s_-]*out)\b/i;
const TOTAL_AMOUNT_COL_RE =
  /\b(grand\s*total|line\s*total|sub[\s_-]*total|total\s*amount|total\s*price|total\s*cost|total|amount|amt|payment|paid|fare|fee|fees|bill|net\s*amount|gross\s*amount)\b/i;
const UNIT_PRICE_COL_RE = /\b(unit\s*price|price\s*per|rate|unit\s*cost|price)\b/i;
const BALANCE_COL_RE = /\b(running\s*balance|ending\s*balance|balance|bal)\b/i;
const TYPE_COL_RE = /\b(type|txn\s*type|transaction\s*type|entry\s*type|flow|direction|kind|dr\/cr)\b/i;
const CATEGORY_COL_RE = /\b(category|categories|group|classification|account|budget\s*line|expense\s*type|tag)\b/i;
const ITEM_COL_RE = /\b(item|items|product|service|description|particulars|details|memo|entry|title)\b/i;
const QTY_COL_RE = /\b(qty|quantity|pcs|pieces|units?|count|volume|sold)\b/i;
const PAYMENT_COL_RE = /\b(payment\s*method|mode\s*of\s*payment|mop|method|channel|wallet|via|paid\s*via|tender)\b/i;
const PARTY_COL_RE = /\b(vendor|merchant|supplier|payee|store|shop|customer|buyer|client|payer|from|to|name|person)\b/i;
const NOTES_COL_RE = /\b(notes?|remarks?|comment|comments|reference|ref\s*(?:no\.?|#)?|or\s*(?:no\.?|#)|receipt\s*(?:no\.?|#))\b/i;

const INFLOW_TYPE_RE =
  /^(income|in|inflow|cash[\s_-]*in|sale|sales|revenue|credit|cr|deposit|collection|received|receipt|refund\s*in|earning|earnings|payment\s*received|plus|\+)$/i;
const OUTFLOW_TYPE_RE =
  /^(expense|expenses|out|outflow|cash[\s_-]*out|cost|spend|debit|dr|withdrawal|payout|disbursement|paid|refund|bill|fee|purchase|minus|-)$/i;

const EXPENSE_CONTEXT_RE =
  /\b(expense|expenses|cost|costs|spend|spending|expenditure|outflow|disbursement|bills?|purchases?|payouts?|budget\s*spent)\b/i;
const INFLOW_CONTEXT_RE =
  /\b(sales?|revenue|income|collection|collections|earnings?|receipts?|inflow|remittance|pos)\b/i;

const SUMMARY_ROW_RE =
  /^(?:grand\s*total|overall\s*total|sub[\s-]*total|total|totals|sum|balance\s*carried|ending\s*balance|net\s*total)[\s:]*$/i;

const NOISE_RE = /^(?:-|–|—|n\/?a|na|none|nil|null)$/i;

const CURRENCY_HEADER_SYMBOLS: [RegExp, string][] = [
  [/₱|\bphp\b|\bpesos?\b/i, '₱'],
  [/\$|\busd\b|\bdollars?\b/i, '$'],
  [/€|\beur\b|\beuros?\b/i, '€'],
  [/£|\bgbp\b|\bpounds?\b/i, '£'],
  [/¥|\bjpy\b|\byen\b/i, '¥'],
];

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

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function formatMoney(amount: number, currencySymbol = ''): string {
  const abs = Math.abs(amount);
  const formatted = abs.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = amount < 0 ? '-' : '';
  return `${sign}${currencySymbol}${formatted}`;
}

function parseMoneyCell(
  raw: string
): { value: number; currency: string | null } | null {
  const s = normalizeSpaces(raw);
  if (!s || NOISE_RE.test(s)) return null;

  let working = s;
  let negative = false;
  if (working.startsWith('(') && working.endsWith(')')) {
    negative = true;
    working = working.slice(1, -1).trim();
  }

  let currency: string | null = null;
  if (working.includes('₱') || /\bphp\.?\b/i.test(working)) {
    currency = '₱';
  } else if (working.includes('$') || /\busd\b/i.test(working)) {
    currency = '$';
  } else if (working.includes('€') || /\beur\b/i.test(working)) {
    currency = '€';
  } else if (working.includes('£') || /\bgbp\b/i.test(working)) {
    currency = '£';
  } else if (working.includes('¥') || /\bjpy\b/i.test(working)) {
    currency = '¥';
  } else if (
    /^[+-]?\s*p(?:\s+\d|\d{1,3}(?:,\d{3})+|\d+\.\d{2})/i.test(working)
  ) {
    currency = '₱';
  }

  let cleaned = working
    .replace(/(?:₱|[$€£¥]|php\.?|usd|eur|gbp|jpy)/gi, '')
    .trim();

  if (/^[+-]?\s*p(?:\s+\d|\d{1,3}(?:,\d{3})+|\d+\.\d{2})/i.test(cleaned)) {
    cleaned = cleaned.replace(/^([+-]?)\s*p\s*/i, '$1').trim();
  }

  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  cleaned = cleaned.replace(/\s+/g, '');
  if (!/^\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned.replace(/,/g, ''));
  if (!Number.isFinite(parsed)) return null;

  return { value: negative ? -parsed : parsed, currency };
}

function parseQuantityCell(raw: string): number | null {
  const s = normalizeSpaces(raw).replace(/,/g, '');
  if (!s || NOISE_RE.test(s)) return null;
  const cleaned = s.replace(/\s*(?:pcs?|pieces?|units?|x)$/i, '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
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

function formatPeriodLabel(period: string, granularity: 'day' | 'month'): string {
  const parts = period.split('-').map(Number);
  const year = parts[0] ?? 0;
  const monthIdx = (parts[1] ?? 1) - 1;
  const monthName = MONTH_LABELS[monthIdx] ?? period;
  if (granularity === 'month') {
    return `${monthName} ${year}`;
  }
  const day = parts[2] ?? 1;
  return `${monthName} ${day}`;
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
  const leadCells = nonEmpty.slice(0, 2);
  return leadCells.some((cell) => SUMMARY_ROW_RE.test(cell));
}

function detectMoneyColumns(
  headers: string[],
  rows: string[][]
): MoneyColumnMap {
  const normalized = headers.map(normalizeSpaces);
  const colStats = normalized.map((header, index) => {
    const vals = rows.map((r) => normalizeSpaces(r[index] ?? '')).filter(Boolean);
    const moneyRatio =
      vals.length > 0
        ? vals.filter((v) => parseMoneyCell(v) !== null).length / vals.length
        : 0;
    const dateRatio =
      vals.length > 0
        ? vals.filter((v) => parseDateIso(v) !== null).length / vals.length
        : 0;
    const qtyRatio =
      vals.length > 0
        ? vals.filter((v) => parseQuantityCell(v) !== null).length / vals.length
        : 0;
    const typeRatio =
      vals.length > 0
        ? vals.filter(
            (v) => INFLOW_TYPE_RE.test(v) || OUTFLOW_TYPE_RE.test(v)
          ).length / vals.length
        : 0;
    return { index, header, vals, moneyRatio, dateRatio, qtyRatio, typeRatio };
  });

  const used = new Set<number>();
  const pick = (predicate: (s: (typeof colStats)[number]) => boolean): number | undefined => {
    const found = colStats.find((s) => !used.has(s.index) && predicate(s));
    if (!found) return undefined;
    used.add(found.index);
    return found.index;
  };

  const dateIndex = pick(
    (s) => DATE_COL_RE.test(s.header) && s.dateRatio >= 0.4
  ) ?? pick((s) => s.dateRatio >= 0.7 && s.vals.length > 0);

  const typeIndex = pick(
    (s) =>
      (TYPE_COL_RE.test(s.header) && s.typeRatio >= 0.4) || s.typeRatio >= 0.75
  );

  const quantityIndex = pick(
    (s) => QTY_COL_RE.test(s.header) && s.qtyRatio >= 0.5
  );

  const inflowCandidate = colStats.find(
    (s) =>
      !used.has(s.index) &&
      INFLOW_COL_RE.test(s.header) &&
      !OUTFLOW_COL_RE.test(s.header) &&
      !BALANCE_COL_RE.test(s.header) &&
      s.moneyRatio >= 0.3
  );
  const outflowCandidate = colStats.find(
    (s) =>
      !used.has(s.index) &&
      OUTFLOW_COL_RE.test(s.header) &&
      !INFLOW_COL_RE.test(s.header) &&
      !BALANCE_COL_RE.test(s.header) &&
      s.moneyRatio >= 0.3
  );

  let inflowIndex: number | undefined;
  let outflowIndex: number | undefined;
  if (inflowCandidate && outflowCandidate) {
    inflowIndex = inflowCandidate.index;
    outflowIndex = outflowCandidate.index;
    used.add(inflowIndex);
    used.add(outflowIndex);
  }

  let amountIndex: number | undefined;
  if (inflowIndex === undefined && outflowIndex === undefined) {
    amountIndex =
      pick(
        (s) =>
          TOTAL_AMOUNT_COL_RE.test(s.header) &&
          !UNIT_PRICE_COL_RE.test(s.header) &&
          !BALANCE_COL_RE.test(s.header) &&
          s.moneyRatio >= 0.4
      ) ??
      pick(
        (s) =>
          (INFLOW_COL_RE.test(s.header) || OUTFLOW_COL_RE.test(s.header)) &&
          !BALANCE_COL_RE.test(s.header) &&
          s.moneyRatio >= 0.4
      );
  }

  const unitPriceIndex = pick(
    (s) => UNIT_PRICE_COL_RE.test(s.header) && s.moneyRatio >= 0.4
  );

  let usedComputedTotal = false;
  if (
    inflowIndex === undefined &&
    outflowIndex === undefined &&
    amountIndex === undefined
  ) {
    if (unitPriceIndex !== undefined && quantityIndex !== undefined) {
      usedComputedTotal = true;
    } else if (unitPriceIndex !== undefined) {
      amountIndex = unitPriceIndex;
    } else {
      amountIndex = pick(
        (s) => !BALANCE_COL_RE.test(s.header) && s.moneyRatio >= 0.7
      );
    }
  }

  const categoryIndex = pick((s) => CATEGORY_COL_RE.test(s.header));
  const paymentMethodIndex = pick((s) => PAYMENT_COL_RE.test(s.header));
  const itemIndex = pick((s) => ITEM_COL_RE.test(s.header));
  const partyIndex = pick((s) => PARTY_COL_RE.test(s.header));
  const notesIndex = pick((s) => NOTES_COL_RE.test(s.header));

  return {
    ...(dateIndex !== undefined ? { dateIndex } : {}),
    ...(amountIndex !== undefined ? { amountIndex } : {}),
    ...(inflowIndex !== undefined ? { inflowIndex } : {}),
    ...(outflowIndex !== undefined ? { outflowIndex } : {}),
    ...(typeIndex !== undefined ? { typeIndex } : {}),
    ...(categoryIndex !== undefined ? { categoryIndex } : {}),
    ...(itemIndex !== undefined ? { itemIndex } : {}),
    ...(quantityIndex !== undefined ? { quantityIndex } : {}),
    ...(unitPriceIndex !== undefined ? { unitPriceIndex } : {}),
    ...(paymentMethodIndex !== undefined ? { paymentMethodIndex } : {}),
    ...(partyIndex !== undefined ? { partyIndex } : {}),
    ...(notesIndex !== undefined ? { notesIndex } : {}),
    usedComputedTotal,
  };
}

function inferSingleColumnDirection(
  fileName: string,
  amountHeader: string
): 'inflow' | 'outflow' {
  const combined = `${fileName} ${amountHeader}`;
  if (EXPENSE_CONTEXT_RE.test(combined) && !INFLOW_CONTEXT_RE.test(combined)) {
    return 'outflow';
  }
  return 'inflow';
}

function detectCurrencySymbol(
  headers: string[],
  valueCurrencyCounts: Map<string, number>
): string {
  let topSymbol = '';
  let topCount = 0;
  for (const [symbol, count] of valueCurrencyCounts.entries()) {
    if (count > topCount) {
      topSymbol = symbol;
      topCount = count;
    }
  }
  if (topSymbol) return topSymbol;

  const joinedHeaders = headers.join(' ');
  for (const [regex, symbol] of CURRENCY_HEADER_SYMBOLS) {
    if (regex.test(joinedHeaders)) return symbol;
  }
  return '';
}

export function analyzeMoney(table: RawTable): MoneySnapshot {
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

  const columns = detectMoneyColumns(table.headers, activeRows);
  const amountHeader =
    columns.amountIndex !== undefined
      ? (table.headers[columns.amountIndex] ?? '')
      : '';
  const defaultSingleDir = inferSingleColumnDirection(
    table.fileName,
    amountHeader
  );

  const currencyCounts = new Map<string, number>();
  const recordCurrency = (symbol: string | null) => {
    if (!symbol) return;
    currencyCounts.set(symbol, (currencyCounts.get(symbol) ?? 0) + 1);
  };

  interface Entry {
    rowIndex: number;
    inflow: number;
    outflow: number;
    absAmount: number;
    label: string;
    category: string;
    paymentMethod?: string;
    itemLabel?: string;
    quantity: number;
    dateIso?: string;
  }

  const entries: Entry[] = [];
  let missingAmountRows = 0;

  activeRows.forEach((row, idx) => {
    const get = (colIdx?: number) =>
      colIdx !== undefined ? normalizeSpaces(row[colIdx] ?? '') : '';

    const rawItem = get(columns.itemIndex);
    const rawParty = get(columns.partyIndex);
    const rawCategory = get(columns.categoryIndex);
    const rawPayment = get(columns.paymentMethodIndex);
    const rawDate = get(columns.dateIndex);
    const rawType = get(columns.typeIndex);
    const qtyVal =
      columns.quantityIndex !== undefined
        ? parseQuantityCell(get(columns.quantityIndex))
        : null;

    const label = rawItem || rawParty || rawCategory || `Row ${idx + 1}`;
    const category = rawCategory || 'Uncategorized';
    const dateIso = rawDate ? parseDateIso(rawDate) ?? undefined : undefined;

    let inflow = 0;
    let outflow = 0;
    let valid = false;

    if (
      columns.inflowIndex !== undefined &&
      columns.outflowIndex !== undefined
    ) {
      const inParsed = parseMoneyCell(get(columns.inflowIndex));
      const outParsed = parseMoneyCell(get(columns.outflowIndex));
      if (inParsed) {
        recordCurrency(inParsed.currency);
        inflow += Math.abs(inParsed.value);
        valid = true;
      }
      if (outParsed) {
        recordCurrency(outParsed.currency);
        outflow += Math.abs(outParsed.value);
        valid = true;
      }
    } else if (columns.usedComputedTotal) {
      const unitParsed = parseMoneyCell(get(columns.unitPriceIndex));
      if (unitParsed && qtyVal !== null) {
        recordCurrency(unitParsed.currency);
        const total = unitParsed.value * qtyVal;
        if (total < 0) {
          outflow = Math.abs(total);
        } else if (defaultSingleDir === 'outflow') {
          outflow = total;
        } else {
          inflow = total;
        }
        valid = true;
      }
    } else if (columns.amountIndex !== undefined) {
      const parsed = parseMoneyCell(get(columns.amountIndex));
      if (parsed) {
        recordCurrency(parsed.currency);
        valid = true;
        const val = parsed.value;
        if (rawType && OUTFLOW_TYPE_RE.test(rawType)) {
          outflow = Math.abs(val);
        } else if (rawType && INFLOW_TYPE_RE.test(rawType)) {
          inflow = Math.abs(val);
        } else if (val < 0) {
          outflow = Math.abs(val);
        } else if (defaultSingleDir === 'outflow') {
          outflow = val;
        } else {
          inflow = val;
        }
      }
    }

    if (!valid || (inflow === 0 && outflow === 0)) {
      if (!valid) missingAmountRows++;
      return;
    }

    entries.push({
      rowIndex: idx + 1,
      inflow,
      outflow,
      absAmount: inflow + outflow,
      label,
      category,
      ...(rawPayment ? { paymentMethod: rawPayment } : {}),
      ...(rawItem ? { itemLabel: rawItem } : {}),
      quantity: qtyVal ?? 1,
      ...(dateIso ? { dateIso } : {}),
    });
  });

  const currencySymbol = detectCurrencySymbol(table.headers, currencyCounts);

  const totalInflow = entries.reduce((sum, e) => sum + e.inflow, 0);
  const totalOutflow = entries.reduce((sum, e) => sum + e.outflow, 0);
  const netTotal = totalInflow - totalOutflow;
  const grossVolume = totalInflow + totalOutflow;
  const inflowCount = entries.filter((e) => e.inflow > 0).length;
  const outflowCount = entries.filter((e) => e.outflow > 0).length;

  let direction: MoneyDirection = 'mixed';
  if (totalInflow > 0 && totalOutflow === 0) {
    direction = 'inflow';
  } else if (totalOutflow > 0 && totalInflow === 0) {
    direction = 'outflow';
  }

  const absAmounts = entries.map((e) => e.absAmount);
  const averageTransaction =
    entries.length > 0 ? grossVolume / entries.length : 0;
  const medianTransaction = computeMedian(absAmounts);

  const topInEntry = [...entries]
    .filter((e) => e.inflow > 0)
    .sort((a, b) => b.inflow - a.inflow)[0];
  const topOutEntry = [...entries]
    .filter((e) => e.outflow > 0)
    .sort((a, b) => b.outflow - a.outflow)[0];

  const largestInflow: MoneyTransactionRef | undefined = topInEntry
    ? {
        rowIndex: topInEntry.rowIndex,
        label: topInEntry.label,
        amount: topInEntry.inflow,
        ...(topInEntry.dateIso ? { date: topInEntry.dateIso } : {}),
        ...(columns.categoryIndex !== undefined
          ? { category: topInEntry.category }
          : {}),
      }
    : undefined;

  const largestOutflow: MoneyTransactionRef | undefined = topOutEntry
    ? {
        rowIndex: topOutEntry.rowIndex,
        label: topOutEntry.label,
        amount: topOutEntry.outflow,
        ...(topOutEntry.dateIso ? { date: topOutEntry.dateIso } : {}),
        ...(columns.categoryIndex !== undefined
          ? { category: topOutEntry.category }
          : {}),
      }
    : undefined;

  const categoryMap = new Map<
    string,
    { label: string; inflow: number; outflow: number; count: number }
  >();
  for (const e of entries) {
    const key = e.category.toLowerCase();
    const bucket = categoryMap.get(key) ?? {
      label: e.category,
      inflow: 0,
      outflow: 0,
      count: 0,
    };
    bucket.inflow += e.inflow;
    bucket.outflow += e.outflow;
    bucket.count += 1;
    categoryMap.set(key, bucket);
  }
  const byCategory: MoneyCategoryBreakdown[] = Array.from(categoryMap.values())
    .map((b) => {
      const gross = b.inflow + b.outflow;
      return {
        label: b.label,
        inflow: b.inflow,
        outflow: b.outflow,
        net: b.inflow - b.outflow,
        gross,
        count: b.count,
        sharePercent: grossVolume > 0 ? (gross / grossVolume) * 100 : 0,
      };
    })
    .sort((a, b) => b.gross - a.gross);

  const paymentMap = new Map<
    string,
    { label: string; total: number; count: number }
  >();
  for (const e of entries) {
    if (!e.paymentMethod) continue;
    const key = e.paymentMethod.toLowerCase();
    const bucket = paymentMap.get(key) ?? {
      label: e.paymentMethod,
      total: 0,
      count: 0,
    };
    bucket.total += e.absAmount;
    bucket.count += 1;
    paymentMap.set(key, bucket);
  }
  const paymentTotal = Array.from(paymentMap.values()).reduce(
    (sum, p) => sum + p.total,
    0
  );
  const byPaymentMethod: MoneyPaymentBreakdown[] = Array.from(
    paymentMap.values()
  )
    .map((p) => ({
      label: p.label,
      total: p.total,
      count: p.count,
      sharePercent: paymentTotal > 0 ? (p.total / paymentTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const itemMap = new Map<
    string,
    { label: string; total: number; quantity: number; count: number }
  >();
  for (const e of entries) {
    if (!e.itemLabel) continue;
    const key = e.itemLabel.toLowerCase();
    const bucket = itemMap.get(key) ?? {
      label: e.itemLabel,
      total: 0,
      quantity: 0,
      count: 0,
    };
    bucket.total += e.absAmount;
    bucket.quantity += e.quantity;
    bucket.count += 1;
    itemMap.set(key, bucket);
  }
  const topItems: MoneyItemBreakdown[] = Array.from(itemMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const uniqueDays = new Set<string>();
  for (const e of entries) {
    if (e.dateIso) uniqueDays.add(e.dateIso);
  }
  const timelineGranularity: 'day' | 'month' =
    uniqueDays.size > 31 ? 'month' : 'day';
  const timelineMap = new Map<
    string,
    { inflow: number; outflow: number; count: number }
  >();
  for (const e of entries) {
    if (!e.dateIso) continue;
    const period =
      timelineGranularity === 'month' ? e.dateIso.slice(0, 7) : e.dateIso;
    const bucket = timelineMap.get(period) ?? {
      inflow: 0,
      outflow: 0,
      count: 0,
    };
    bucket.inflow += e.inflow;
    bucket.outflow += e.outflow;
    bucket.count += 1;
    timelineMap.set(period, bucket);
  }
  const timeline: MoneyTimelinePoint[] = Array.from(timelineMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, b]) => ({
      period,
      label: formatPeriodLabel(period, timelineGranularity),
      inflow: b.inflow,
      outflow: b.outflow,
      net: b.inflow - b.outflow,
      count: b.count,
    }));

  const summary: MoneySummary = {
    totalInflow,
    totalOutflow,
    netTotal,
    grossVolume,
    transactionCount: entries.length,
    inflowCount,
    outflowCount,
    averageTransaction,
    medianTransaction,
    ...(largestInflow ? { largestInflow } : {}),
    ...(largestOutflow ? { largestOutflow } : {}),
    missingAmountRows,
    skippedSummaryRows,
  };

  const insights: MoneyInsight[] = [];
  let headline = 'No valid financial amounts found';

  if (entries.length === 0) {
    insights.push({
      id: 'no-money-rows',
      tone: 'neutral',
      headline,
      detail:
        'Check that the sheet contains an Amount, Total, Income/Expense, or Qty × Unit Price column.',
      metric: '0 txns',
    });
  } else {
    if (direction === 'inflow') {
      headline = `${formatMoney(totalInflow, currencySymbol)} total recorded across ${plural(entries.length, 'entry', 'entries')}`;
      insights.push({
        id: 'money-headline',
        tone: 'positive',
        headline: `${formatMoney(totalInflow, currencySymbol)} total sales / inflow`,
        detail: `Average of ${formatMoney(averageTransaction, currencySymbol)} per entry (median ${formatMoney(medianTransaction, currencySymbol)}).`,
        metric: `${entries.length} entries`,
      });
    } else if (direction === 'outflow') {
      headline = `${formatMoney(totalOutflow, currencySymbol)} total spent across ${plural(entries.length, 'expense')}`;
      insights.push({
        id: 'money-headline',
        tone: 'warning',
        headline: `${formatMoney(totalOutflow, currencySymbol)} total expenses`,
        detail: `Average of ${formatMoney(averageTransaction, currencySymbol)} per entry (median ${formatMoney(medianTransaction, currencySymbol)}).`,
        metric: `${entries.length} entries`,
      });
    } else {
      const surplus = netTotal >= 0;
      headline = `${surplus ? 'Net surplus' : 'Net deficit'}: ${formatMoney(netTotal, currencySymbol)}`;
      insights.push({
        id: 'money-headline',
        tone: surplus ? 'positive' : 'warning',
        headline: `${surplus ? 'Surplus' : 'Deficit'} of ${formatMoney(Math.abs(netTotal), currencySymbol)}`,
        detail: `${formatMoney(totalInflow, currencySymbol)} in (${inflowCount}) vs. ${formatMoney(totalOutflow, currencySymbol)} out (${outflowCount}).`,
        metric: formatMoney(netTotal, currencySymbol),
      });
    }

    const topCategory = byCategory.find(
      (c) => c.label.toLowerCase() !== 'uncategorized'
    );
    if (topCategory && byCategory.length >= 2) {
      insights.push({
        id: 'top-category',
        tone: direction === 'outflow' ? 'warning' : 'neutral',
        headline: `${topCategory.label} drives ${Math.round(topCategory.sharePercent)}% of volume`,
        detail: `${formatMoney(topCategory.gross, currencySymbol)} across ${plural(topCategory.count, 'entry', 'entries')}.`,
        metric: `${Math.round(topCategory.sharePercent)}% share`,
      });
    }

    const topPayment = byPaymentMethod[0];
    if (topPayment) {
      insights.push({
        id: 'top-payment',
        tone: 'neutral',
        headline: `${topPayment.label} is the main payment method`,
        detail: `Used in ${plural(topPayment.count, 'transaction')} totaling ${formatMoney(topPayment.total, currencySymbol)} (${Math.round(topPayment.sharePercent)}%).`,
        metric: `${Math.round(topPayment.sharePercent)}%`,
      });
    }

    if (timeline.length >= 2) {
      const peak = [...timeline].sort(
        (a, b) => b.inflow + b.outflow - (a.inflow + a.outflow)
      )[0];
      if (peak) {
        insights.push({
          id: 'peak-period',
          tone: 'neutral',
          headline: `Peak ${timelineGranularity}: ${peak.label}`,
          detail: `${formatMoney(peak.inflow + peak.outflow, currencySymbol)} across ${plural(peak.count, 'entry', 'entries')}.`,
          metric: formatMoney(peak.inflow + peak.outflow, currencySymbol),
        });
      }
    }

    const biggest =
      largestOutflow &&
      (!largestInflow || largestOutflow.amount >= largestInflow.amount)
        ? { ref: largestOutflow, isOut: true }
        : largestInflow
          ? { ref: largestInflow, isOut: false }
          : undefined;
    if (
      biggest &&
      entries.length >= 5 &&
      medianTransaction > 0 &&
      biggest.ref.amount >= medianTransaction * 3
    ) {
      insights.push({
        id: 'outlier-entry',
        tone: biggest.isOut ? 'warning' : 'positive',
        headline: `Standout entry: ${biggest.ref.label}`,
        detail: `${formatMoney(biggest.ref.amount, currencySymbol)} is ${(biggest.ref.amount / medianTransaction).toFixed(1)}× the median transaction size.`,
        metric: formatMoney(biggest.ref.amount, currencySymbol),
      });
    }

    if (missingAmountRows > 0 || skippedSummaryRows > 0) {
      const notes: string[] = [];
      if (skippedSummaryRows > 0) {
        notes.push(
          `Skipped ${plural(skippedSummaryRows, 'Total/Summary row')} to avoid double-counting.`
        );
      }
      if (missingAmountRows > 0) {
        notes.push(
          `${plural(missingAmountRows, 'row')} had no readable amount.`
        );
      }
      insights.push({
        id: 'data-quality',
        tone: 'neutral',
        headline: 'Sheet cleanup applied',
        detail: notes.join(' '),
        metric:
          missingAmountRows > 0
            ? `${missingAmountRows} skipped`
            : `${skippedSummaryRows} total row${skippedSummaryRows === 1 ? '' : 's'}`,
      });
    }
  }

  return {
    fileName: table.fileName,
    direction,
    currencySymbol,
    columns,
    summary,
    byCategory,
    byPaymentMethod,
    topItems,
    timeline,
    timelineGranularity,
    headline,
    insights,
  };
}