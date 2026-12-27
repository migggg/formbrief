export type ColumnRole = 'rating' | 'comment' | 'metadata' | 'ignore';

export type MetaField =
  | 'timestamp'
  | 'email'
  | 'fullName'
  | 'firstName'
  | 'middleName'
  | 'lastName'
  | 'role'
  | 'section';

export interface RawTable {
  fileName: string;
  headers: string[];
  rows: string[][];
}

export interface ColumnConfig {
  index: number;
  rawHeader: string;
  role: ColumnRole;
  groupKey: string;
  groupLabel: string;
  questionLabel: string;
  metaField?: MetaField;
  scaleLabels?: string[];
}

export interface ReportConfig {
  groupingEnabled: boolean;
  groupLabels: Record<string, string>;
  columns: ColumnConfig[];
}

export interface RatingBucket {
  score: number;
  label: string;
  count: number;
  percent: number;
}

export interface QuestionStats {
  columnIndex: number;
  questionLabel: string;
  totalResponses: number;
  average: number;
  buckets: RatingBucket[];
}

export interface GroupSummary {
  groupKey: string;
  groupLabel: string;
  questionCount: number;
  totalResponses: number;
  overallAverage: number;
  questions: QuestionStats[];
  suggestions: string[];
}

export interface RespondentRecord {
  rowIndex: number;
  name: string;
  role: string;
  section?: string;
  timestamp?: string;
}

export interface RespondentGroup {
  role: string;
  members: RespondentRecord[];
}

export interface SurveySnapshot {
  fileName: string;
  totalRespondents: number;
  rankings: GroupSummary[];
  generalSuggestions: string[];
  respondentGroups: RespondentGroup[];
  hasMetadataColumns: boolean;
}