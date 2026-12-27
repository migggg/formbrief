import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import {
    MODE_OPTIONS,
    type DatasetMode,
    type UnifiedAnalysisResult,
} from '../core/analysisRunner';
import { formatDurationMinutes } from '../core/attendanceAnalyzer';
import { formatCompactNumber } from '../core/exploreAnalyzer';
import { formatMoney } from '../core/moneyAnalyzer';

interface BentoReportViewProps {
  result: UnifiedAnalysisResult;
  onSelectMode: (mode: DatasetMode) => void;
}

type Tone = 'positive' | 'warning' | 'neutral';

function toneColors(tone: Tone) {
  if (tone === 'positive') {
    return { bg: '#ECFDF3', border: '#ABEFC6', text: '#067647', dot: '#12B76A' };
  }
  if (tone === 'warning') {
    return { bg: '#FFFAEB', border: '#FEDF89', text: '#B54708', dot: '#F79009' };
  }
  return { bg: '#F4F6FA', border: '#E4E7EC', text: '#344054', dot: '#667085' };
}

function BarRow({
  label,
  valueText,
  percent,
  color = '#2563EB',
  sublabel,
}: {
  label: string;
  valueText: string;
  percent: number;
  color?: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View style={styles.barRow}>
      <View style={styles.barHeader}>
        <Text style={styles.barLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.barValue}>{valueText}</Text>
      </View>
      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            { width: `${clamped}%`, backgroundColor: color },
          ]}
        />
      </View>
      {sublabel ? <Text style={styles.barSublabel}>{sublabel}</Text> : null}
    </View>
  );
}

function KpiCard({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
}) {
  const colors = toneColors(tone);
  return (
    <View style={[styles.kpiCard, { borderColor: colors.border }]}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, tone !== 'neutral' && { color: colors.text }]}>
        {value}
      </Text>
      {sub ? <Text style={styles.kpiSub}>{sub}</Text> : null}
    </View>
  );
}

function InsightList({
  items,
}: {
  items: {
    id: string;
    tone: Tone;
    headline: string;
    detail: string;
    metric?: string;
  }[];
}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Key Insights</Text>
      {items.map((item) => {
        const colors = toneColors(item.tone);
        return (
          <View
            key={item.id}
            style={[
              styles.insightItem,
              { backgroundColor: colors.bg, borderColor: colors.border },
            ]}
          >
            <View style={styles.insightTopRow}>
              <View style={[styles.toneDot, { backgroundColor: colors.dot }]} />
              <Text style={[styles.insightHeadline, { color: colors.text }]}>
                {item.headline}
              </Text>
              {item.metric ? (
                <Text style={[styles.insightMetric, { color: colors.text }]}>
                  {item.metric}
                </Text>
              ) : null}
            </View>
            <Text style={styles.insightDetail}>{item.detail}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function BentoReportView({ result, onSelectMode }: BentoReportViewProps) {
  const { activeMode, detection, wasOverridden, headline } = result;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header + Mode badge */}
      <View style={styles.heroCard}>
        <View style={styles.heroMetaRow}>
          <Text style={styles.fileName} numberOfLines={1}>
            {result.fileName}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {wasOverridden
                ? `Manual • ${result.modeLabel}`
                : `Auto • ${detection.confidence}`}
            </Text>
          </View>
        </View>
        <Text style={styles.heroHeadline}>{headline}</Text>

        {/* Mode switcher pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modeRow}
        >
          {MODE_OPTIONS.map((opt) => {
            const active = opt.mode === activeMode;
            return (
              <TouchableOpacity
                key={opt.mode}
                style={[styles.modePill, active && styles.modePillActive]}
                onPress={() => onSelectMode(opt.mode)}
              >
                <Text
                  style={[
                    styles.modePillText,
                    active && styles.modePillTextActive,
                  ]}
                >
                  {opt.shortLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* SURVEY MODE */}
      {activeMode === 'survey' && result.survey && result.surveyInsights && (
        <>
          <View style={styles.kpiGrid}>
            <KpiCard
              label="Overall Mean"
              value={`${result.surveyInsights.summaryStats.overallMean.toFixed(2)}/5`}
              tone={
                result.surveyInsights.summaryStats.overallMean >= 3.5
                  ? 'positive'
                  : 'warning'
              }
            />
            <KpiCard
              label="Respondents"
              value={String(result.survey.totalRespondents)}
              sub={`${result.surveyInsights.summaryStats.totalRatingsCount} ratings`}
            />
            <KpiCard
              label="Positive (4–5)"
              value={`${Math.round(result.surveyInsights.summaryStats.positiveShare)}%`}
              tone="positive"
            />
            <KpiCard
              label="Comments"
              value={String(result.surveyInsights.summaryStats.totalFeedbackCount)}
            />
          </View>

          <InsightList items={result.surveyInsights.insights} />

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Group Rankings</Text>
            {result.survey.rankings.map((g, idx) => (
              <BarRow
                key={g.groupKey}
                label={`${idx + 1}. ${g.groupLabel}`}
                valueText={`${g.overallAverage.toFixed(2)}/5`}
                percent={(g.overallAverage / 5) * 100}
                color={g.overallAverage >= 3.5 ? '#16A34A' : '#D97706'}
                sublabel={`${g.questionCount} questions • ${g.totalResponses} ratings • ${g.suggestions.length} comments`}
              />
            ))}
          </View>
        </>
      )}

      {/* MONEY MODE */}
      {activeMode === 'money' && result.money && (
        <>
          <View style={styles.kpiGrid}>
            <KpiCard
              label="Net Cash Flow"
              value={formatMoney(
                result.money.summary.netTotal,
                result.money.currencySymbol
              )}
              tone={
                result.money.summary.netTotal >= 0 ? 'positive' : 'warning'
              }
            />
            <KpiCard
              label="Total Inflow"
              value={formatMoney(
                result.money.summary.totalInflow,
                result.money.currencySymbol
              )}
              tone="positive"
            />
            <KpiCard
              label="Total Outflow"
              value={formatMoney(
                result.money.summary.totalOutflow,
                result.money.currencySymbol
              )}
              tone="warning"
            />
            <KpiCard
              label="Transactions"
              value={String(result.money.summary.transactionCount)}
              sub={
                result.money.summary.skippedSummaryRows > 0
                  ? `${result.money.summary.skippedSummaryRows} totals skipped`
                  : undefined
              }
            />
          </View>

          <InsightList items={result.money.insights} />

          {result.money.byCategory.length > 0 && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Top Categories</Text>
              {result.money.byCategory.slice(0, 6).map((cat) => (
                <BarRow
                  key={cat.label}
                  label={cat.label}
                  valueText={formatMoney(
                    cat.gross,
                    result.money!.currencySymbol
                  )}
                  percent={cat.sharePercent}
                  color="#2563EB"
                  sublabel={`${cat.count} txn • ${Math.round(cat.sharePercent)}% share`}
                />
              ))}
            </View>
          )}
        </>
      )}

      {/* ATTENDANCE MODE */}
      {activeMode === 'attendance' && result.attendance && (
        <>
          <View style={styles.kpiGrid}>
            <KpiCard
              label="Attendance Rate"
              value={`${Math.round(result.attendance.summary.attendanceRate)}%`}
              tone={
                result.attendance.summary.attendanceRate >= 85
                  ? 'positive'
                  : 'warning'
              }
            />
            <KpiCard
              label="People"
              value={String(result.attendance.summary.uniquePeople)}
              sub={`${result.attendance.summary.totalSessions} sessions`}
            />
            <KpiCard
              label="Present / Late"
              value={`${result.attendance.summary.presentCount} / ${result.attendance.summary.lateCount}`}
              tone="positive"
            />
            <KpiCard
              label="Absent"
              value={String(result.attendance.summary.absentCount)}
              tone={
                result.attendance.summary.absentCount > 0
                  ? 'warning'
                  : 'neutral'
              }
            />
          </View>

          <InsightList items={result.attendance.insights} />

          {result.attendance.arrivalStats && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Arrival Window</Text>
              <Text style={styles.bodyText}>
                Average check-in: {result.attendance.arrivalStats.averageTimeIn}
                {'  •  '}
                Range: {result.attendance.arrivalStats.earliestTimeIn} –{' '}
                {result.attendance.arrivalStats.latestTimeIn}
              </Text>
              {result.attendance.arrivalStats.averageDurationMinutes !==
                undefined && (
                <Text style={styles.bodyText}>
                  Average stay:{' '}
                  {formatDurationMinutes(
                    result.attendance.arrivalStats.averageDurationMinutes
                  )}
                </Text>
              )}
            </View>
          )}

          {result.attendance.sessions.length > 0 && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Turnout by Session</Text>
              {result.attendance.sessions.map((s) => (
                <BarRow
                  key={s.sortKey + s.label}
                  label={s.label}
                  valueText={`${Math.round(s.attendanceRate)}%`}
                  percent={s.attendanceRate}
                  color={s.attendanceRate >= 75 ? '#16A34A' : '#D97706'}
                  sublabel={`${s.present} present • ${s.late} late • ${s.absent} absent`}
                />
              ))}
            </View>
          )}
        </>
      )}

      {/* EXPLORE MODE */}
      {activeMode === 'explore' && result.explore && (
        <>
          <View style={styles.kpiGrid}>
            <KpiCard
              label="Rows"
              value={formatCompactNumber(result.explore.summary.rowCount)}
              sub={`${result.explore.summary.duplicateRowCount} dupes`}
            />
            <KpiCard
              label="Columns"
              value={String(result.explore.summary.columnCount)}
            />
            <KpiCard
              label="Completeness"
              value={`${Math.round(result.explore.summary.completenessPercent)}%`}
              tone={
                result.explore.summary.completenessPercent >= 85
                  ? 'positive'
                  : 'warning'
              }
            />
            <KpiCard
              label="Numeric / Cat"
              value={`${result.explore.summary.typeBreakdown.numeric} / ${result.explore.summary.typeBreakdown.category}`}
            />
          </View>

          <InsightList items={result.explore.insights} />

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Column Profiles</Text>
            {result.explore.columns.map((col) => (
              <View key={col.index} style={styles.colProfileRow}>
                <View style={styles.colProfileHeader}>
                  <Text style={styles.barLabel} numberOfLines={1}>
                    {col.header}
                  </Text>
                  <View style={styles.typeChip}>
                    <Text style={styles.typeChipText}>{col.inferredType}</Text>
                  </View>
                </View>
                <Text style={styles.barSublabel}>
                  {col.filledCount} filled • {col.uniqueCount} unique
                  {col.missingCount > 0 ? ` • ${col.missingCount} blank` : ''}
                  {col.numericStats
                    ? ` • avg ${formatCompactNumber(col.numericStats.mean)}`
                    : ''}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F7FB',
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    gap: 10,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fileName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#667085',
  },
  badge: {
    backgroundColor: '#EEF2FF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3730A3',
  },
  heroHeadline: {
    fontSize: 19,
    fontWeight: '700',
    color: '#101828',
    lineHeight: 25,
  },
  modeRow: {
    gap: 8,
    paddingTop: 2,
  },
  modePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F2F4F7',
  },
  modePillActive: {
    backgroundColor: '#101828',
  },
  modePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475467',
  },
  modePillTextActive: {
    color: '#FFFFFF',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    gap: 4,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#667085',
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#101828',
  },
  kpiSub: {
    fontSize: 11,
    color: '#667085',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#101828',
  },
  bodyText: {
    fontSize: 13,
    color: '#344054',
    lineHeight: 19,
  },
  insightItem: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    gap: 4,
  },
  insightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toneDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  insightHeadline: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  insightMetric: {
    fontSize: 12,
    fontWeight: '700',
  },
  insightDetail: {
    fontSize: 12,
    color: '#475467',
    lineHeight: 18,
  },
  barRow: {
    gap: 5,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  barLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#1D2939',
  },
  barValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#101828',
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#EAECF0',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  barSublabel: {
    fontSize: 11,
    color: '#667085',
  },
  colProfileRow: {
    gap: 4,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EAECF0',
  },
  colProfileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  typeChip: {
    backgroundColor: '#F2F4F7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#344054',
    textTransform: 'uppercase',
  },
});