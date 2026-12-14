import { assessmentStates } from '../assessment/assessment';
import { assessmentAreas } from '../assessment/catalogue';
import type { AssessmentArea } from '../assessment/catalogue';
import { maxManagementGroupDepth } from '../target/target';
import { RULESET_VERSION } from './analysis';
import type { References, RuleResult, RuleSource, RuleState } from './analysis';
import { areaReference, hasSupport, itemReferences } from './facts';
import type { ProjectFacts } from './facts';

const azureManagementGroups: RuleSource = {
  label: 'Microsoft Learn: Azure management groups',
  url: 'https://learn.microsoft.com/en-us/azure/governance/management-groups/overview',
  reviewedOn: '2026-12-12',
};
const landingZones: RuleSource = {
  label: 'Microsoft Learn: Azure landing zones',
  url: 'https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/',
  reviewedOn: '2026-12-12',
};

interface Observation {
  subject: string;
  state: RuleState;
  explanation: string;
  references: References[];
  facts: RuleResult['facts'];
  area?: AssessmentArea['id'];
  exceptionIds?: string[];
}

interface RuleDefinition {
  id: string;
  title: string;
  classification: RuleResult['classification'];
  severity: RuleResult['severity'];
  area?: AssessmentArea['id'];
  applicability: string;
  guidance: string;
  sources?: RuleSource[];
  evaluate: (input: ProjectFacts) => Observation[];
}

function stateOf(trigger: boolean | null): RuleState {
  if (trigger === null) return 'unknown';
  return trigger ? 'triggered' : 'clear';
}

function ref(
  kind: References['kind'],
  entityId: string,
  label: string,
): References {
  return { kind, entityId, label };
}

function depthOf(
  input: ProjectFacts,
  first: string,
): { depth: number; rooted: boolean } {
  const visited = new Set<string>();
  let depth = 0;
  let current = input.nodeById.get(first);
  while (current && !visited.has(current.id)) {
    if (current.kind === 'tenant') return { depth, rooted: true };
    if (current.kind !== 'managementGroup') break;
    visited.add(current.id);
    depth++;
    current = input.nodeById.get(input.parents.get(current.id) ?? '');
  }
  return { depth, rooted: false };
}

const rules: readonly RuleDefinition[] = [
  {
    id: 'schema.target-placement',
    title: 'Target parent links reference unique components',
    classification: 'schema',
    severity: 'blocker',
    area: 'organisation',
    applicability: 'The authored target topology.',
    guidance:
      'Correct links to refer to existing components, with at most one parent per component.',
    evaluate: (input) => {
      const broken = input.relationships.filter(
        ({ parentId, childId }) =>
          !input.nodeById.has(parentId) ||
          !input.nodeById.has(childId) ||
          parentId === childId,
      );
      const multipleParents = input.relationships.length - input.parents.size;
      const invalid = broken.length > 0 || multipleParents > 0;
      return [
        {
          subject: 'project',
          state: stateOf(invalid),
          explanation: invalid
            ? 'The target has broken or duplicate parent placements.'
            : 'Every saved parent link points to components in this target and each child has at most one parent.',
          references: [ref('project', input.projectId, 'Target topology')],
          facts: [
            {
              label: 'Parent links',
              value: String(input.relationships.length),
            },
            {
              label: 'Invalid links',
              value: String(broken.length + multipleParents),
            },
          ],
        },
      ];
    },
  },
  {
    id: 'azure.management-group-depth',
    title: 'Azure management-group hierarchy depth',
    classification: 'platform',
    severity: 'blocker',
    area: 'organisation',
    applicability:
      'Every planned management group. The tenant root and subscriptions are excluded from the count.',
    guidance:
      'Move the group shallower in the target hierarchy. Place draft branches under a tenant root to confirm their depth.',
    sources: [azureManagementGroups],
    evaluate: (input) =>
      input.nodes
        .filter(({ kind }) => kind === 'managementGroup')
        .map((node) => {
          const { depth, rooted } = depthOf(input, node.id);
          const exceedsLimit = depth > maxManagementGroupDepth;
          return {
            subject: node.id,
            state: stateOf(exceedsLimit ? true : rooted ? false : null),
            explanation: exceedsLimit
              ? 'The planned branch already exceeds Azure’s six management-group levels below the root.'
              : rooted
                ? 'The management group is within the documented depth limit.'
                : 'The branch is unplaced, so its final depth is unknown.',
            references: [ref('component', node.id, node.name)],
            facts: [
              { label: 'Modelled levels below the root', value: String(depth) },
              { label: 'Tenant root reached', value: rooted ? 'Yes' : 'No' },
              {
                label: 'Azure limit',
                value: maxManagementGroupDepth + ' management-group levels',
              },
            ],
          };
        }),
  },
  {
    id: 'completeness.business-outcome',
    title: 'Agree an engagement outcome',
    classification: 'completeness',
    severity: 'medium',
    applicability: 'Each engagement.',
    guidance:
      'Record a business outcome in Engagement and mark it agreed when the owner confirms it.',
    evaluate: (input) => {
      const outcomes = input.requirements.filter(
        (record) =>
          record.category === 'business' && record.status === 'agreed',
      );
      return [
        {
          subject: 'project',
          state: stateOf(outcomes.length === 0),
          explanation: outcomes.length
            ? 'The engagement has an agreed business outcome.'
            : 'No agreed business outcome is recorded.',
          references: outcomes.length
            ? outcomes.map((item) =>
                ref('requirement', item.id, item.statement),
              )
            : [ref('project', input.projectId, 'Engagement requirements')],
          facts: [{ label: 'Agreed outcomes', value: String(outcomes.length) }],
        },
      ];
    },
  },
  {
    id: 'completeness.assessment-coverage',
    title: 'Complete current-state coverage',
    classification: 'completeness',
    severity: 'information',
    applicability: 'Each landing-zone area with applicable questions.',
    guidance:
      'Record answers for unassessed items. Where evidence is unavailable, use Unknown and document what still needs checking.',
    evaluate: (input) =>
      assessmentAreas.map((area) => {
        const items = input.items.filter((item) => item.areaId === area.id);
        const missing = items.filter(
          (item) => !item.response || item.response.state === 'notAssessed',
        );
        const unknown = items.filter(
          (item) => item.response?.state === 'unknown',
        );
        return {
          subject: area.id,
          area: area.id,
          state: stateOf(
            missing.length > 0 ? true : unknown.length > 0 ? null : false,
          ),
          explanation: missing.length
            ? 'Some applicable questions have no recorded assessment.'
            : unknown.length
              ? 'The questions were considered, but some answers remain unknown.'
              : 'There are no unassessed or unknown questions in this area.',
          references: [
            areaReference(area.id, area.title),
            ...[...missing, ...unknown].flatMap(itemReferences),
          ],
          facts: [
            { label: 'Not assessed', value: String(missing.length) },
            { label: 'Unknown', value: String(unknown.length) },
          ],
        };
      }),
  },
  {
    id: 'completeness.subscription-ownership',
    title: 'Assign a target subscription owner and purpose',
    classification: 'completeness',
    severity: 'low',
    area: 'organisation',
    applicability: 'Subscriptions in the proposed hierarchy.',
    guidance:
      'Assign an owner and designate the intended subscription purpose in Target state.',
    evaluate: (input) =>
      input.nodes
        .filter(({ kind }) => kind === 'subscription')
        .map((node) => {
          const missingPurpose =
            node.subscriptionRole === null ||
            node.subscriptionRole === 'undecided';
          const missingOwner = !node.owner.trim();
          return {
            subject: node.id,
            state: stateOf(missingOwner || missingPurpose),
            explanation:
              missingOwner || missingPurpose
                ? 'The proposed subscription still has ownership or purpose to confirm.'
                : 'The proposed subscription has an owner and purpose.',
            references: [ref('component', node.id, node.name)],
            facts: [
              { label: 'Owner', value: node.owner || 'Undecided' },
              { label: 'Purpose', value: node.subscriptionRole ?? 'Undecided' },
            ],
          };
        }),
  },
  {
    id: 'completeness.must-requirement',
    title: 'Trace a must-have requirement to a decision',
    classification: 'completeness',
    severity: 'medium',
    applicability: 'Engagement requirements marked Must and still in scope.',
    guidance:
      'Link the requirement to an active target decision and record the proposed response.',
    evaluate: (input) =>
      input.requirements
        .filter(
          ({ priority, status }) =>
            priority === 'must' && status !== 'deferred',
        )
        .map((requirement) => {
          const linked = input.activeDecisions.filter((item) =>
            item.requirementIds.includes(requirement.id),
          );
          return {
            subject: requirement.id,
            state: stateOf(linked.length === 0),
            explanation: linked.length
              ? 'An active target decision addresses this requirement.'
              : 'No active target decision is linked to this requirement.',
            references: [
              ref('requirement', requirement.id, requirement.statement),
              ...linked.map((item) => ref('decision', item.id, item.statement)),
            ],
            facts: [{ label: 'Decision links', value: String(linked.length) }],
          };
        }),
  },
  {
    id: 'completeness.current-evidence',
    title: 'Support current-state observations',
    classification: 'completeness',
    severity: 'low',
    applicability:
      'Assessment answers that claim implementation, partial implementation, or absence.',
    guidance:
      'Link evidence or add a supporting note and record its strength. Resolve any disputed observation before using it to confirm a gap.',
    evaluate: (input) =>
      input.items.flatMap((item) => {
        const answer = item.response;
        if (
          !answer ||
          !['implemented', 'partial', 'notImplemented'].includes(answer.state)
        )
          return [];
        const supported = hasSupport(answer);
        return [
          {
            subject: item.id,
            area: item.areaId,
            state: stateOf(supported ? false : null),
            explanation: supported
              ? 'The answer has stated support.'
              : 'There is insufficient or disputed support for the saved claim.',
            references: itemReferences(item),
            facts: [
              {
                label: 'Recorded state',
                value: assessmentStates[answer.state],
              },
              { label: 'Evidence strength', value: answer.evidenceStrength },
            ],
          },
        ];
      }),
  },
  {
    id: 'consistency.subscription-placement',
    title: 'Check component placement against the subscription purpose',
    classification: 'consistency',
    severity: 'medium',
    area: 'organisation',
    applicability:
      'Shared platform capabilities and workload landing zones in the target.',
    guidance:
      'Confirm the subscription purpose and move the component or adjust the documented purpose if appropriate.',
    evaluate: (input) =>
      input.nodes
        .filter(
          ({ kind }) =>
            kind === 'workloadLandingZone' || kind === 'platformCapability',
        )
        .map((node) => {
          const parent = input.nodeById.get(input.parents.get(node.id) ?? '');
          const expected =
            node.kind === 'workloadLandingZone' ? 'workload' : 'platform';
          const actual = parent?.subscriptionRole;
          const mismatch =
            !actual || actual === 'undecided' ? null : actual !== expected;
          return {
            subject: node.id,
            state: stateOf(mismatch),
            explanation:
              mismatch === null
                ? 'The subscription purpose is still undefined for this component.'
                : mismatch
                  ? 'The component type conflicts with the declared purpose of its parent subscription in this design.'
                  : 'The component type agrees with the declared subscription purpose.',
            references: [
              ref('component', node.id, node.name),
              ...(parent ? [ref('component', parent.id, parent.name)] : []),
            ],
            facts: [
              { label: 'Component purpose', value: expected },
              {
                label: 'Parent subscription purpose',
                value: actual ?? 'Unknown',
              },
            ],
          };
        }),
  },
  {
    id: 'advisory.shared-capability-owner',
    title: 'Assign an operating owner to shared capabilities',
    classification: 'recommendation',
    severity: 'medium',
    area: 'management',
    applicability: 'Shared platform capabilities that support workload teams.',
    guidance:
      'Name the team responsible for operating the shared capability. Record a scoped exception and its residual risk when applicable.',
    sources: [landingZones],
    evaluate: (input) =>
      input.nodes
        .filter(({ kind }) => kind === 'platformCapability')
        .map((node) => {
          const missingOwner = !node.owner.trim();
          const linkedException = input.reviews.get(
            'rule:advisory.shared-capability-owner:' + node.id,
          )?.exceptionId;
          const exceptions = missingOwner
            ? input.approvedExceptions.filter(
                ({ id, scopeNodeIds }) =>
                  id === linkedException && scopeNodeIds.includes(node.id),
              )
            : [];
          return {
            subject: node.id,
            state: stateOf(missingOwner),
            explanation: missingOwner
              ? 'The shared capability has no recorded operating owner.'
              : 'A shared capability operating owner is recorded.',
            references: [
              ref('component', node.id, node.name),
              ...exceptions.map((item) =>
                ref('exception', item.id, item.title),
              ),
            ],
            facts: [
              { label: 'Operating owner', value: node.owner || 'Unassigned' },
            ],
            exceptionIds: exceptions.map(({ id }) => id),
          };
        }),
  },
  {
    id: 'completeness.exception-review',
    title: 'Review approved design exceptions',
    classification: 'completeness',
    severity: 'medium',
    applicability:
      'Approved exceptions on or after their recorded approval date.',
    guidance:
      'Review the residual risk and update the decision, review date, or exception status.',
    evaluate: (input) =>
      input.exceptions
        .filter(
          (item) =>
            item.status === 'approved' &&
            item.approvedOn &&
            item.approvedOn <= input.evaluatedOn,
        )
        .map((item) => {
          const due = item.reviewOn <= input.evaluatedOn;
          return {
            subject: item.id,
            state: stateOf(due),
            explanation: due
              ? 'The approved exception has reached its review date.'
              : 'The approved exception is still within its review window.',
            references: [ref('exception', item.id, item.title)],
            facts: [
              { label: 'Review date', value: item.reviewOn },
              { label: 'Evaluation date', value: input.evaluatedOn },
            ],
          };
        }),
  },
];

export function evaluateRules(input: ProjectFacts): RuleResult[] {
  return rules.flatMap((rule) =>
    rule.evaluate(input).map((row) => ({
      key: 'rule:' + rule.id + ':' + row.subject,
      ruleId: rule.id,
      ruleVersion: '1',
      rulesetVersion: RULESET_VERSION,
      evaluatedOn: input.evaluatedOn,
      title: rule.title,
      classification: rule.classification,
      severity: rule.severity,
      state: row.state,
      area: row.area ?? rule.area ?? null,
      applicability: rule.applicability,
      explanation: row.explanation,
      guidance: rule.guidance,
      facts: row.facts,
      references: row.references,
      sources: rule.sources ?? [],
      exceptionIds: row.exceptionIds ?? [],
    })),
  );
}
