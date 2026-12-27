import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import { ColumnOverrideCard } from '../../components/ColumnOverrideCard';
import { DEFAULT_ACCENT_COLOR } from '../../constants/defaults';
import { analyzeSurvey } from '../../core/analyzer';
import {
    detectReportConfig,
    GENERAL_GROUP_KEY,
    GENERAL_GROUP_LABEL,
} from '../../core/detector';
import type { ColumnRole, ReportConfig } from '../../core/types';
import {
    getReportById,
    listPresets,
    updateReportAnalysis,
    type PresetRecord,
    type ReportRecord,
} from '../../db/repository';

export default function ReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reportId = Array.isArray(id) ? id[0] : id;

  const [report, setReport] = useState<ReportRecord | null>(null);
  const [presets, setPresets] = useState<PresetRecord[]>([]);
  const [title, setTitle] = useState('');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [config, setConfig] = useState<ReportConfig | null>(null);

  useEffect(() => {
    if (!reportId) return;
    const loaded = getReportById(reportId);
    setPresets(listPresets());
    if (loaded) {
      setReport(loaded);
      setTitle(loaded.title);
      setPresetId(loaded.presetId);
      setConfig(loaded.config);
    }
  }, [reportId]);

  if (!report || !config) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Report not found.</Text>
      </View>
    );
  }

  const activePreset = presets.find((p) => p.id === presetId) ?? null;
  const accentColor = activePreset?.accentColor ?? DEFAULT_ACCENT_COLOR;

  const handleToggleGrouping = (nextValue: boolean) => {
    setConfig(detectReportConfig(report.rawTable, nextValue));
  };

  const handleChangeGroupLabel = (groupKey: string, label: string) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        groupLabels: { ...prev.groupLabels, [groupKey]: label },
        columns: prev.columns.map((col) =>
          col.groupKey === groupKey ? { ...col, groupLabel: label } : col
        ),
      };
    });
  };

  const handleChangeRole = (colIndex: number, role: ColumnRole) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const nextGroupLabels = { ...prev.groupLabels };
      const nextColumns = prev.columns.map((col) => {
        if (col.index !== colIndex) return col;
        if (
          role === 'rating' &&
          (col.groupKey === 'metadata' || col.groupKey === GENERAL_GROUP_KEY)
        ) {
          const key = col.rawHeader.toLowerCase().trim() || `col_${col.index}`;
          const fallbackLabel = col.rawHeader || `Column ${col.index + 1}`;
          if (!nextGroupLabels[key]) nextGroupLabels[key] = fallbackLabel;
          return {
            ...col,
            role,
            groupKey: key,
            groupLabel: nextGroupLabels[key] ?? fallbackLabel,
            questionLabel: 'Q1',
          };
        }
        if (role === 'comment' && col.groupKey === 'metadata') {
          if (!nextGroupLabels[GENERAL_GROUP_KEY]) {
            nextGroupLabels[GENERAL_GROUP_KEY] = GENERAL_GROUP_LABEL;
          }
          return {
            ...col,
            role,
            groupKey: GENERAL_GROUP_KEY,
            groupLabel:
              nextGroupLabels[GENERAL_GROUP_KEY] ?? GENERAL_GROUP_LABEL,
          };
        }
        return { ...col, role };
      });
      return { ...prev, groupLabels: nextGroupLabels, columns: nextColumns };
    });
  };

  const handleChangeQuestionLabel = (colIndex: number, label: string) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        columns: prev.columns.map((col) =>
          col.index === colIndex ? { ...col, questionLabel: label } : col
        ),
      };
    });
  };

  const handleSave = () => {
    const cleanTitle = title.trim() || report.title;
    const nextSnapshot = analyzeSurvey(report.rawTable, config);
    updateReportAnalysis(report.id, {
      title: cleanTitle,
      presetId,
      config,
      snapshot: nextSnapshot,
    });
    router.replace({ pathname: '/report/[id]', params: { id: report.id } });
  };

  const editableGroupKeys = Array.from(
    new Set(
      config.columns
        .filter((c) => c.role === 'rating' || c.role === 'comment')
        .map((c) => c.groupKey)
    )
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.sectionCard}>
          <Text style={styles.label}>Report Title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Report title"
            style={styles.input}
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.switchTitle}>Group numbered headers</Text>
              <Text style={styles.switchSub}>
                Merges columns like &quot;NOODLE HOUSE 1/2/3&quot; (toggling
                re-runs auto-detection).
              </Text>
            </View>
            <Switch
              value={config.groupingEnabled}
              onValueChange={handleToggleGrouping}
              trackColor={{ true: accentColor, false: '#D1D5DB' }}
            />
          </View>

          <Text style={[styles.label, { marginTop: 12 }]}>Branding Preset</Text>
          <View style={styles.presetRow}>
            {presets.map((preset) => {
              const active = preset.id === presetId;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setPresetId(preset.id)}
                  style={[
                    styles.presetChip,
                    active && {
                      backgroundColor: preset.accentColor,
                      borderColor: preset.accentColor,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      active && styles.presetTextActive,
                    ]}
                  >
                    {preset.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {editableGroupKeys.length > 0 && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Group / Stall Labels</Text>
            {editableGroupKeys.map((key) => (
              <View key={key} style={{ marginBottom: 8 }}>
                <Text style={styles.smallKey}>{key}</Text>
                <TextInput
                  value={config.groupLabels[key] ?? ''}
                  onChangeText={(text) => handleChangeGroupLabel(key, text)}
                  style={styles.input}
                />
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>
          Column Roles ({config.columns.length})
        </Text>
        {config.columns.map((col) => (
          <ColumnOverrideCard
            key={col.index}
            column={col}
            groupLabelDisplay={config.groupLabels[col.groupKey] ?? col.groupLabel}
            accentColor={accentColor}
            onChangeRole={handleChangeRole}
            onChangeQuestionLabel={handleChangeQuestionLabel}
          />
        ))}

        <Pressable
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: accentColor }]}
        >
          <Text style={styles.saveBtnText}>Save & View Report</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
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
    fontSize: 15,
    color: '#6B7280',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 5,
  },
  smallKey: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 3,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  switchSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  presetTextActive: {
    color: '#FFFFFF',
  },
  saveBtn: {
    marginTop: 10,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});