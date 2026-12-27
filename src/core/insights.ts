import type { GroupSummary, QuestionStats, SurveySnapshot } from './types';

export type InsightTone = 'positive' | 'warning' | 'neutral';

export type InsightCategory =
  | 'headline'
  | 'strength'
  | 'attention'
  | 'spread'
  | 'question'
  | 'feedback'
  | 'participation';

export interface AutoInsight {
  id: string;
  category: InsightCategory;
  tone: InsightTone;
  headline: string;
  detail: string;
  metric?: string;
  groupKey?: string;
}

export interface InsightSummaryStats {
  overallMean: number;
  totalRatedGroups: number;
  totalRatingsCount: number;
  totalFeedbackCount: number;
  positiveShare: number;
  negativeShare: number;
}

export interface InsightReport {
  headline: string;
  summaryStats: InsightSummaryStats;
  insights: AutoInsight[];
}

interface QuestionDistribution {
  count: number;
  mean: number;
  stdDev: number;
  positiveShare: number;
  negativeShare: number;
}

interface QuestionEntry {
  group: GroupSummary;
  question: QuestionStats;
  dist: QuestionDistribution;
}

function formatScore(value: number): string {
  return value.toFixed(2);
}

function formatPct(value: number): string {
  return `${Math.round(value)}%`;
}

function plural(
  count: number,
  singular: string,
  pluralForm = `${singular}s`
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function computeQuestionDistribution(
  question: QuestionStats
): QuestionDistribution | null {
  let count = 0;
  let sum = 0;
  let positive = 0;
  let negative = 0;

  for (const bucket of question.buckets) {
    if (bucket.count <= 0) continue;
    count += bucket.count;
    sum += bucket.score * bucket.count;
    if (bucket.score >= 4) positive += bucket.count;
    if (bucket.score <= 2) negative += bucket.count;
  }

  if (count === 0) return null;

  const mean = sum / count;
  let varianceSum = 0;
  for (const bucket of question.buckets) {
    if (bucket.count <= 0) continue;
    varianceSum += bucket.count * (bucket.score - mean) ** 2;
  }

  return {
    count,
    mean,
    stdDev: Math.sqrt(varianceSum / count),
    positiveShare: (positive / count) * 100,
    negativeShare: (negative / count) * 100,
  };
}

function computeOverallStats(
  scoredGroups: GroupSummary[],
  totalFeedbackCount: number
): InsightSummaryStats {
  let totalRatingsCount = 0;
  let weightedSum = 0;
  let positiveCount = 0;
  let negativeCount = 0;

  for (const group of scoredGroups) {
    totalRatingsCount += group.totalResponses;
    weightedSum += group.overallAverage * group.totalResponses;

    for (const question of group.questions) {
      for (const bucket of question.buckets) {
        if (bucket.score >= 4) positiveCount += bucket.count;
        if (bucket.score <= 2) negativeCount += bucket.count;
      }
    }
  }

  return {
    overallMean: totalRatingsCount > 0 ? weightedSum / totalRatingsCount : 0,
    totalRatedGroups: scoredGroups.length,
    totalRatingsCount,
    totalFeedbackCount,
    positiveShare:
      totalRatingsCount > 0 ? (positiveCount / totalRatingsCount) * 100 : 0,
    negativeShare:
      totalRatingsCount > 0 ? (negativeCount / totalRatingsCount) * 100 : 0,
  };
}

function makeInsight(
  id: string,
  category: InsightCategory,
  tone: InsightTone,
  headline: string,
  detail: string,
  metric?: string,
  groupKey?: string
): AutoInsight {
  return {
    id,
    category,
    tone,
    headline,
    detail,
    ...(metric !== undefined ? { metric } : {}),
    ...(groupKey !== undefined ? { groupKey } : {}),
  };
}

export function generateSurveyInsights(
  snapshot: SurveySnapshot
): InsightReport {
  const scoredGroups = snapshot.rankings
    .filter((g) => g.totalResponses > 0)
    .sort(
      (a, b) =>
        b.overallAverage - a.overallAverage ||
        b.totalResponses - a.totalResponses
    );

  const groupFeedbackTotal = snapshot.rankings.reduce(
    (sum, g) => sum + g.suggestions.length,
    0
  );
  const totalFeedbackCount =
    groupFeedbackTotal + snapshot.generalSuggestions.length;

  const summaryStats = computeOverallStats(scoredGroups, totalFeedbackCount);
  const insights: AutoInsight[] = [];

  if (snapshot.totalRespondents === 0 || scoredGroups.length === 0) {
    const headline =
      totalFeedbackCount > 0
        ? `No scorable ratings found, but ${plural(totalFeedbackCount, 'comment')} captured`
        : 'Not enough rating data to generate insights yet';

    insights.push(
      makeInsight(
        'no-ratings',
        'headline',
        'neutral',
        headline,
        totalFeedbackCount > 0
          ? 'Review open-ended suggestions directly since no 1–5 or Likert columns returned valid scores.'
          : 'Confirm that numeric 1–5 or Likert scale columns are detected as ratings.',
        totalFeedbackCount > 0 ? `${totalFeedbackCount} notes` : '0 scores'
      )
    );

    return { headline, summaryStats, insights };
  }

  const { overallMean, positiveShare, negativeShare, totalRatingsCount } =
    summaryStats;

  let overallTone: InsightTone = 'neutral';
  let headlinePrefix = 'Mixed overall satisfaction';
  if (overallMean >= 4.2) {
    overallTone = 'positive';
    headlinePrefix = 'Strong overall satisfaction';
  } else if (overallMean >= 3.5) {
    overallTone = 'positive';
    headlinePrefix = 'Generally positive results';
  } else if (overallMean < 3.0) {
    overallTone = 'warning';
    headlinePrefix = 'Below-midpoint ratings need attention';
  }

  const headline = `${headlinePrefix}: ${formatScore(overallMean)}/5 across ${plural(scoredGroups.length, 'group')}`;

  insights.push(
    makeInsight(
      'overall-score',
      'headline',
      overallTone,
      `${formatScore(overallMean)}/5 overall weighted mean`,
      `${formatPct(positiveShare)} of all ${plural(totalRatingsCount, 'rating')} were 4–5, while ${formatPct(negativeShare)} were 1–2 across ${plural(snapshot.totalRespondents, 'respondent')}.`,
      `${formatPct(positiveShare)} positive`
    )
  );

  const topGroup = scoredGroups[0];
  const bottomGroup =
    scoredGroups.length >= 2 ? scoredGroups[scoredGroups.length - 1] : undefined;

  if (topGroup) {
    insights.push(
      makeInsight(
        'top-group',
        'strength',
        topGroup.overallAverage >= 3.5 ? 'positive' : 'neutral',
        `${topGroup.groupLabel} leads the ranking`,
        `Averaged ${formatScore(topGroup.overallAverage)}/5 over ${plural(topGroup.totalResponses, 'rating')} (${plural(topGroup.questionCount, 'question')}).`,
        `${formatScore(topGroup.overallAverage)}/5`,
        topGroup.groupKey
      )
    );
  }

  if (topGroup && bottomGroup) {
    const gap = topGroup.overallAverage - bottomGroup.overallAverage;
    const needsAttention = bottomGroup.overallAverage < 3.5 || gap >= 0.75;
    insights.push(
      makeInsight(
        'bottom-group',
        'attention',
        needsAttention ? 'warning' : 'neutral',
        needsAttention
          ? `${bottomGroup.groupLabel} trails by ${formatScore(gap)} pts`
          : `${bottomGroup.groupLabel} sits lowest in a tight field`,
        `Scored ${formatScore(bottomGroup.overallAverage)}/5 across ${plural(bottomGroup.totalResponses, 'rating')} vs. ${topGroup.groupLabel} at ${formatScore(topGroup.overallAverage)}/5.`,
        `${formatScore(bottomGroup.overallAverage)}/5`,
        bottomGroup.groupKey
      )
    );
  }

  const questionEntries: QuestionEntry[] = [];
  for (const group of scoredGroups) {
    for (const question of group.questions) {
      const dist = computeQuestionDistribution(question);
      if (!dist) continue;
      questionEntries.push({ group, question, dist });
    }
  }

  const comparableQuestions = questionEntries.filter((e) => e.dist.count >= 3);

  const weakest = [...comparableQuestions].sort(
    (a, b) => a.dist.mean - b.dist.mean || b.dist.count - a.dist.count
  )[0];
  if (
    weakest &&
    (weakest.dist.mean < 3.5 || weakest.dist.mean <= overallMean - 0.5) &&
    !(
      bottomGroup &&
      bottomGroup.questionCount === 1 &&
      weakest.group.groupKey === bottomGroup.groupKey
    )
  ) {
    insights.push(
      makeInsight(
        'weakest-question',
        'question',
        weakest.dist.mean < 3.0 ? 'warning' : 'neutral',
        `Lowest item: ${weakest.group.groupLabel} — ${weakest.question.questionLabel}`,
        `Mean of ${formatScore(weakest.dist.mean)}/5 with ${formatPct(weakest.dist.negativeShare)} rating it 1–2 (n=${weakest.dist.count}).`,
        `${formatScore(weakest.dist.mean)}/5`,
        weakest.group.groupKey
      )
    );
  }

  const strongest = [...comparableQuestions].sort(
    (a, b) => b.dist.mean - a.dist.mean || b.dist.count - a.dist.count
  )[0];
  if (
    strongest &&
    strongest.dist.mean >= 4.5 &&
    !(
      topGroup &&
      topGroup.questionCount === 1 &&
      strongest.group.groupKey === topGroup.groupKey
    )
  ) {
    insights.push(
      makeInsight(
        'strongest-question',
        'question',
        'positive',
        `Standout item: ${strongest.group.groupLabel} — ${strongest.question.questionLabel}`,
        `Reached ${formatScore(strongest.dist.mean)}/5 with ${formatPct(strongest.dist.positiveShare)} positive ratings (n=${strongest.dist.count}).`,
        `${formatScore(strongest.dist.mean)}/5`,
        strongest.group.groupKey
      )
    );
  }

  const polarized = questionEntries
    .filter(
      (e) =>
        e.dist.count >= 5 &&
        (e.dist.stdDev >= 1.25 ||
          (e.dist.negativeShare >= 20 && e.dist.positiveShare >= 40))
    )
    .sort((a, b) => b.dist.stdDev - a.dist.stdDev)[0];

  if (polarized) {
    insights.push(
      makeInsight(
        'polarized-item',
        'spread',
        'warning',
        `Split opinions on ${polarized.group.groupLabel} — ${polarized.question.questionLabel}`,
        `${formatPct(polarized.dist.positiveShare)} rated it 4–5 while ${formatPct(polarized.dist.negativeShare)} rated it 1–2 (SD ${formatScore(polarized.dist.stdDev)}, n=${polarized.dist.count}).`,
        `SD ${formatScore(polarized.dist.stdDev)}`,
        polarized.group.groupKey
      )
    );
  }

  if (totalFeedbackCount > 0) {
    const mostCommented = [...snapshot.rankings]
      .filter((g) => g.suggestions.length > 0)
      .sort((a, b) => b.suggestions.length - a.suggestions.length)[0];

    const bottomHasNotes =
      bottomGroup !== undefined && bottomGroup.suggestions.length > 0;
    const detailParts: string[] = [
      `Captured ${plural(totalFeedbackCount, 'written comment')} (${groupFeedbackTotal} group-specific, ${snapshot.generalSuggestions.length} general).`,
    ];

    if (mostCommented) {
      detailParts.push(
        `${mostCommented.groupLabel} drew the most comments (${mostCommented.suggestions.length}).`
      );
    }
    if (
      bottomGroup &&
      bottomGroup.suggestions.length > 0 &&
      mostCommented?.groupKey !== bottomGroup.groupKey
    ) {
      detailParts.push(
        `${bottomGroup.groupLabel} also has ${plural(bottomGroup.suggestions.length, 'comment')} to review.`
      );
    }

    insights.push(
      makeInsight(
        'feedback-volume',
        'feedback',
        bottomHasNotes ? 'warning' : 'neutral',
        mostCommented
          ? `${plural(totalFeedbackCount, 'comment')}, led by ${mostCommented.groupLabel}`
          : `${plural(totalFeedbackCount, 'general comment')} collected`,
        detailParts.join(' '),
        `${totalFeedbackCount} notes`,
        mostCommented?.groupKey
      )
    );
  }

  if (snapshot.hasMetadataColumns && snapshot.respondentGroups.length > 0) {
    const knownRoles = snapshot.respondentGroups
      .filter((rg) => rg.role.toLowerCase() !== 'unspecified')
      .sort((a, b) => b.members.length - a.members.length);
    const topRole = knownRoles[0];

    if (topRole) {
      const share = (topRole.members.length / snapshot.totalRespondents) * 100;
      const roleSummary =
        knownRoles.length > 1
          ? `across ${plural(knownRoles.length, 'identified role')}`
          : 'as the only identified role';

      insights.push(
        makeInsight(
          'respondent-mix',
          'participation',
          'neutral',
          `${topRole.role} leads participation (${formatPct(share)})`,
          `${topRole.members.length} of ${snapshot.totalRespondents} respondents identified as ${topRole.role}, ${roleSummary}.`,
          `${formatPct(share)} share`
        )
      );
    }
  }

  const thinGroups = scoredGroups.filter((g) => g.totalResponses < 5);
  if (snapshot.totalRespondents < 10 || thinGroups.length > 0) {
    const detail =
      snapshot.totalRespondents < 10
        ? `Only ${plural(snapshot.totalRespondents, 'respondent')} in this dataset—treat rankings as directional.`
        : `${plural(thinGroups.length, 'group')} ${thinGroups.length === 1 ? 'has' : 'have'} fewer than 5 ratings (${thinGroups.map((g) => g.groupLabel).slice(0, 3).join(', ')}).`;

    insights.push(
      makeInsight(
        'small-sample',
        'participation',
        'neutral',
        'Small sample caution',
        detail,
        snapshot.totalRespondents < 10
          ? `n=${snapshot.totalRespondents}`
          : `${thinGroups.length} thin`
      )
    );
  }

  return { headline, summaryStats, insights };
}