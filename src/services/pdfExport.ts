import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  DEFAULT_ACCENT_COLOR,
  PAPER_SIZES,
  RATING_COLORS,
  type PaperSizeOption,
} from '../constants/defaults';
import type { UnifiedAnalysisResult } from '../core/analysisRunner';
import { formatDurationMinutes } from '../core/attendanceAnalyzer';
import { formatCompactNumber } from '../core/exploreAnalyzer';
import { formatMoney } from '../core/moneyAnalyzer';
import type { QuestionStats } from '../core/types';
import type { PresetRecord, ReportRecord } from '../db/repository';

const DEFAULT_PAPER: PaperSizeOption = {
  key: 'letter',
  label: 'Letter (8.5 × 11 in)',
  widthIn: 8.5,
  heightIn: 11,
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

type InsightTone = 'positive' | 'warning' | 'neutral';

interface GenericInsight {
  id: string;
  tone: InsightTone;
  headline: string;
  detail: string;
  metric?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&' + 'amp;')
    .replace(/</g, '&' + 'lt;')
    .replace(/>/g, '&' + 'gt;')
    .replace(/"/g, '&' + 'quot;')
    .replace(/'/g, '&#' + '39;');
}

function getPaperOption(preset: PresetRecord | null): PaperSizeOption {
  return (
    PAPER_SIZES.find((p) => p.key === preset?.paperSize) ?? DEFAULT_PAPER
  );
}

function getSafeAccent(preset: PresetRecord | null): string {
  const raw = (preset?.accentColor ?? '').trim();
  return HEX_COLOR_RE.test(raw) ? raw : DEFAULT_ACCENT_COLOR;
}

function getSafeLogoSrc(logoUri: string | null | undefined): string | null {
  if (!logoUri) return null;
  const trimmed = logoUri.trim();
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function toSafePdfFileName(title: string): string {
  const base = title
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `${base || 'formbrief_report'}.pdf`;
}

function base64ToBytes(rawBase64: string): Uint8Array {
  const clean = rawBase64.replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  if (len === 0) return new Uint8Array(0);

  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLen = Math.floor((len * 3) / 4) - padding;
  const out = new Uint8Array(byteLen);

  let outIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = B64_CHARS.indexOf(clean.charAt(i));
    const c2 = B64_CHARS.indexOf(clean.charAt(i + 1));
    const ch3 = clean.charAt(i + 2);
    const ch4 = clean.charAt(i + 3);
    const c3 = ch3 === '=' || ch3 === '' ? 0 : B64_CHARS.indexOf(ch3);
    const c4 = ch4 === '=' || ch4 === '' ? 0 : B64_CHARS.indexOf(ch4);

    if (outIdx < byteLen) out[outIdx++] = ((c1 << 2) | (c2 >> 4)) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = ((c2 << 4) | (c3 >> 2)) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = ((c3 << 6) | c4) & 0xff;
  }

  return out;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function buildPieSvg(question: QuestionStats): string {
  const size = 104;
  const center = size / 2;
  const radius = 46;
  const ordered = [...question.buckets].sort((a, b) => b.score - a.score);

  let currentAngle = 0;
  const slices = ordered
    .filter((b) => b.count > 0 && question.totalResponses > 0)
    .map((bucket) => {
      const sweep = (bucket.count / question.totalResponses) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      return {
        bucket,
        startAngle,
        endAngle,
        color: RATING_COLORS[bucket.score] ?? '#9CA3AF',
      };
    });

  let inner = '';
  const singleSlice = slices.length === 1 ? slices[0] : undefined;

  if (question.totalResponses === 0 || slices.length === 0) {
    inner = `<circle cx="${center}" cy="${center}" r="${radius}" fill="#E5E7EB" />`;
  } else if (singleSlice) {
    inner = `<circle cx="${center}" cy="${center}" r="${radius}" fill="${singleSlice.color}" />`;
  } else {
    inner = slices
      .map(
        (s) =>
          `<path d="${buildSlicePath(
            center,
            center,
            radius,
            s.startAngle,
            s.endAngle
          )}" fill="${s.color}" stroke="#FFFFFF" stroke-width="1.5" />`
      )
      .join('');
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${inner}</svg>`;
}

function toneStyles(tone: InsightTone) {
  if (tone === 'positive') {
    return { bg: '#ECFDF3', border: '#ABEFC6', text: '#067647' };
  }
  if (tone === 'warning') {
    return { bg: '#FFFAEB', border: '#FEDF89', text: '#B54708' };
  }
  return { bg: '#F4F6FA', border: '#E4E7EC', text: '#344054' };
}

function buildKpiGridHtml(
  items: { label: string; value: string; sub?: string; tone?: InsightTone }[]
): string {
  const cells = items
    .map((item) => {
      const colors = toneStyles(item.tone ?? 'neutral');
      return `
        <td class="kpi-cell">
          <div class="kpi-box" style="border-color: ${colors.border};">
            <div class="kpi-label">${escapeHtml(item.label)}</div>
            <div class="kpi-value" style="color: ${
              item.tone && item.tone !== 'neutral' ? colors.text : '#111827'
            };">${escapeHtml(item.value)}</div>
            ${
              item.sub
                ? `<div class="kpi-sub">${escapeHtml(item.sub)}</div>`
                : ''
            }
          </div>
        </td>`;
    })
    .join('');

  return `<table class="kpi-table"><tr>${cells}</tr></table>`;
}

function buildInsightsHtml(
  items: GenericInsight[],
  accentColor: string
): string {
  if (items.length === 0) return '';
  const rows = items
    .map((item) => {
      const colors = toneStyles(item.tone);
      return `
        <div class="insight-box" style="background: ${colors.bg}; border-color: ${colors.border};">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="font-size: 11px; font-weight: 700; color: ${colors.text};">${escapeHtml(
                item.headline
              )}</td>
              ${
                item.metric
                  ? `<td style="font-size: 10px; font-weight: 700; color: ${colors.text}; text-align: right; white-space: nowrap;">${escapeHtml(
                      item.metric
                    )}</td>`
                  : ''
              }
            </tr>
          </table>
          <div class="insight-detail">${escapeHtml(item.detail)}</div>
        </div>`;
    })
    .join('');

  return `
    <div class="section-block">
      <h2 class="section-title" style="border-left-color: ${accentColor};">Key Insights</h2>
      ${rows}
    </div>`;
}

function buildQuestionCardHtml(question: QuestionStats): string {
  const ordered = [...question.buckets].sort((a, b) => b.score - a.score);
  const legendRows = ordered
    .map((bucket) => {
      const color = RATING_COLORS[bucket.score] ?? '#9CA3AF';
      return `
        <tr>
          <td style="width: 14px; padding: 2px 6px 2px 0; vertical-align: middle;">
            <span style="display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: ${color};"></span>
          </td>
          <td style="padding: 2px 8px 2px 0; font-size: 10.5px; color: #374151;">${escapeHtml(
            bucket.label
          )}</td>
          <td style="padding: 2px 0; font-size: 10.5px; font-weight: 700; color: #111827; text-align: right; white-space: nowrap;">
            ${bucket.count} (${bucket.percent.toFixed(0)}%)
          </td>
        </tr>`;
    })
    .join('');

  return `
    <div class="q-card">
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 6px;">
        <tr>
          <td style="font-size: 12px; font-weight: 700; color: #111827;">${escapeHtml(
            question.questionLabel
          )}</td>
          <td style="text-align: right;">
            <span class="avg-pill">Avg ${question.average.toFixed(2)} / 5 · n=${
              question.totalResponses
            }</span>
          </td>
        </tr>
      </table>
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="width: 118px; vertical-align: middle;">${buildPieSvg(
            question
          )}</td>
          <td style="vertical-align: middle;">
            <table style="width: 100%; border-collapse: collapse;">${legendRows}</table>
          </td>
        </tr>
      </table>
    </div>`;
}

function buildRespondentsHtml(report: ReportRecord, accentColor: string): string {
  const { snapshot } = report;
  if (!report.includeRespondents || !snapshot.hasMetadataColumns) {
    return '';
  }

  const totalCount = snapshot.respondentGroups.reduce(
    (sum, g) => sum + g.members.length,
    0
  );

  const sections = snapshot.respondentGroups
    .map((group) => {
      const heading = `
        <div class="role-heading" style="color: ${accentColor}; border-bottom-color: ${accentColor};">
          ${escapeHtml(group.role)} (${group.members.length})
        </div>`;

      if (report.respondentFormat === 'list') {
        const items = group.members
          .map(
            (m, i) =>
              `<div class="resp-list-item">${i + 1}. ${escapeHtml(m.name)}${
                m.section ? ` — ${escapeHtml(m.section)}` : ''
              }</div>`
          )
          .join('');
        return `<div class="role-block">${heading}${items}</div>`;
      }

      const bodyRows = group.members
        .map(
          (m, i) => `
          <tr style="${i % 2 === 1 ? 'background: #F9FAFB;' : ''}">
            <td class="cell" style="width: 28px;">${i + 1}</td>
            <td class="cell">${escapeHtml(m.name)}</td>
            <td class="cell" style="width: 130px;">${escapeHtml(
              m.section ?? '—'
            )}</td>
          </tr>`
        )
        .join('');

      return `
        <div class="role-block">
          ${heading}
          <table class="resp-table">
            <thead>
              <tr>
                <th class="th-light" style="width: 28px;">#</th>
                <th class="th-light">Name</th>
                <th class="th-light" style="width: 130px;">Section</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  return `
    <div class="section-block">
      <h2 class="section-title" style="border-left-color: ${accentColor};">
        Respondents (${totalCount})
      </h2>
      ${sections}
    </div>`;
}

function buildMoneyBodyHtml(
  money: NonNullable<UnifiedAnalysisResult['money']>,
  accentColor: string
): string {
  const { summary, currencySymbol, byCategory, byPaymentMethod } = money;

  const kpis = buildKpiGridHtml([
    {
      label: 'Net Cash Flow',
      value: formatMoney(summary.netTotal, currencySymbol),
      tone: summary.netTotal >= 0 ? 'positive' : 'warning',
    },
    {
      label: 'Total Inflow',
      value: formatMoney(summary.totalInflow, currencySymbol),
      tone: 'positive',
    },
    {
      label: 'Total Outflow',
      value: formatMoney(summary.totalOutflow, currencySymbol),
      tone: 'warning',
    },
    {
      label: 'Transactions',
      value: String(summary.transactionCount),
      sub:
        summary.skippedSummaryRows > 0
          ? `${summary.skippedSummaryRows} totals skipped`
          : undefined,
    },
  ]);

  const catRows = byCategory
    .map(
      (cat, idx) => `
      <tr style="${idx % 2 === 1 ? 'background: #F9FAFB;' : ''}">
        <td class="cell" style="font-weight: 700;">${escapeHtml(cat.label)}</td>
        <td class="cell" style="text-align: right; width: 48px;">${cat.count}</td>
        <td class="cell" style="text-align: right; width: 96px; font-weight: 700;">${escapeHtml(
          formatMoney(cat.gross, currencySymbol)
        )}</td>
        <td class="cell" style="text-align: right; width: 58px;">${Math.round(
          cat.sharePercent
        )}%</td>
      </tr>`
    )
    .join('');

  const catTable =
    byCategory.length > 0
      ? `
      <div class="section-block">
        <h2 class="section-title" style="border-left-color: ${accentColor};">Breakdown by Category</h2>
        <table class="data-table">
          <thead>
            <tr style="background: ${accentColor};">
              <th class="th-accent">Category</th>
              <th class="th-accent" style="text-align: right; width: 48px;">Txns</th>
              <th class="th-accent" style="text-align: right; width: 96px;">Total</th>
              <th class="th-accent" style="text-align: right; width: 58px;">Share</th>
            </tr>
          </thead>
          <tbody>${catRows}</tbody>
        </table>
      </div>`
      : '';

  const pmRows = byPaymentMethod
    .map(
      (pm, idx) => `
      <tr style="${idx % 2 === 1 ? 'background: #F9FAFB;' : ''}">
        <td class="cell" style="font-weight: 700;">${escapeHtml(pm.label)}</td>
        <td class="cell" style="text-align: right; width: 48px;">${pm.count}</td>
        <td class="cell" style="text-align: right; width: 96px; font-weight: 700;">${escapeHtml(
          formatMoney(pm.total, currencySymbol)
        )}</td>
        <td class="cell" style="text-align: right; width: 58px;">${Math.round(
          pm.sharePercent
        )}%</td>
      </tr>`
    )
    .join('');

  const pmTable =
    byPaymentMethod.length > 0
      ? `
      <div class="section-block">
        <h2 class="section-title" style="border-left-color: ${accentColor};">Payment Methods</h2>
        <table class="data-table">
          <thead>
            <tr style="background: ${accentColor};">
              <th class="th-accent">Method</th>
              <th class="th-accent" style="text-align: right; width: 48px;">Txns</th>
              <th class="th-accent" style="text-align: right; width: 96px;">Total</th>
              <th class="th-accent" style="text-align: right; width: 58px;">Share</th>
            </tr>
          </thead>
          <tbody>${pmRows}</tbody>
        </table>
      </div>`
      : '';

  return `${kpis}${buildInsightsHtml(money.insights, accentColor)}${catTable}${pmTable}`;
}

function buildAttendanceBodyHtml(
  attendance: NonNullable<UnifiedAnalysisResult['attendance']>,
  accentColor: string
): string {
  const { summary, sessions, arrivalStats } = attendance;

  const kpis = buildKpiGridHtml([
    {
      label: 'Attendance Rate',
      value: `${Math.round(summary.attendanceRate)}%`,
      tone: summary.attendanceRate >= 85 ? 'positive' : 'warning',
    },
    {
      label: 'People',
      value: String(summary.uniquePeople),
      sub: `${summary.totalSessions} sessions`,
    },
    {
      label: 'Present / Late',
      value: `${summary.presentCount} / ${summary.lateCount}`,
      tone: 'positive',
    },
    {
      label: 'Absent',
      value: String(summary.absentCount),
      tone: summary.absentCount > 0 ? 'warning' : 'neutral',
    },
  ]);

  const arrivalHtml = arrivalStats
    ? `
      <div class="section-block">
        <h2 class="section-title" style="border-left-color: ${accentColor};">Arrival Window</h2>
        <div class="note-box">
          <div class="note-item">
            <strong>Average check-in:</strong> ${escapeHtml(arrivalStats.averageTimeIn)} ·
            <strong>Range:</strong> ${escapeHtml(arrivalStats.earliestTimeIn)} – ${escapeHtml(arrivalStats.latestTimeIn)}
            ${
              arrivalStats.averageDurationMinutes !== undefined
                ? ` · <strong>Avg stay:</strong> ${escapeHtml(
                    formatDurationMinutes(arrivalStats.averageDurationMinutes)
                  )}`
                : ''
            }
          </div>
        </div>
      </div>`
    : '';

  const sessionRows = sessions
    .map(
      (s, idx) => `
      <tr style="${idx % 2 === 1 ? 'background: #F9FAFB;' : ''}">
        <td class="cell" style="font-weight: 700;">${escapeHtml(s.label)}</td>
        <td class="cell" style="text-align: right; width: 54px;">${s.present}</td>
        <td class="cell" style="text-align: right; width: 48px;">${s.late}</td>
        <td class="cell" style="text-align: right; width: 54px;">${s.absent}</td>
        <td class="cell" style="text-align: right; width: 64px; font-weight: 700;">${Math.round(
          s.attendanceRate
        )}%</td>
      </tr>`
    )
    .join('');

  const sessionTable =
    sessions.length > 0
      ? `
      <div class="section-block">
        <h2 class="section-title" style="border-left-color: ${accentColor};">Turnout by Session</h2>
        <table class="data-table">
          <thead>
            <tr style="background: ${accentColor};">
              <th class="th-accent">Session</th>
              <th class="th-accent" style="text-align: right; width: 54px;">Present</th>
              <th class="th-accent" style="text-align: right; width: 48px;">Late</th>
              <th class="th-accent" style="text-align: right; width: 54px;">Absent</th>
              <th class="th-accent" style="text-align: right; width: 64px;">Rate</th>
            </tr>
          </thead>
          <tbody>${sessionRows}</tbody>
        </table>
      </div>`
      : '';

  return `${kpis}${buildInsightsHtml(attendance.insights, accentColor)}${arrivalHtml}${sessionTable}`;
}

function buildExploreBodyHtml(
  explore: NonNullable<UnifiedAnalysisResult['explore']>,
  accentColor: string
): string {
  const { summary, columns } = explore;

  const kpis = buildKpiGridHtml([
    {
      label: 'Rows',
      value: formatCompactNumber(summary.rowCount),
      sub: `${summary.duplicateRowCount} dupes`,
    },
    {
      label: 'Columns',
      value: String(summary.columnCount),
    },
    {
      label: 'Completeness',
      value: `${Math.round(summary.completenessPercent)}%`,
      tone: summary.completenessPercent >= 85 ? 'positive' : 'warning',
    },
    {
      label: 'Numeric / Cat',
      value: `${summary.typeBreakdown.numeric} / ${summary.typeBreakdown.category}`,
    },
  ]);

  const colRows = columns
    .map(
      (col, idx) => `
      <tr style="${idx % 2 === 1 ? 'background: #F9FAFB;' : ''}">
        <td class="cell" style="font-weight: 700;">${escapeHtml(col.header)}</td>
        <td class="cell" style="width: 72px; text-transform: uppercase; font-size: 9.5px; font-weight: 700;">${escapeHtml(
          col.inferredType
        )}</td>
        <td class="cell" style="text-align: right; width: 54px;">${col.filledCount}</td>
        <td class="cell" style="text-align: right; width: 54px;">${col.uniqueCount}</td>
        <td class="cell" style="text-align: right; width: 64px;">${
          col.missingCount > 0 ? `${Math.round(col.missingPercent)}%` : '0%'
        }</td>
        <td class="cell" style="text-align: right; width: 78px;">${
          col.numericStats
            ? formatCompactNumber(col.numericStats.mean)
            : '—'
        }</td>
      </tr>`
    )
    .join('');

  const colTable = `
    <div class="section-block">
      <h2 class="section-title" style="border-left-color: ${accentColor};">Column Profiles</h2>
      <table class="data-table">
        <thead>
          <tr style="background: ${accentColor};">
            <th class="th-accent">Column</th>
            <th class="th-accent" style="width: 72px;">Type</th>
            <th class="th-accent" style="text-align: right; width: 54px;">Filled</th>
            <th class="th-accent" style="text-align: right; width: 54px;">Unique</th>
            <th class="th-accent" style="text-align: right; width: 64px;">Blank</th>
            <th class="th-accent" style="text-align: right; width: 78px;">Avg</th>
          </tr>
        </thead>
        <tbody>${colRows}</tbody>
      </table>
    </div>`;

  return `${kpis}${buildInsightsHtml(explore.insights, accentColor)}${colTable}`;
}

export function buildReportHtml(
  report: ReportRecord,
  preset: PresetRecord | null,
  analysis?: UnifiedAnalysisResult | null
): string {
  const { snapshot } = report;
  const accentColor = getSafeAccent(preset);
  const paper = getPaperOption(preset);
  const logoSrc = getSafeLogoSrc(preset?.logoUri);
  const activeMode = analysis?.activeMode ?? 'survey';
  const orgTitle =
    preset?.orgTitle ||
    (analysis ? `${analysis.modeLabel} Report` : 'Survey Summary Report');
  const footerText = preset?.footerText || 'Generated offline with FormBrief';
  const generatedDate = new Date().toLocaleDateString();

  let bodyHtml = '';
  let metaLine = '';

  if (activeMode === 'money' && analysis?.money) {
    metaLine = `${analysis.modeLabel} · ${analysis.money.summary.transactionCount} transactions · ${escapeHtml(
      analysis.fileName
    )} · ${escapeHtml(generatedDate)}`;
    bodyHtml = buildMoneyBodyHtml(analysis.money, accentColor);
  } else if (activeMode === 'attendance' && analysis?.attendance) {
    metaLine = `${analysis.modeLabel} · ${analysis.attendance.summary.uniquePeople} people · ${analysis.attendance.summary.totalSessions} sessions · ${escapeHtml(
      analysis.fileName
    )} · ${escapeHtml(generatedDate)}`;
    bodyHtml = buildAttendanceBodyHtml(analysis.attendance, accentColor);
  } else if (activeMode === 'explore' && analysis?.explore) {
    metaLine = `${analysis.modeLabel} · ${analysis.explore.summary.rowCount} rows × ${analysis.explore.summary.columnCount} columns · ${escapeHtml(
      analysis.fileName
    )} · ${escapeHtml(generatedDate)}`;
    bodyHtml = buildExploreBodyHtml(analysis.explore, accentColor);
  } else {
    metaLine = `${snapshot.totalRespondents} respondents · ${
      snapshot.rankings.length
    } rated groups · ${escapeHtml(snapshot.fileName)} · ${escapeHtml(
      generatedDate
    )}`;

    const rankingRows = snapshot.rankings
      .map((item, idx) => {
        const barWidth = Math.max(
          0,
          Math.min(100, (item.overallAverage / 5) * 100)
        );
        return `
          <tr style="${idx % 2 === 1 ? 'background: #F9FAFB;' : ''}">
            <td class="cell" style="width: 30px; font-weight: 700;">${idx + 1}</td>
            <td class="cell">
              <div style="font-weight: 700; color: #111827;">${escapeHtml(
                item.groupLabel
              )}</div>
              <div style="font-size: 9.5px; color: #6B7280; margin-top: 1px;">
                ${item.questionCount} ${
                  item.questionCount === 1 ? 'question' : 'questions'
                }
              </div>
              <div style="height: 4px; background: #E5E7EB; border-radius: 2px; margin-top: 4px; overflow: hidden;">
                <div style="height: 4px; width: ${barWidth.toFixed(
                  1
                )}%; background: ${accentColor}; border-radius: 2px;"></div>
              </div>
            </td>
            <td class="cell" style="width: 52px; text-align: right;">${
              item.totalResponses
            }</td>
            <td class="cell" style="width: 64px; text-align: right; font-weight: 700; font-size: 12px;">
              ${item.overallAverage.toFixed(2)}
            </td>
          </tr>`;
      })
      .join('');

    const rankingHtml =
      snapshot.rankings.length > 0
        ? `
          <table class="data-table">
            <thead>
              <tr style="background: ${accentColor};">
                <th class="th-accent" style="width: 30px;">#</th>
                <th class="th-accent">Group / Item</th>
                <th class="th-accent" style="width: 52px; text-align: right;">n</th>
                <th class="th-accent" style="width: 64px; text-align: right;">Avg</th>
              </tr>
            </thead>
            <tbody>${rankingRows}</tbody>
          </table>`
        : `<div class="note-box">No rating groups detected in this report.</div>`;

    const groupsHtml = snapshot.rankings
      .map((group) => {
        const cards = group.questions.map(buildQuestionCardHtml).join('');
        const suggHtml =
          group.suggestions.length > 0
            ? `
              <div class="note-box">
                <div class="note-title">Suggestions (${group.suggestions.length})</div>
                ${group.suggestions
                  .map(
                    (text, i) =>
                      `<div class="note-item">${i + 1}. ${escapeHtml(text)}</div>`
                  )
                  .join('')}
              </div>`
            : '';

        return `
          <div class="group-section">
            <table class="group-header" style="border-bottom-color: ${accentColor};">
              <tr>
                <td style="font-size: 14px; font-weight: 700; color: #111827;">${escapeHtml(
                  group.groupLabel
                )}</td>
                <td style="font-size: 12px; font-weight: 700; color: ${accentColor}; text-align: right; white-space: nowrap;">
                  ${group.overallAverage.toFixed(2)} / 5
                </td>
              </tr>
            </table>
            ${cards}
            ${suggHtml}
          </div>`;
      })
      .join('');

    const generalSuggestionsHtml =
      snapshot.generalSuggestions.length > 0
        ? `
          <div class="section-block">
            <h2 class="section-title" style="border-left-color: ${accentColor};">
              General Suggestions (${snapshot.generalSuggestions.length})
            </h2>
            <div class="note-box">
              ${snapshot.generalSuggestions
                .map(
                  (text, i) =>
                    `<div class="note-item">${i + 1}. ${escapeHtml(text)}</div>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    const insightsHtml = analysis?.surveyInsights
      ? buildInsightsHtml(analysis.surveyInsights.insights, accentColor)
      : '';

    bodyHtml = `
      ${insightsHtml}
      <div class="section-block" style="margin-top: 8px;">
        <h2 class="section-title" style="border-left-color: ${accentColor};">
          Overall Ranking
        </h2>
        ${rankingHtml}
      </div>
      ${groupsHtml}
      ${generalSuggestionsHtml}
      ${buildRespondentsHtml(report, accentColor)}`;
  }

  const logoCell = logoSrc
    ? `<td style="width: 62px; padding-right: 12px; vertical-align: middle;">
         <img src="${logoSrc}" alt="Logo" style="width: 52px; height: 52px; object-fit: contain; border-radius: 6px; background: #FFFFFF; padding: 3px;" />
       </td>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>
    @page {
      size: ${paper.widthIn}in ${paper.heightIn}in;
      margin: 0.45in;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #111827;
      background: #FFFFFF;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .banner {
      background: ${accentColor};
      color: #FFFFFF;
      border-radius: 10px;
      padding: 16px 18px;
      margin-bottom: 14px;
    }
    .org-title {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.7px;
      text-transform: uppercase;
      color: #E5E7EB;
      margin-bottom: 3px;
    }
    .report-title {
      font-size: 19px;
      font-weight: 700;
      line-height: 1.2;
      margin: 0;
    }
    .report-meta {
      font-size: 10px;
      color: #F3F4F6;
      margin-top: 5px;
    }
    .kpi-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 6px 0;
      margin: 0 -6px 12px -6px;
    }
    .kpi-cell {
      width: 25%;
      vertical-align: top;
    }
    .kpi-box {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 9px 10px;
      background: #FFFFFF;
    }
    .kpi-label {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      color: #6B7280;
    }
    .kpi-value {
      font-size: 15px;
      font-weight: 700;
      color: #111827;
      margin-top: 2px;
    }
    .kpi-sub {
      font-size: 8.5px;
      color: #6B7280;
      margin-top: 2px;
    }
    .insight-box {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 6px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .insight-detail {
      font-size: 9.5px;
      color: #475467;
      line-height: 1.4;
      margin-top: 2px;
    }
    .section-block {
      margin-top: 16px;
    }
    .section-title {
      font-size: 13px;
      font-weight: 700;
      color: #111827;
      border-left: 4px solid ${accentColor};
      padding-left: 8px;
      margin: 0 0 8px 0;
      page-break-after: avoid;
      break-after: avoid;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .th-accent {
      color: #FFFFFF;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      text-align: left;
      padding: 8px 10px;
    }
    .cell {
      font-size: 10.5px;
      color: #1F2937;
      padding: 7px 10px;
      border-top: 1px solid #E5E7EB;
      vertical-align: middle;
    }
    .group-section {
      margin-top: 18px;
    }
    .group-header {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 2px solid ${accentColor};
      padding-bottom: 4px;
      margin-bottom: 8px;
      page-break-after: avoid;
      break-after: avoid;
    }
    .group-header td {
      padding-bottom: 4px;
    }
    .q-card {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 8px;
      background: #FFFFFF;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .avg-pill {
      display: inline-block;
      font-size: 9.5px;
      font-weight: 700;
      color: #374151;
      background: #F3F4F6;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .note-box {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 9px 12px;
      background: #F9FAFB;
      margin-top: 6px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .note-title {
      font-size: 10.5px;
      font-weight: 700;
      color: #111827;
      margin-bottom: 4px;
    }
    .note-item {
      font-size: 10px;
      color: #374151;
      line-height: 1.45;
      margin-bottom: 2px;
    }
    .role-block {
      margin-bottom: 12px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .role-heading {
      font-size: 11px;
      font-weight: 700;
      text-align: center;
      border-bottom: 1.5px solid #D1D5DB;
      padding-bottom: 3px;
      margin-bottom: 6px;
    }
    .resp-list-item {
      font-size: 10px;
      color: #1F2937;
      line-height: 1.5;
    }
    .resp-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #E5E7EB;
    }
    .th-light {
      background: #F3F4F6;
      font-size: 9.5px;
      font-weight: 700;
      color: #374151;
      text-align: left;
      padding: 5px 10px;
    }
    .footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #D1D5DB;
      font-size: 9px;
      color: #6B7280;
    }
  </style>
</head>
<body>
  <div class="banner">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        ${logoCell}
        <td style="vertical-align: middle;">
          <div class="org-title">${escapeHtml(orgTitle)}</div>
          <h1 class="report-title">${escapeHtml(report.title)}</h1>
          <div class="report-meta">${metaLine}</div>
        </td>
      </tr>
    </table>
  </div>

  ${bodyHtml}

  <table class="footer" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td>${escapeHtml(footerText)}</td>
      <td style="text-align: right;">${escapeHtml(paper.label)} · ${escapeHtml(
        generatedDate
      )}</td>
    </tr>
  </table>
</body>
</html>`;
}

export async function exportReportPdf(
  report: ReportRecord,
  preset: PresetRecord | null,
  analysis?: UnifiedAnalysisResult | null
): Promise<string> {
  const html = buildReportHtml(report, preset, analysis);
  const paper = getPaperOption(preset);

  const { base64 } = await Print.printToFileAsync({
    html,
    width: Math.round(paper.widthIn * 72),
    height: Math.round(paper.heightIn * 72),
    base64: true,
  });

  if (!base64) {
    throw new Error(
      'Could not generate PDF data. Try "Print / Save" instead.'
    );
  }

  const destFile = new File(Paths.cache, toSafePdfFileName(report.title));
  if (destFile.exists) {
    destFile.delete();
  }
  destFile.create({ intermediates: true, overwrite: true });
  destFile.write(base64ToBytes(base64));

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(
      'Sharing is not available on this device. Use "Print / Save" instead.'
    );
  }

  await Sharing.shareAsync(destFile.uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Share ${report.title}`,
    UTI: 'com.adobe.pdf',
  });

  return destFile.uri;
}

export async function printReportPdf(
  report: ReportRecord,
  preset: PresetRecord | null,
  analysis?: UnifiedAnalysisResult | null
): Promise<void> {
  const html = buildReportHtml(report, preset, analysis);
  await Print.printAsync({ html });
}