import { GENERAL_GROUP_KEY } from './detector';
import type {
  ColumnConfig,
  GroupSummary,
  QuestionStats,
  RatingBucket,
  RawTable,
  ReportConfig,
  RespondentGroup,
  RespondentRecord,
  SurveySnapshot,
} from './types';

function parseScore(raw: string, col: ColumnConfig): number | null {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  if (/^[1-5](\.0+)?$/.test(cleaned)) {
    return parseInt(cleaned, 10);
  }

  if (col.scaleLabels) {
    const idx = col.scaleLabels.findIndex(
      (label) => label.toLowerCase() === cleaned.toLowerCase()
    );
    if (idx !== -1) return idx + 1;
  }

  return null;
}

function buildQuestionStats(rows: string[][], col: ColumnConfig): QuestionStats {
  const counts = new Map<number, number>([
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
  ]);

  let totalResponses = 0;
  let scoreSum = 0;

  for (const row of rows) {
    const score = parseScore(row[col.index] ?? '', col);
    if (score === null) continue;
    counts.set(score, (counts.get(score) ?? 0) + 1);
    totalResponses++;
    scoreSum += score;
  }

  const buckets: RatingBucket[] = [1, 2, 3, 4, 5].map((score) => {
    const count = counts.get(score) ?? 0;
    const label = col.scaleLabels?.[score - 1] ?? String(score);
    return {
      score,
      label,
      count,
      percent: totalResponses > 0 ? (count / totalResponses) * 100 : 0,
    };
  });

  return {
    columnIndex: col.index,
    questionLabel: col.questionLabel,
    totalResponses,
    average: totalResponses > 0 ? scoreSum / totalResponses : 0,
    buckets,
  };
}

export function analyzeSurvey(
  table: RawTable,
  config: ReportConfig
): SurveySnapshot {
  const activeRows = table.rows.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );

  const ratingByGroup = new Map<string, ColumnConfig[]>();
  const commentsByGroup = new Map<string, ColumnConfig[]>();
  const metaCols = config.columns.filter((c) => c.role === 'metadata');

  for (const col of config.columns) {
    if (col.role === 'rating') {
      const list = ratingByGroup.get(col.groupKey) ?? [];
      list.push(col);
      ratingByGroup.set(col.groupKey, list);
    } else if (col.role === 'comment') {
      const list = commentsByGroup.get(col.groupKey) ?? [];
      list.push(col);
      commentsByGroup.set(col.groupKey, list);
    }
  }

  const rankings: GroupSummary[] = [];

  for (const [groupKey, cols] of ratingByGroup.entries()) {
    const questions = cols.map((col) => buildQuestionStats(activeRows, col));
    const totalResponses = questions.reduce((s, q) => s + q.totalResponses, 0);
    const weightedSum = questions.reduce(
      (s, q) => s + q.average * q.totalResponses,
      0
    );
    const overallAverage =
      totalResponses > 0 ? weightedSum / totalResponses : 0;

    const groupCommentCols = commentsByGroup.get(groupKey) ?? [];
    const suggestions: string[] = [];
    for (const row of activeRows) {
      for (const cCol of groupCommentCols) {
        const text = (row[cCol.index] ?? '').trim();
        if (text.length > 0) suggestions.push(text);
      }
    }

    rankings.push({
      groupKey,
      groupLabel: config.groupLabels[groupKey] ?? cols[0]?.groupLabel ?? groupKey,
      questionCount: questions.length,
      totalResponses,
      overallAverage,
      questions,
      suggestions,
    });
  }

  rankings.sort((a, b) => b.overallAverage - a.overallAverage);

  const generalSuggestions: string[] = [];
  for (const [groupKey, cols] of commentsByGroup.entries()) {
    if (ratingByGroup.has(groupKey)) continue;
    for (const row of activeRows) {
      for (const cCol of cols) {
        const text = (row[cCol.index] ?? '').trim();
        if (!text) continue;
        generalSuggestions.push(
          groupKey === GENERAL_GROUP_KEY ? text : `[${cCol.groupLabel}] ${text}`
        );
      }
    }
  }

  const respondentMap = new Map<
    string,
    { displayRole: string; members: RespondentRecord[] }
  >();
  if (metaCols.length > 0) {
    const findMeta = (field: ColumnConfig['metaField']) =>
      metaCols.find((c) => c.metaField === field);
    const findAllMeta = (field: ColumnConfig['metaField']) =>
      metaCols.filter((c) => c.metaField === field);

    const fullNameCol = findMeta('fullName');
    const firstCol = findMeta('firstName');
    const middleCol = findMeta('middleName');
    const lastCol = findMeta('lastName');
    const roleCols = findAllMeta('role');
    const sectionCols = findAllMeta('section');
    const timeCol = findMeta('timestamp');

    activeRows.forEach((row, rowIndex) => {
      const fullName = fullNameCol ? (row[fullNameCol.index] ?? '').trim() : '';
      const composed = [
        firstCol ? (row[firstCol.index] ?? '').trim() : '',
        middleCol ? (row[middleCol.index] ?? '').trim() : '',
        lastCol ? (row[lastCol.index] ?? '').trim() : '',
      ]
        .filter(Boolean)
        .join(' ');

      const name = fullName || composed || 'Unnamed Respondent';
      const role =
        roleCols.map((c) => (row[c.index] ?? '').trim()).find(Boolean) ||
        'Unspecified';
      const sectionValues = sectionCols
        .map((c) => (row[c.index] ?? '').trim())
        .filter(Boolean);
      const section =
        sectionValues.length > 0 ? sectionValues.join(' / ') : undefined;
      const timestamp = timeCol
        ? (row[timeCol.index] ?? '').trim() || undefined
        : undefined;

      const roleKey = role.toLowerCase();
      const bucket = respondentMap.get(roleKey) ?? {
        displayRole: role,
        members: [],
      };
      bucket.members.push({
        rowIndex: rowIndex + 1,
        name,
        role: bucket.displayRole,
        section,
        timestamp,
      });
      respondentMap.set(roleKey, bucket);
    });
  }

  const respondentGroups: RespondentGroup[] = Array.from(
    respondentMap.entries()
  )
    .sort(([keyA, a], [keyB, b]) => {
      if (keyA === 'unspecified') return 1;
      if (keyB === 'unspecified') return -1;
      return a.displayRole.localeCompare(b.displayRole);
    })
    .map(([, { displayRole, members }]) => ({ role: displayRole, members }));

  return {
    fileName: table.fileName,
    totalRespondents: activeRows.length,
    rankings,
    generalSuggestions,
    respondentGroups,
    hasMetadataColumns: metaCols.length > 0,
  };
}