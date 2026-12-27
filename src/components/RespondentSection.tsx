import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RespondentGroup } from '../core/types';
import type { RespondentFormat } from '../db/repository';

interface RespondentSectionProps {
  groups: RespondentGroup[];
  visible: boolean;
  format: RespondentFormat;
  accentColor: string;
  onToggleVisible: () => void;
  onChangeFormat: (format: RespondentFormat) => void;
}

export function RespondentSection({
  groups,
  visible,
  format,
  accentColor,
  onToggleVisible,
  onChangeFormat,
}: RespondentSectionProps) {
  const totalCount = groups.reduce((sum, g) => sum + g.members.length, 0);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Respondents ({totalCount})</Text>
          <Text style={styles.subtitle}>
            Hidden by default to protect respondent privacy
          </Text>
        </View>
        <Pressable
          onPress={onToggleVisible}
          style={[
            styles.toggleBtn,
            visible && { backgroundColor: accentColor, borderColor: accentColor },
          ]}
        >
          <Text style={[styles.toggleText, visible && styles.toggleTextActive]}>
            {visible ? 'Hide' : 'Show'}
          </Text>
        </Pressable>
      </View>

      {visible && (
        <View style={styles.body}>
          <View style={styles.formatRow}>
            {(['table', 'list'] as RespondentFormat[]).map((opt) => {
              const active = format === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => onChangeFormat(opt)}
                  style={[
                    styles.formatBtn,
                    active && {
                      backgroundColor: accentColor,
                      borderColor: accentColor,
                    },
                  ]}
                >
                  <Text
                    style={[styles.formatText, active && styles.formatTextActive]}
                  >
                    {opt === 'table' ? 'Table Format' : 'List Format'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {groups.map((group) => (
            <View key={group.role} style={styles.groupBlock}>
              <Text style={[styles.roleHeading, { color: accentColor }]}>
                {group.role} ({group.members.length})
              </Text>
              <View style={[styles.divider, { backgroundColor: accentColor }]} />

              {format === 'list' ? (
                group.members.map((m, idx) => (
                  <Text key={`${group.role}-${m.rowIndex}`} style={styles.listItem}>
                    {idx + 1}. {m.name}
                    {m.section ? ` — ${m.section}` : ''}
                  </Text>
                ))
              ) : (
                <View style={styles.tableWrap}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.tableHeaderCell, styles.idxCol]}>#</Text>
                    <Text style={[styles.tableHeaderCell, styles.nameCol]}>Name</Text>
                    <Text style={[styles.tableHeaderCell, styles.secCol]}>Section</Text>
                  </View>
                  {group.members.map((m, idx) => (
                    <View
                      key={`${group.role}-${m.rowIndex}`}
                      style={[styles.tableRow, idx % 2 === 1 && styles.altRow]}
                    >
                      <Text style={[styles.tableCell, styles.idxCol]}>{idx + 1}</Text>
                      <Text style={[styles.tableCell, styles.nameCol]}>{m.name}</Text>
                      <Text style={[styles.tableCell, styles.secCol]}>
                        {m.section ?? '—'}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}
        </View>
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
    padding: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  toggleBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  toggleTextActive: {
    color: '#FFFFFF',
  },
  body: {
    marginTop: 14,
  },
  formatRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  formatBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  formatText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  formatTextActive: {
    color: '#FFFFFF',
  },
  groupBlock: {
    marginBottom: 16,
  },
  roleHeading: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  divider: {
    height: 1.5,
    marginTop: 4,
    marginBottom: 8,
    opacity: 0.4,
  },
  listItem: {
    fontSize: 13,
    color: '#1F2937',
    paddingVertical: 3,
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  tableHeaderCell: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  altRow: {
    backgroundColor: '#F9FAFB',
  },
  tableCell: {
    fontSize: 12,
    color: '#1F2937',
  },
  idxCol: {
    width: 26,
  },
  nameCol: {
    flex: 1,
    paddingRight: 6,
  },
  secCol: {
    width: 90,
  },
});