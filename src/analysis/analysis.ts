import type { AssessmentResponse } from '../assessment/assessment';
import type { AssessmentArea, AssessmentItem } from '../assessment/catalogue';
import type { Finding } from '../planning/planning';

export const RULESET_VERSION = '1.0.0';
export const comparisonMethods = {
  implementation: 'Implementation state',
  configuration: 'Configuration values',
};
export const ruleClasses = {
  schema: 'Schema constraint',
  platform: 'Azure platform constraint',
  completeness: 'Completeness',
  recommendation: 'Advisory recommendation',
  consistency: 'Cross-domain consistency',
};
export const severities = {
  blocker: 'Blocker',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  information: 'Information',
};
export const gapTypes = {
  implementation: 'Implementation gap',
  configuration: 'Configuration gap',
  evidence: 'Evidence gap',
  decision: 'Decision gap',
};
export const reviewDispositions = {
  open: 'Open',
  accepted: 'Accepted',
  deferred: 'Deferred',
  suppressed: 'Suppressed',
};

export interface Comparison {
  id: string;
  itemId: AssessmentItem['id'];
  decisionId: string;
  method: keyof typeof comparisonMethods;
  currentValue: string;
  targetValue: string;
}

export interface ManualGap {
  id: string;
  title: string;
  currentValue: string;
  targetValue: string;
  rationale: string;
  decisionId: string | null;
}

export interface ResultReview {
  key: string;
  title: string;
  disposition: keyof typeof reviewDispositions;
  reason: string;
  note: string;
  exceptionId: string | null;
}

export interface ProjectAnalysis {
  comparisons: Comparison[];
  manualGaps: ManualGap[];
  reviews: ResultReview[];
  evaluatedOn: string | null;
  findings: Finding[];
}

export interface RuleSource {
  label: string;
  url: string;
  reviewedOn: string;
}

export type RuleState = 'triggered' | 'clear' | 'unknown';
export type References = {
  label: string;
  entityId: string;
  kind:
    | 'project'
    | 'area'
    | 'item'
    | 'response'
    | 'decision'
    | 'requirement'
    | 'component'
    | 'evidence'
    | 'exception';
};

export interface RuleResult {
  key: string;
  ruleId: string;
  ruleVersion: string;
  rulesetVersion: string;
  evaluatedOn: string;
  title: string;
  classification: keyof typeof ruleClasses;
  severity: keyof typeof severities;
  state: RuleState;
  area: AssessmentArea['id'] | null;
  applicability: string;
  explanation: string;
  guidance: string;
  facts: { label: string; value: string }[];
  references: References[];
  sources: RuleSource[];
  exceptionIds: string[];
}

export interface DerivedGap {
  key: string;
  type: keyof typeof gapTypes;
  area: AssessmentArea['id'];
  title: string;
  currentValue: string;
  targetValue: string;
  method: string;
  explanation: string;
  recommendation: string;
  confidence: AssessmentResponse['confidence'];
  references: References[];
}

export function emptyAnalysis(): ProjectAnalysis {
  return {
    comparisons: [],
    manualGaps: [],
    reviews: [],
    evaluatedOn: null,
    findings: [],
  };
}

export function suppressibleKey(key: string): boolean {
  return key.startsWith('rule:advisory.');
}

export function approvedOnDate(
  record: { status: string; approvedOn: string | null; reviewOn: string },
  date: string,
): boolean {
  return (
    record.status === 'approved' &&
    record.approvedOn !== null &&
    record.approvedOn <= date &&
    record.reviewOn > date
  );
}
