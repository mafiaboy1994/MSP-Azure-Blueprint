import { assessmentStates } from '../assessment/assessment';
import type { Project } from '../projects/project';
import { decisionStatuses } from '../target/target';
import type { DesignDecision } from '../target/target';
import { RULESET_VERSION } from './analysis';
import type { Comparison, DerivedGap, References } from './analysis';
import { hasSupport, itemReferences, normaliseProject } from './facts';
import type { ItemFact, ProjectFacts } from './facts';
import { evaluateRules } from './rules';

export function analyseProject(project: Project, evaluatedOn: string) {
  const facts = normaliseProject(project, evaluatedOn);
  return {
    evaluatedOn,
    rulesetVersion: RULESET_VERSION,
    ruleResults: evaluateRules(facts),
    gaps: compareCurrentToTarget(facts),
  };
}

function decisionReferences(
  decision: DesignDecision,
  facts: ProjectFacts,
): References[] {
  return [
    { kind: 'decision', entityId: decision.id, label: decision.statement },
    ...facts.requirements
      .filter(({ id }) => decision.requirementIds.includes(id))
      .map(
        ({ id, statement }) =>
          ({ kind: 'requirement', entityId: id, label: statement }) as const,
      ),
    ...facts.nodes
      .filter(({ id }) => decision.scopeNodeIds.includes(id))
      .map(
        ({ id, name }) =>
          ({ kind: 'component', entityId: id, label: name }) as const,
      ),
  ];
}

function evidenceGap(
  item: ItemFact,
  key: string,
  decision: DesignDecision | undefined,
  facts: ProjectFacts,
  missingConfigurationValue = false,
): DerivedGap {
  const answer = item.response;
  return {
    key,
    type: 'evidence',
    area: item.areaId,
    title: 'Confirm current state',
    currentValue: missingConfigurationValue
      ? 'Unconfirmed configuration value'
      : assessmentStates[answer?.state ?? 'notAssessed'],
    targetValue: decision?.statement ?? 'A supported assessment answer',
    method: decision
      ? 'Evidence check for a linked comparison'
      : 'Assessment evidence check',
    explanation: missingConfigurationValue
      ? 'The assessment has support, but this comparison has no current configuration value.'
      : 'The saved assessment does not support a confirmed difference for this question.',
    recommendation:
      'Check the scope and record evidence or a supporting observation before drawing a conclusion.',
    confidence: answer?.confidence ?? null,
    references: [
      ...itemReferences(item),
      ...(decision ? decisionReferences(decision, facts) : []),
    ],
  };
}

function compare(
  input: ProjectFacts,
  comparison: Comparison,
  item: ItemFact,
  decision: DesignDecision,
): DerivedGap[] {
  const answer = item.response;
  if (answer?.state === 'notApplicable') return [];

  const currentValue = comparison.currentValue.trim();
  const targetValue = comparison.targetValue.trim();
  const isConfiguration = comparison.method === 'configuration';
  const missingSupport =
    !answer ||
    answer.state === 'notAssessed' ||
    answer.state === 'unknown' ||
    !hasSupport(answer);
  const missingConfigurationValue =
    !missingSupport && isConfiguration && !currentValue;
  const missingCurrent = missingSupport || missingConfigurationValue;
  const references = [
    ...itemReferences(item),
    ...decisionReferences(decision, input),
  ];
  const gaps: DerivedGap[] = [];

  if (missingCurrent)
    gaps.push(
      evidenceGap(
        item,
        'gap:evidence:' + comparison.id,
        decision,
        input,
        missingConfigurationValue,
      ),
    );
  if (decision.status !== 'accepted') return gaps;

  if (isConfiguration && !targetValue) {
    gaps.push({
      key: 'gap:comparison-target:' + comparison.id,
      type: 'decision',
      area: decision.designArea,
      title: 'Record the intended configuration value',
      currentValue: missingCurrent ? 'Unconfirmed' : currentValue,
      targetValue: 'An explicit target value',
      method: 'Configuration value completeness',
      explanation:
        'The linked decision is accepted, but the comparison has no target value.',
      recommendation:
        'Record the target value agreed in the decision before comparing the two configurations.',
      confidence: null,
      references,
    });
  }
  if (missingCurrent || !answer) return gaps;
  if (isConfiguration) {
    if (targetValue && currentValue !== targetValue)
      gaps.push({
        key: 'gap:configuration:' + comparison.id,
        type: 'configuration',
        area: decision.designArea,
        title: 'Current and target configuration differ',
        currentValue,
        targetValue,
        method:
          'Explicit values compared after trimming surrounding whitespace',
        explanation:
          'The values recorded for the linked assessment and accepted decision are different.',
        recommendation:
          'Confirm the implementation scope and plan the configuration change.',
        confidence: answer.confidence,
        references,
      });
  } else if (answer.state === 'partial' || answer.state === 'notImplemented') {
    gaps.push({
      key: 'gap:implementation:' + comparison.id,
      type: 'implementation',
      area: decision.designArea,
      title: 'Capability falls short of the accepted target',
      currentValue: assessmentStates[answer.state],
      targetValue: 'Implemented',
      method: 'Recorded assessment state compared with an implemented target',
      explanation:
        'The linked evidence describes a partially implemented or absent capability, and the accepted decision calls for implementation.',
      recommendation:
        'Scope the implementation work against the linked decision and requirements.',
      confidence: answer.confidence,
      references,
    });
  }
  return gaps;
}

function compareCurrentToTarget(facts: ProjectFacts): DerivedGap[] {
  const gaps: DerivedGap[] = [];
  for (const decision of facts.activeDecisions) {
    if (decision.status === 'accepted') continue;
    gaps.push({
      key: 'gap:decision:' + decision.id,
      type: 'decision',
      area: decision.designArea,
      title: 'Resolve target design decision',
      currentValue: decisionStatuses[decision.status],
      targetValue: 'An agreed target or an explicitly rejected option',
      method: 'Target decision status',
      explanation: 'The target decision is still open.',
      recommendation:
        'Agree an owner, rationale, and decision date, or reject the proposed option.',
      confidence: null,
      references: decisionReferences(decision, facts),
    });
  }

  const comparedItems = new Set<string>();
  const activeDecisions = new Set(facts.activeDecisions.map(({ id }) => id));
  for (const comparison of facts.comparisons) {
    const item = facts.itemById.get(comparison.itemId);
    const decision = facts.decisionById.get(comparison.decisionId);
    if (!item || !decision || !activeDecisions.has(decision.id)) continue;
    comparedItems.add(item.id);
    gaps.push(...compare(facts, comparison, item, decision));
  }
  for (const item of facts.items) {
    if (item.response?.state === 'unknown' && !comparedItems.has(item.id)) {
      gaps.push(
        evidenceGap(item, 'gap:evidence-item:' + item.id, undefined, facts),
      );
    }
  }
  return gaps;
}
