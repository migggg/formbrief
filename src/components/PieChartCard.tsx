import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { RATING_COLORS } from '../constants/defaults';
import type { QuestionStats } from '../core/types';

interface PieChartCardProps {
  question: QuestionStats;
}

const SIZE = 128;
const CENTER = SIZE / 2;
const RADIUS = 56;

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
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x} ${end.y} Z`;
}

export function PieChartCard({ question }: PieChartCardProps) {
  const orderedBuckets = [...question.buckets].sort((a, b) => b.score - a.score);

  let currentAngle = 0;
  const slices = orderedBuckets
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

  const singleSlice = slices.length === 1 ? slices[0] : undefined;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{question.questionLabel}</Text>
        <Text style={styles.avgBadge}>
          Avg {question.average.toFixed(2)} / 5 · n={question.totalResponses}
        </Text>
      </View>

      <View style={styles.bodyRow}>
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {question.totalResponses === 0 || slices.length === 0 ? (
            <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill="#E5E7EB" />
          ) : singleSlice ? (
            <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill={singleSlice.color} />
          ) : (
            slices.map((slice) => (
              <Path
                key={slice.bucket.score}
                d={buildSlicePath(
                  CENTER,
                  CENTER,
                  RADIUS,
                  slice.startAngle,
                  slice.endAngle
                )}
                fill={slice.color}
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
            ))
          )}
        </Svg>

        <View style={styles.legend}>
          {orderedBuckets.map((bucket) => {
            const color = RATING_COLORS[bucket.score] ?? '#9CA3AF';
            return (
              <View key={bucket.score} style={styles.legendRow}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={styles.legendLabel} numberOfLines={1}>
                  {bucket.label}
                </Text>
                <Text style={styles.legendValue}>
                  {bucket.count} ({bucket.percent.toFixed(0)}%)
                </Text>
              </View>
            );
          })}
        </View>
      </View>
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    flexShrink: 1,
  },
  avgBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legend: {
    flex: 1,
    gap: 5,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    fontSize: 12,
    color: '#374151',
  },
  legendValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
});