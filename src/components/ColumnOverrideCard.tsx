import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ColumnConfig, ColumnRole } from '../core/types';

interface ColumnOverrideCardProps {
  column: ColumnConfig;
  groupLabelDisplay: string;
  accentColor: string;
  onChangeRole: (colIndex: number, role: ColumnRole) => void;
  onChangeQuestionLabel: (colIndex: number, label: string) => void;
}

const ROLE_OPTIONS: { value: ColumnRole; label: string }[] = [
  { value: 'rating', label: 'Rating' },
  { value: 'comment', label: 'Comment' },
  { value: 'metadata', label: 'Meta' },
  { value: 'ignore', label: 'Ignore' },
];

export function ColumnOverrideCard({
  column,
  groupLabelDisplay,
  accentColor,
  onChangeRole,
  onChangeQuestionLabel,
}: ColumnOverrideCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.rawHeader}>{column.rawHeader || `Column ${column.index + 1}`}</Text>

      <View style={styles.pillRow}>
        {ROLE_OPTIONS.map((opt) => {
          const active = column.role === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChangeRole(column.index, opt.value)}
              style={[
                styles.pill,
                active && { backgroundColor: accentColor, borderColor: accentColor },
              ]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {column.role === 'rating' && (
        <View style={styles.detailBlock}>
          <Text style={styles.metaHint}>
            Group: <Text style={styles.bold}>{groupLabelDisplay}</Text>
            {column.scaleLabels ? ' · Text agreement scale' : ' · Numeric 1–5'}
          </Text>
          <Text style={styles.inputLabel}>Question Label</Text>
          <TextInput
            value={column.questionLabel}
            onChangeText={(text) => onChangeQuestionLabel(column.index, text)}
            placeholder="e.g., Q1 or Cleanliness"
            style={styles.input}
          />
        </View>
      )}

      {column.role === 'comment' && (
        <Text style={styles.metaHint}>
          Routes feedback to: <Text style={styles.bold}>{groupLabelDisplay}</Text>
        </Text>
      )}

      {column.role === 'metadata' && (
        <Text style={styles.metaHint}>
          Metadata field:{' '}
          <Text style={styles.bold}>{column.metaField ?? 'Respondent info'}</Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    marginBottom: 10,
  },
  rawHeader: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  detailBlock: {
    gap: 4,
  },
  metaHint: {
    fontSize: 12,
    color: '#6B7280',
  },
  bold: {
    fontWeight: '700',
    color: '#374151',
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4B5563',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
});