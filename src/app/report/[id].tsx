import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BentoReportView } from '../../components/BentoReportView';
import { PieChartCard } from '../../components/PieChartCard';
import { RankingTable } from '../../components/RankingTable';
import { RespondentSection } from '../../components/RespondentSection';
import { DEFAULT_ACCENT_COLOR, PAPER_SIZES } from '../../constants/defaults';
import {
  runDatasetAnalysis,
  type DatasetMode,
} from '../../core/analysisRunner';
import {
  getPresetById,
  getReportById,
  updateReportDisplayOptions,
  updateReportModeOverride,
  type PresetRecord,
  type ReportRecord,
  type RespondentFormat,
} from '../../db/repository';
import { exportReportPdf, printReportPdf } from '../../services/pdfExport';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reportId = Array.isArray(id) ? id[0] : id;

  const [report, setReport] = useState<ReportRecord | null>(null);
  const [preset, setPreset] = useState<PresetRecord | null>(null);
  const [exporting, setExporting] = useState(false);
  const [modeOverride, setModeOverride] = useState<DatasetMode | undefined>(
    undefined
  );
  const [viewTab, setViewTab] = useState<'bento' | 'detailed'>('bento');

  const load = useCallback(() => {
    if (!reportId) return;
    const loaded = getReportById(reportId);
    setReport(loaded);
    setModeOverride(loaded?.modeOverride ?? undefined);
    setPreset(loaded?.presetId ? getPresetById(loaded.presetId) : null);
  }, [reportId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const analysis = useMemo(() => {
    if (!report?.rawTable) return null;
    return runDatasetAnalysis(report.rawTable, {
      ...(modeOverride ? { modeOverride } : {}),
      surveySnapshot: report.snapshot,
    });
  }, [report, modeOverride]);

  if (!report) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Report not found.</Text>
      </View>
    );
  }

  const accentColor = preset?.accentColor ?? DEFAULT_ACCENT_COLOR;
  const paperLabel =
    PAPER_SIZES.find((p) => p.key === preset?.paperSize)?.label ??
    'Letter (8.5 × 11 in)';
  const { snapshot } = report;

  const handleToggleRespondents = () => {
    const next = !report.includeRespondents;
    updateReportDisplayOptions(report.id, {
      includeRespondents: next,
      respondentFormat: report.respondentFormat,
    });
    setReport({ ...report, includeRespondents: next });
  };

  const handleChangeFormat = (format: RespondentFormat) => {
    updateReportDisplayOptions(report.id, {
      includeRespondents: report.includeRespondents,
      respondentFormat: format,
    });
    setReport({ ...report, respondentFormat: format });
  };

  const handleSelectMode = (nextMode: DatasetMode) => {
    setModeOverride(nextMode);
    updateReportModeOverride(report.id, nextMode);
    setReport({ ...report, modeOverride: nextMode });
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportReportPdf(report, preset, analysis);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'PDF export failed.';
      Alert.alert('Export failed', message);
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = async () => {
    setExporting(true);
    try {
      await printReportPdf(report, preset, analysis);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Print dialog failed.';
      Alert.alert('Print failed', message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.banner, { backgroundColor: accentColor }]}>
        <View style={styles.bannerTop}>
          {preset?.logoUri ? (
            <Image
              source={{ uri: preset.logoUri }}
              style={styles.logo}
              resizeMode="contain"
            />
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.orgText}>
              {preset?.orgTitle ?? 'FormBrief Summary Report'}
            </Text>
            <Text style={styles.title}>{report.title}</Text>
            <Text style={styles.meta}>
              {analysis
                ? `${analysis.modeLabel} · ${snapshot.fileName}`
                : `${snapshot.totalRespondents} respondents · ${snapshot.rankings.length} rated groups · ${snapshot.fileName}`}
            </Text>
          </View>
        </View>
        <Text style={styles.presetMeta}>
          Preset: {preset?.name ?? 'Default'} · {paperLabel}
        </Text>
      </View>

      <View style={styles.exportRow}>
        <Pressable
          disabled={exporting}
          onPress={() => void handleExportPdf()}
          style={[
            styles.primaryExportBtn,
            { backgroundColor: accentColor },
            exporting && styles.disabled,
          ]}
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryExportText}>Export &amp; Share PDF</Text>
          )}
        </Pressable>
        <Pressable
          disabled={exporting}
          onPress={() => void handlePrintPdf()}
          style={[styles.secondaryExportBtn, exporting && styles.disabled]}
        >
          <Text style={[styles.secondaryExportText, { color: accentColor }]}>
            Print / Save
          </Text>
        </Pressable>
      </View>

      <View style={styles.toolRow}>
        <Pressable
          onPress={() =>
            router.push({ pathname: '/review/[id]', params: { id: report.id } })
          }
          style={styles.toolBtn}
        >
          <Text style={[styles.toolBtnText, { color: accentColor }]}>
            Edit Labels &amp; Roles
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/presets')}
          style={styles.toolBtn}
        >
          <Text style={styles.toolBtnTextNeutral}>Manage Presets</Text>
        </Pressable>
      </View>

      {analysis && (
        <View style={styles.viewSwitchRow}>
          <Pressable
            onPress={() => setViewTab('bento')}
            style={[
              styles.viewSwitchBtn,
              viewTab === 'bento' && { backgroundColor: accentColor },
            ]}
          >
            <Text
              style={[
                styles.viewSwitchText,
                viewTab === 'bento' && styles.viewSwitchTextActive,
              ]}
            >
              Bento Overview
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewTab('detailed')}
            style={[
              styles.viewSwitchBtn,
              viewTab === 'detailed' && { backgroundColor: accentColor },
            ]}
          >
            <Text
              style={[
                styles.viewSwitchText,
                viewTab === 'detailed' && styles.viewSwitchTextActive,
              ]}
            >
              Survey Charts
            </Text>
          </Pressable>
        </View>
      )}

      {analysis && viewTab === 'bento' ? (
        <View style={styles.bentoWrapper}>
          <BentoReportView
            result={analysis}
            onSelectMode={handleSelectMode}
          />
        </View>
      ) : (
        <>
          <Text style={styles.pdfHint}>
            {snapshot.hasMetadataColumns
              ? report.includeRespondents
                ? `PDF includes respondents (${report.respondentFormat} format).`
                : 'PDF hides respondent names. Toggle "Show" at the bottom to include them.'
              : 'No respondent metadata columns detected for this report.'}
          </Text>

          <Text style={styles.sectionHeading}>Overall Ranking</Text>
          <RankingTable rankings={snapshot.rankings} accentColor={accentColor} />

          {snapshot.rankings.map((group) => (
            <View key={group.groupKey} style={styles.groupBlock}>
              <View style={styles.groupHeaderRow}>
                <Text style={styles.groupTitle}>{group.groupLabel}</Text>
                <Text style={[styles.groupScore, { color: accentColor }]}>
                  {group.overallAverage.toFixed(2)} / 5
                </Text>
              </View>

              {group.questions.map((q) => (
                <PieChartCard key={q.columnIndex} question={q} />
              ))}

              {group.suggestions.length > 0 && (
                <View style={styles.suggestionsBox}>
                  <Text style={styles.suggestionsTitle}>
                    Suggestions ({group.suggestions.length})
                  </Text>
                  {group.suggestions.map((text, idx) => (
                    <Text key={idx} style={styles.suggestionItem}>
                      {idx + 1}. {text}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          ))}

          {snapshot.generalSuggestions.length > 0 && (
            <View style={styles.suggestionsBox}>
              <Text style={styles.suggestionsTitle}>
                General Suggestions ({snapshot.generalSuggestions.length})
              </Text>
              {snapshot.generalSuggestions.map((text, idx) => (
                <Text key={idx} style={styles.suggestionItem}>
                  {idx + 1}. {text}
                </Text>
              ))}
            </View>
          )}

          <View style={{ marginTop: 16 }}>
            {snapshot.hasMetadataColumns ? (
              <RespondentSection
                groups={snapshot.respondentGroups}
                visible={report.includeRespondents}
                format={report.respondentFormat}
                accentColor={accentColor}
                onToggleVisible={handleToggleRespondents}
                onChangeFormat={handleChangeFormat}
              />
            ) : (
              <View style={styles.suggestionsBox}>
                <Text style={styles.emptyText}>
                  No respondent name or role columns detected.
                </Text>
              </View>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 48,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#6B7280',
  },
  banner: {
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  orgText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#F3F4F6',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  meta: {
    fontSize: 12,
    color: '#E5E7EB',
    marginTop: 5,
  },
  presetMeta: {
    fontSize: 11,
    color: '#F3F4F6',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryExportBtn: {
    flex: 1.4,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryExportText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryExportBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryExportText: {
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  pdfHint: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 6,
    marginBottom: 10,
    textAlign: 'center',
  },
  toolRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  toolBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  toolBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  toolBtnTextNeutral: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  viewSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
    gap: 4,
  },
  viewSwitchBtn: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  viewSwitchText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  viewSwitchTextActive: {
    color: '#FFFFFF',
  },
  bentoWrapper: {
    marginHorizontal: -16,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  groupBlock: {
    marginTop: 20,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  groupTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    flexShrink: 1,
    paddingRight: 8,
  },
  groupScore: {
    fontSize: 14,
    fontWeight: '700',
  },
  suggestionsBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    marginTop: 4,
  },
  suggestionsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  suggestionItem: {
    fontSize: 13,
    color: '#374151',
    lineHeight: 19,
    marginBottom: 3,
  },
});