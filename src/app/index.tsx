import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DEFAULT_ACCENT_COLOR } from '../constants/defaults';
import { getModeLabel } from '../core/analysisRunner';
import {
  deleteReport,
  listReportSummaries,
  type ReportSummaryItem,
} from '../db/repository';
import { pickAndImportLocalFile } from '../services/fileImport';

export default function HomeScreen() {
  const [reports, setReports] = useState<ReportSummaryItem[]>([]);
  const [importing, setImporting] = useState(false);

  const reload = useCallback(() => {
    setReports(listReportSummaries());
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const handleImportFile = async () => {
    setImporting(true);
    try {
      const id = await pickAndImportLocalFile();
      if (!id) return;
      reload();
      router.push({ pathname: '/review/[id]', params: { id } });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not import file.';
      Alert.alert('Import failed', message);
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = (item: ReportSummaryItem) => {
    Alert.alert(
      'Delete report?',
      `Remove "${item.title}" from offline storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteReport(item.id);
            reload();
          },
        },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>FormBrief</Text>
        <Text style={styles.heroSub}>
          Offline analyzer for surveys, budgets, attendance logs, and CSV/Excel
          tables.
        </Text>
      </View>

      <View style={styles.importRow}>
        <Pressable
          disabled={importing}
          style={[styles.primaryImportBtn, importing && styles.disabled]}
          onPress={() => void handleImportFile()}
        >
          {importing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryImportText}>Import CSV / Excel</Text>
          )}
        </Pressable>
        <Pressable
          style={styles.secondaryImportBtn}
          onPress={() => router.push('/scan')}
        >
          <Text style={styles.secondaryImportText}>Scan QR / Drive</Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.presetsBtn}
        onPress={() => router.push('/presets')}
      >
        <Text style={styles.presetsBtnText}>
          Branding Presets &amp; PDF Settings
        </Text>
      </Pressable>

      {reports.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No reports yet</Text>
          <Text style={styles.emptySub}>
            Import a CSV or Excel spreadsheet to auto-detect whether it is a
            survey, money tracker, attendance log, or general table.
          </Text>
        </View>
      ) : (
        <>
          <Text style={styles.sectionTitle}>
            Saved Reports ({reports.length})
          </Text>

          {reports.map((item) => (
            <View key={item.id} style={styles.reportCard}>
              <Pressable
                style={styles.cardMain}
                onPress={() =>
                  router.push({
                    pathname: '/report/[id]',
                    params: { id: item.id },
                  })
                }
              >
                <View style={styles.badgeRow}>
                  <Text style={styles.sourceBadge}>
                    {item.sourceType.toUpperCase()}
                  </Text>
                  {item.modeOverride ? (
                    <Text style={styles.modeBadge}>
                      {getModeLabel(item.modeOverride)}
                    </Text>
                  ) : null}
                  <Text style={styles.offlineTag}>Offline ready</Text>
                </View>
                <Text style={styles.reportTitle}>{item.title}</Text>
                <Text style={styles.reportMeta}>
                  {item.respondentCount}{' '}
                  {item.respondentCount === 1 ? 'row' : 'rows'} · Updated{' '}
                  {new Date(item.updatedAt).toLocaleDateString()}
                </Text>
              </Pressable>

              <View style={styles.cardActions}>
                <Pressable
                  style={styles.actionBtn}
                  onPress={() =>
                    router.push({
                      pathname: '/review/[id]',
                      params: { id: item.id },
                    })
                  }
                >
                  <Text style={styles.actionBtnText}>Edit</Text>
                </Pressable>
                <Pressable
                  style={[styles.actionBtn, styles.deleteBtn]}
                  onPress={() => handleDelete(item)}
                >
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: DEFAULT_ACCENT_COLOR,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  heroSub: {
    fontSize: 13,
    color: '#E5E7EB',
    marginTop: 4,
    lineHeight: 19,
  },
  importRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  primaryImportBtn: {
    flex: 1,
    backgroundColor: '#0F766E',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryImportText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryImportBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: DEFAULT_ACCENT_COLOR,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryImportText: {
    color: DEFAULT_ACCENT_COLOR,
    fontSize: 13,
    fontWeight: '700',
  },
  presetsBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    marginBottom: 16,
  },
  presetsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  disabled: {
    opacity: 0.6,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  emptySub: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  reportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 10,
    overflow: 'hidden',
  },
  cardMain: {
    padding: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  sourceBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: DEFAULT_ACCENT_COLOR,
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  modeBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#3730A3',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  offlineTag: {
    fontSize: 11,
    color: '#0F766E',
    fontWeight: '600',
  },
  reportTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  reportMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  deleteBtn: {
    borderLeftWidth: 1,
    borderLeftColor: '#E5E7EB',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: DEFAULT_ACCENT_COLOR,
  },
  deleteBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
  },
});