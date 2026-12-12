import {
  gapTypes,
  ruleClasses,
  severities,
  suppressibleKey,
} from '../analysis/analysis';
import type {
  DerivedGap,
  References,
  ResultReview,
  RuleResult,
  RuleSource,
} from '../analysis/analysis';
import type { analyseProject } from '../analysis/evaluate';
import type { AssessmentResponse } from '../assessment/assessment';
import type { AssessmentArea } from '../assessment/catalogue';
import type { Project } from '../projects/project';

export const findingClasses = {
  ...gapTypes,
  ...ruleClasses,
  manual: 'Assessor-authored gap',
};
export const findingDispositions = {
  open: 'Open',
  accepted: 'Accepted',
  evidence: 'Gather evidence',
  deferred: 'Deferred',
  suppressed: 'Suppressed',
};

export interface FindingOrigin {
  key: string;
  classification: keyof typeof findingClasses;
  area: AssessmentArea['id'] | null;
  title: string;
  subject: string;
  explanation: string;
  recommendation: string;
  comparison: { current: string; target: string; method: string } | null;
  rule: {
    id: string;
    version: string;
    ruleset: string;
    evaluatedOn: string;
    state: RuleResult['state'];
    sources: RuleSource[];
  } | null;
}

export interface Finding {
  id: string;
  origin: FindingOrigin;
  title: string;
  severity: keyof typeof severities | null;
  confidence: AssessmentResponse['confidence'];
  disposition: keyof typeof findingDispositions;
  reason: string;
  impact: string;
  context: string;
  scopeIds: string[];
  evidenceIds: string[];
  decisionId: string | null;
  exceptionId: string | null;
}

export interface Candidate {
  origin: FindingOrigin;
  evidenceIds: string[];
  scopeIds: string[];
  decisionId: string | null;
  confidence: Finding['confidence'];
  severity: Finding['severity'];
  review?: ResultReview;
}

export function createFinding(candidate: Candidate): Finding {
  return {
    id: crypto.randomUUID(),
    origin: structuredClone(candidate.origin),
    title: candidate.origin.title,
    severity: candidate.severity,
    confidence: candidate.confidence,
    disposition: candidate.review?.disposition ?? 'open',
    reason: candidate.review?.reason ?? '',
    impact: '',
    context: candidate.review?.note ?? '',
    evidenceIds: [...candidate.evidenceIds],
    scopeIds: [...candidate.scopeIds],
    decisionId: candidate.decisionId,
    exceptionId: candidate.review?.exceptionId ?? null,
  };
}

export function canSuppressFinding(origin: FindingOrigin): boolean {
  return (
    !origin.rule ||
    (suppressibleKey(origin.key) && origin.classification === 'recommendation')
  );
}

export function findingCandidates(
  project: Project,
  evaluation: ReturnType<typeof analyseProject>,
): Candidate[] {
  const reviews = new Map(
    project.analysis.reviews.map((review) => [review.key, review]),
  );
  function candidate(
    origin: Omit<FindingOrigin, 'subject'>,
    refs: References[],
    confidence: Finding['confidence'] = null,
    severity: Finding['severity'] = null,
  ): Candidate {
    return {
      origin: {
        ...origin,
        subject:
          refs.find(
            ({ kind }) =>
              kind === 'item' ||
              kind === 'decision' ||
              kind === 'component' ||
              kind === 'requirement',
          )?.label ?? '',
      },
      evidenceIds: [
        ...new Set(
          refs
            .filter(({ kind }) => kind === 'evidence')
            .map(({ entityId }) => entityId),
        ),
      ],
      scopeIds: [
        ...new Set(
          refs
            .filter(({ kind }) => kind === 'component')
            .map(({ entityId }) => entityId),
        ),
      ],
      decisionId:
        refs.find(({ kind }) => kind === 'decision')?.entityId ?? null,
      confidence,
      severity,
      review: reviews.get(origin.key),
    };
  }
  function fromGap(gap: DerivedGap) {
    return candidate(
      {
        key: gap.key,
        classification: gap.type,
        area: gap.area,
        title: gap.title,
        explanation: gap.explanation,
        recommendation: gap.recommendation,
        comparison: {
          current: gap.currentValue,
          target: gap.targetValue,
          method: gap.method,
        },
        rule: null,
      },
      gap.references,
      gap.confidence,
    );
  }
  function fromRule(result: RuleResult) {
    return candidate(
      {
        key: result.key,
        classification: result.classification,
        area: result.area,
        title: result.title,
        explanation: result.explanation,
        recommendation: result.guidance,
        comparison: null,
        rule: {
          id: result.ruleId,
          version: result.ruleVersion,
          ruleset: result.rulesetVersion,
          evaluatedOn: result.evaluatedOn,
          state: result.state,
          sources: result.sources,
        },
      },
      result.references,
      null,
      result.state === 'triggered' ? result.severity : null,
    );
  }
  const decisions = new Map(
    project.targetState.designDecisions.map((decision) => [
      decision.id,
      decision,
    ]),
  );
  return [
    ...evaluation.gaps.map(fromGap),
    ...project.analysis.manualGaps.map((gap) => {
      const decision = gap.decisionId
        ? decisions.get(gap.decisionId)
        : undefined;
      return {
        ...candidate(
          {
            key: 'manual:' + gap.id,
            classification: 'manual',
            area: decision?.designArea ?? null,
            title: gap.title,
            explanation: gap.rationale,
            recommendation: '',
            comparison: {
              current: gap.currentValue,
              target: gap.targetValue,
              method: 'Assessor judgement',
            },
            rule: null,
          },
          [],
        ),
        decisionId: gap.decisionId,
        scopeIds: decision?.scopeNodeIds ?? [],
      };
    }),
    ...evaluation.ruleResults
      .filter(({ state }) => state !== 'clear')
      .map(fromRule),
  ];
}

export const actionKinds = {
  implementation: 'Implementation',
  evidence: 'Evidence gathering',
};
export const actionStatuses = {
  planned: 'Planned',
  inProgress: 'In progress',
  blocked: 'Blocked',
  completed: 'Completed',
  deferred: 'Deferred',
};
export const effortBands = {
  unestimated: 'Unestimated',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};
export const priorities = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};
type Priority = keyof typeof priorities;

export interface RemediationAction {
  id: string;
  title: string;
  outcome: string;
  kind: keyof typeof actionKinds;
  findingIds: string[];
  requirementIds: string[];
  acceptanceCriteria: string;
  owner: string;
  priorityOverride: { priority: Priority; rationale: string } | null;
  effort: keyof typeof effortBands;
  dependencyIds: string[];
  prerequisites: string;
  phase: string;
  status: keyof typeof actionStatuses;
  notes: string;
}

export interface RemediationPlan {
  actions: RemediationAction[];
}

const severityBands = [
  'blocker',
  'high',
  'medium',
  'low',
  'information',
] as const;
const priorityBySeverity = {
  blocker: 'urgent',
  high: 'high',
  medium: 'medium',
  low: 'low',
  information: 'low',
} as const;

export function suggestedPriority(
  action: RemediationAction,
  findings: ReadonlyMap<string, Finding>,
): { priority: Priority | null; reason: string } {
  const linked = action.findingIds.map((id) => findings.get(id));
  for (const severity of severityBands) {
    const highest = linked.find((finding) => finding?.severity === severity);
    if (highest)
      return {
        priority: priorityBySeverity[severity],
        reason:
          severities[severity] +
          ' is the highest linked finding severity. ' +
          highest.title +
          ' carries that rating.',
      };
  }
  return {
    priority: null,
    reason: 'The linked findings have no severity rating yet.',
  };
}

export function planningIssue(project: Project): string | undefined {
  const { analysis, remediation, targetState, currentState, engagement } =
    project;
  const evidence = new Set(currentState.evidenceReferences.map(({ id }) => id));
  const components = new Set(
    [...currentState.topology.nodes, ...targetState.topology.nodes].map(
      ({ id }) => id,
    ),
  );
  const decisions = new Set(targetState.designDecisions.map(({ id }) => id));
  const exceptions = new Set(targetState.exceptions.map(({ id }) => id));
  const originKeys = new Set<string>();
  for (const finding of analysis.findings) {
    const { origin } = finding;
    if (originKeys.has(origin.key))
      return 'Only one finding can be recorded per source result.';
    originKeys.add(origin.key);
    const validOrigin = origin.rule
      ? !origin.comparison &&
        origin.rule.state !== 'clear' &&
        origin.key.startsWith('rule:' + origin.rule.id + ':') &&
        Object.hasOwn(ruleClasses, origin.classification)
      : origin.classification === 'manual'
        ? origin.comparison && origin.key.startsWith('manual:')
        : origin.comparison &&
          origin.key.startsWith('gap:') &&
          Object.hasOwn(gapTypes, origin.classification);
    if (!validOrigin)
      return 'A finding must keep its source result type and identifier.';
    if (
      finding.disposition === 'suppressed' &&
      (!canSuppressFinding(origin) || !finding.reason.trim())
    )
      return 'Suppress an eligible finding with a documented rationale.';
    if (finding.evidenceIds.some((id) => !evidence.has(id)))
      return 'A finding refers to missing evidence. Unlink it from the finding first.';
    if (finding.scopeIds.some((id) => !components.has(id)))
      return 'A finding refers to a missing architecture component. Unlink it from the finding first.';
    if (finding.decisionId && !decisions.has(finding.decisionId))
      return 'A finding refers to a missing design decision. Unlink it from the finding first.';
    if (finding.exceptionId && !exceptions.has(finding.exceptionId))
      return 'A finding refers to a missing design exception. Unlink it from the finding first.';
  }

  const findings = new Set(analysis.findings.map(({ id }) => id));
  const requirements = new Set(engagement.requirements.map(({ id }) => id));
  const actions = new Map(
    remediation.actions.map((action) => [action.id, action]),
  );
  for (const action of remediation.actions) {
    if (action.findingIds.some((id) => !findings.has(id)))
      return 'A remediation action refers to a missing finding. Unlink it from the action first.';
    if (action.requirementIds.some((id) => !requirements.has(id)))
      return 'A remediation action refers to a missing requirement. Unlink it from the action first.';
    if (action.dependencyIds.some((id) => !actions.has(id)))
      return 'A remediation action depends on a missing action. Unlink the dependency first.';
    if (action.priorityOverride && !action.priorityOverride.rationale.trim())
      return 'Record a rationale for the priority override.';
  }
  const checked = new Set<string>();
  const checking = new Set<string>();
  function circular(id: string): boolean {
    if (checking.has(id)) return true;
    if (checked.has(id)) return false;
    checking.add(id);
    if (actions.get(id)?.dependencyIds.some(circular)) return true;
    checking.delete(id);
    checked.add(id);
    return false;
  }
  if (remediation.actions.some(({ id }) => circular(id)))
    return 'Remediation action dependencies cannot form a cycle.';
}
