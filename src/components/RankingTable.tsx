import { StyleSheet, Text, View } from 'react-native';
import type { GroupSummary } from '../core/types';

interface RankingTableProps {
  rankings: GroupSummary[];
  accentColor: string;
}

export function RankingTable({ rankings, accentColor }: RankingTableProps) {
  if (rankings.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>No rating groups detected yet.</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={[styles.headerRow, { backgroundColor: accentColor }]}>
        <Text style={[styles.headerText, styles.rankCol]}>#</Text>
        <Text style={[styles.headerText, styles.nameCol]}>Group / Item</Text>
        <Text style={[styles.headerText, styles.countCol]}>n</Text>
        <Text style={[styles.headerText, styles.scoreCol]}>Avg</Text>
      </View>

      {rankings.map((item, idx) => {
        const barWidth = Math.max(
          0,
          Math.min(100, (item.overallAverage / 5) * 100)
        );
        return (
          <View
            key={item.groupKey}
            style={[
              styles.row,
              idx % 2 === 1 && styles.altRow,
              idx === rankings.length - 1 && styles.lastRow,
            ]}
          >
            <Text style={[styles.rankText, styles.rankCol]}>{idx + 1}</Text>
            <View style={styles.nameCol}>
              <Text style={styles.nameText} numberOfLines={1}>
                {item.groupLabel}
              </Text>
              <Text style={styles.subText}>
                {item.questionCount}{' '}
                {item.questionCount === 1 ? 'question' : 'questions'}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${barWidth}%`, backgroundColor: accentColor },
                  ]}
                />
              </View>
            </View>
            <Text style={[styles.countText, styles.countCol]}>
              {item.totalResponses}
            </Text>
            <Text style={[styles.scoreText, styles.scoreCol]}>
              {item.overallAverage.toFixed(2)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  headerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  altRow: {
    backgroundColor: '#F9FAFB',
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rankCol: {
    width: 28,
  },
  nameCol: {
    flex: 1,
    paddingRight: 8,
  },
  countCol: {
    width: 42,
    textAlign: 'right',
  },
  scoreCol: {
    width: 52,
    textAlign: 'right',
  },
  rankText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  nameText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  subText: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  barTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    marginTop: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: 4,
    borderRadius: 2,
  },
  countText: {
    fontSize: 13,
    color: '#4B5563',
  },
  scoreText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  emptyBox: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  emptyText: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
});