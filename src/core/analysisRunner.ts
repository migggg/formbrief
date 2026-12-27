import {
    analyzeAttendance,
    type AttendanceSnapshot,
} from './attendanceAnalyzer';
import { analyzeExplore, type ExploreSnapshot } from './exploreAnalyzer';
import { generateSurveyInsights, type InsightReport } from './insights';
import {
    detectDatasetMode,
    type DatasetMode,
    type ModeDetectionResult,
} from './modeDetector';
import { analyzeMoney, type MoneySnapshot } from './moneyAnalyzer';
import type { RawTable, SurveySnapshot } from './types';

export type { DatasetMode, ModeDetectionResult } from './modeDetector';

export interface ModeOption {
  mode: DatasetMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const MODE_OPTIONS: readonly ModeOption[] = [
  {
    mode: 'survey',
    label: 'Survey & Evaluation',
    shortLabel: 'Survey',
    description: '1–5 / Likert ratings, group rankings, and written comments',
  },
  {
    mode: 'money',
    label: 'Sales & Expenses',
    shortLabel: 'Money',
    description: 'Cash flow totals, categories, payment methods, and timelines',
  },
  {
    mode: 'attendance',
    label: 'Attendance & Logs',
    shortLabel: 'Attendance',
    description: 'Date matrices, check-in times, late flags, and group turnout',
  },
  {
    mode: 'explore',
    label: 'General Explorer',
    shortLabel: 'Explore',
    description: 'Auto-typed column profiles, histograms, and data health checks',
  },
];

export interface RunAnalysisOptions {
  modeOverride?: DatasetMode;
  surveySnapshot?: SurveySnapshot;
  buildSurvey?: (table: RawTable) => SurveySnapshot;
}

export interface UnifiedAnalysisResult {
  fileName: string;
  activeMode: DatasetMode;
  modeLabel: string;
  wasOverridden: boolean;
  detection: ModeDetectionResult;
  headline: string;
  survey?: SurveySnapshot;
  surveyInsights?: InsightReport;
  money?: MoneySnapshot;
  attendance?: AttendanceSnapshot;
  explore?: ExploreSnapshot;
}

export function getModeLabel(mode: DatasetMode): string {
  return MODE_OPTIONS.find((opt) => opt.mode === mode)?.label ?? 'Explore';
}

export function runDatasetAnalysis(
  table: RawTable,
  options?: RunAnalysisOptions
): UnifiedAnalysisResult {
  const detection = detectDatasetMode(table);
  const activeMode = options?.modeOverride ?? detection.mode;
  const wasOverridden =
    options?.modeOverride !== undefined &&
    options.modeOverride !== detection.mode;
  const modeLabel = getModeLabel(activeMode);

  if (activeMode === 'survey') {
    const survey =
      options?.surveySnapshot ?? options?.buildSurvey?.(table);
    const surveyInsights = survey ? generateSurveyInsights(survey) : undefined;
    return {
      fileName: table.fileName,
      activeMode,
      modeLabel,
      wasOverridden,
      detection,
      headline:
        surveyInsights?.headline ??
        'Survey mode selected — build the survey snapshot to generate insights',
      ...(survey ? { survey } : {}),
      ...(surveyInsights ? { surveyInsights } : {}),
    };
  }

  if (activeMode === 'money') {
    const money = analyzeMoney(table);
    return {
      fileName: table.fileName,
      activeMode,
      modeLabel,
      wasOverridden,
      detection,
      headline: money.headline,
      money,
    };
  }

  if (activeMode === 'attendance') {
    const attendance = analyzeAttendance(table);
    return {
      fileName: table.fileName,
      activeMode,
      modeLabel,
      wasOverridden,
      detection,
      headline: attendance.headline,
      attendance,
    };
  }

  const explore = analyzeExplore(table);
  return {
    fileName: table.fileName,
    activeMode,
    modeLabel,
    wasOverridden,
    detection,
    headline: explore.headline,
    explore,
  };
}

export function attachSurveySnapshot(
  result: UnifiedAnalysisResult,
  survey: SurveySnapshot
): UnifiedAnalysisResult {
  const surveyInsights = generateSurveyInsights(survey);
  return {
    ...result,
    activeMode: 'survey',
    modeLabel: getModeLabel('survey'),
    headline: surveyInsights.headline,
    survey,
    surveyInsights,
  };
}