import { hierarchyRows } from '../architecture/projection';
import { containsCredential } from '../plain-text';
import type { Project } from '../projects/project';
import { validateProject } from '../projects/project-file';
import type { SavedProject } from '../projects/project-repository';
import { decisionStatuses, type DesignDecision } from '../target/target';
import { actionStatuses, findingDispositions } from './planning';

export interface ImplementationPlanSelection {
  readonly actionId: string;
  readonly decisionId: string | null;
  readonly operation: 'createManagementGroup' | 'manual';
  readonly targetNodeId: string | null;
}

export class ImplementationPlanError extends Error {}

type PlanStatus = 'Included' | 'Blocked' | 'Completed';

function byId<T extends { id: string }>(items: readonly T[]) {
  return new Map(items.map((item) => [item.id, item]));
}

function recordsFor(project: Project) {
  return {
    actions: byId(project.remediation.actions),
    findings: byId(project.analysis.findings),
    decisions: byId(project.targetState.designDecisions),
    requirements: byId(project.engagement.requirements),
    target: new Map(
      hierarchyRows(project.targetState.topology).map((row) => [
        row.node.id,
        row,
      ]),
    ),
    current: new Map(
      hierarchyRows(project.currentState.topology).map((row) => [
        row.node.id,
        row,
      ]),
    ),
    mappings: new Map(
      project.architecture.mappings.map((mapping) => [
        mapping.targetId,
        mapping,
      ]),
    ),
  };
}

type PlanRecords = ReturnType<typeof recordsFor>;

function getRecord<T>(
  records: ReadonlyMap<string, T>,
  id: string,
  label: string,
): T {
  const record = records.get(id);
  if (record === undefined)
    throw new ImplementationPlanError('Unknown ' + label + ' reference.');
  return record;
}

function resolveSelection(
  records: PlanRecords,
  selection: ImplementationPlanSelection,
) {
  if (
    !selection ||
    (selection.operation !== 'manual' &&
      selection.operation !== 'createManagementGroup')
  )
    throw new ImplementationPlanError(
      'Choose a supported implementation plan operation.',
    );
  if (
    selection.operation === 'createManagementGroup' &&
    selection.targetNodeId === null
  )
    throw new ImplementationPlanError(
      'Choose a target component for the management group creation.',
    );

  const action = getRecord(
    records.actions,
    selection.actionId,
    'remediation action',
  );
  const decision =
    selection.decisionId === null
      ? undefined
      : getRecord(records.decisions, selection.decisionId, 'design decision');
  const target =
    selection.targetNodeId === null
      ? undefined
      : getRecord(records.target, selection.targetNodeId, 'target component');
  const mapping = records.mappings.get(selection.targetNodeId);
  const current =
    mapping?.intention === 'match' && mapping.currentId !== null
      ? getRecord(records.current, mapping.currentId, 'recorded component')
      : undefined;
  const findings = [...new Set(action.findingIds)]
    .sort()
    .map((id) => getRecord(records.findings, id, 'finding'));
  const requirements = [
    ...new Set([...action.requirementIds, ...(decision?.requirementIds ?? [])]),
  ]
    .sort()
    .map((id) => getRecord(records.requirements, id, 'requirement'));
  const dependencies = [...new Set(action.dependencyIds)]
    .sort()
    .map((id) => getRecord(records.actions, id, 'dependency'));
  const linkedDecisionIds = [
    ...new Set(
      findings.flatMap(({ decisionId }) =>
        decisionId === null ? [] : [decisionId],
      ),
    ),
  ].sort();
  const conflictingDecisions = decision
    ? linkedDecisionIds
        .filter((id) => id !== decision.id)
        .map((id) => getRecord(records.decisions, id, 'linked decision'))
    : [];

  return {
    action,
    decision,
    target,
    mapping,
    current,
    findings,
    requirements,
    dependencies,
    conflictingDecisions,
    operation: selection.operation,
  };
}

type PlanItem = ReturnType<typeof resolveSelection>;

function singleLine(value: string): string {
  return value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
}

function literal(value: string, fallback = 'Not recorded'): string {
  const line = singleLine(value);
  if (containsCredential(value) || containsCredential(line))
    throw new ImplementationPlanError(
      'A field selected for the implementation plan contains a restricted credential or certificate.',
    );

  // GFM can autolink email addresses after decoding character references.
  return line
    ? line
        .split(emailAddress)
        .map((part, index) =>
          index % 2 === 0 ? escapeMarkdown(part) : codeSpan(part),
        )
        .join('')
    : fallback;
}

const emailAddress =
  /(?<![a-z0-9.+_-])([a-z0-9.+_-]+@[a-z0-9_-]+(?:\.[a-z0-9_-]+)+)/gi;

function escapeMarkdown(value: string): string {
  return value
    .replace(/[\\\x60*_[\]~#|]/g, '\\$&')
    .replace(/[&<>:@]/g, (character) => '&#' + character.charCodeAt(0) + ';')
    .replace(/\bwww\./gi, (prefix) => prefix.slice(0, -1) + '&#46;');
}

function codeSpan(value: string) {
  return '\x60' + value + '\x60';
}

function labelledReference(label: string, id: string, status?: string) {
  return (
    literal(label) + ' (' + codeSpan(id) + (status ? ', ' + status : '') + ')'
  );
}

function describeDecision(decision: DesignDecision) {
  return labelledReference(
    decision.statement,
    decision.id,
    decisionStatuses[decision.status],
  );
}

function blockersFor(
  item: PlanItem,
  selected: ReadonlyMap<string, PlanItem>,
  statuses: ReadonlyMap<string, PlanStatus>,
): string[] {
  const { action, decision, target, conflictingDecisions, dependencies } = item;
  if (action.status === 'completed') return [];
  const blockers: string[] = [];
  if (action.status === 'blocked' || action.status === 'deferred')
    blockers.push('The action is recorded as ' + action.status + '.');
  if (!singleLine(action.owner)) blockers.push('Record an action owner.');
  if (!singleLine(action.acceptanceCriteria))
    blockers.push('Record acceptance criteria.');

  if (action.kind === 'implementation') {
    if (!decision) {
      blockers.push('Select an accepted decision for implementation.');
    } else {
      if (decision.status !== 'accepted')
        blockers.push(
          'The selected decision is ' +
            decision.status +
            '. An accepted decision is required for implementation.',
        );
      if (target && !decision.scopeNodeIds.includes(target.node.id))
        blockers.push(
          'The selected target is outside the recorded scope of the selected decision.',
        );
      for (const conflict of conflictingDecisions)
        blockers.push(
          'The linked finding refers to ' +
            describeDecision(conflict) +
            ', which conflicts with the selected decision ' +
            describeDecision(decision) +
            '.',
        );
    }
  }

  for (const dependency of dependencies) {
    if (dependency.status === 'completed') continue;
    if (!selected.has(dependency.id)) {
      blockers.push(
        labelledReference(dependency.title, dependency.id) +
          ' is ' +
          actionStatuses[dependency.status].toLowerCase() +
          ' and outside this plan.',
      );
    } else if (statuses.get(dependency.id) === 'Blocked') {
      blockers.push(
        labelledReference(dependency.title, dependency.id) +
          ' is blocked in this plan.',
      );
    }
  }
  return blockers;
}

function scaffoldLimitation(item: PlanItem): string | undefined {
  if (item.action.kind !== 'implementation')
    return 'Evidence-gathering actions stay manual.';
  if (item.target?.node.kind !== 'managementGroup')
    return 'Draft scaffolding is limited to new management groups.';
  if (item.mapping?.intention !== 'add' || item.mapping.currentId !== null)
    return 'Draft scaffolding requires an explicit target addition with no matching current component.';
  if (!item.target.parent)
    return 'Record the target parent before considering a draft scaffold.';
}

function renderAction(
  item: PlanItem,
  index: number,
  status: PlanStatus,
  blockers: readonly string[],
  selected: ReadonlyMap<string, PlanItem>,
): string {
  const {
    action,
    decision,
    target,
    current,
    dependencies,
    requirements,
    findings,
  } = item;
  const requestedScaffold =
    status === 'Included' && item.operation === 'createManagementGroup';
  const limitation = requestedScaffold ? scaffoldLimitation(item) : undefined;
  const delivery =
    requestedScaffold && !limitation ? 'Draft scaffold candidate' : 'Manual';
  const lines = [
    '### ' + index + '. ' + literal(action.title),
    '',
    '- **Action reference** ' + codeSpan(action.id),
    '- **Recorded status** ' + actionStatuses[action.status],
    '- **Plan status** ' + status,
    '- **Delivery path** ' + delivery,
  ];
  if (limitation) lines.push('- **Delivery path reason** ' + limitation);
  lines.push('- **Owner** ' + literal(action.owner, 'Unassigned'));
  if (target)
    lines.push(
      '- **Target** ' + labelledReference(target.node.name, target.node.id),
    );
  if (current)
    lines.push(
      '- **Recorded current parent** ' +
        (current.parent
          ? labelledReference(current.parent.name, current.parent.id)
          : 'No recorded parent'),
    );
  if (target)
    lines.push(
      '- **Target parent** ' +
        (target.parent
          ? labelledReference(target.parent.name, target.parent.id)
          : 'No target parent recorded'),
    );
  lines.push(
    '- **Decision** ' +
      (decision ? describeDecision(decision) : 'None selected'),
    '- **Requirements** ' +
      (requirements
        .map(({ statement, id }) => labelledReference(statement, id))
        .join(' · ') || 'None'),
    '- **Findings** ' +
      (findings
        .map(({ title, id, disposition }) =>
          labelledReference(title, id, findingDispositions[disposition]),
        )
        .join(' · ') || 'None'),
  );
  if (dependencies.length) {
    lines.push('- **Dependencies**');
    for (const { title, id, status: recordedStatus } of dependencies) {
      const location = selected.has(id)
        ? 'included in this plan'
        : 'outside this plan';
      lines.push(
        '  - ' +
          labelledReference(
            title,
            id,
            actionStatuses[recordedStatus] + ', ' + location,
          ),
      );
    }
  } else {
    lines.push('- **Dependencies** None');
  }
  lines.push(
    '- **Delivery checks** ' + literal(action.prerequisites, 'None recorded'),
    '- **Outcome** ' + literal(action.outcome),
    '- **Acceptance criteria** ' + literal(action.acceptanceCriteria),
  );
  if (blockers.length)
    lines.push(
      '- **Blockers**',
      ...blockers.map((blocker) => '  - ' + blocker),
    );
  return lines.join('\n');
}

export function generateImplementationPlan(
  saved: SavedProject,
  selections: readonly ImplementationPlanSelection[],
): string {
  if (!Number.isSafeInteger(saved.revision) || saved.revision < 1)
    throw new ImplementationPlanError('Choose a valid saved project revision.');
  if (!Array.isArray(selections) || selections.length === 0)
    throw new ImplementationPlanError(
      'Select at least one remediation action.',
    );

  const project = validateProject(saved.project);
  const records = recordsFor(project);
  const selected = new Map<string, PlanItem>();
  for (const selection of selections) {
    const item = resolveSelection(records, selection);
    if (selected.has(item.action.id))
      throw new ImplementationPlanError(
        'Select each remediation action only once.',
      );
    selected.set(item.action.id, item);
  }

  const orderedIds = [...selected.keys()].sort();
  const statuses = new Map<string, PlanStatus>();
  const sections = [
    [
      '# Draft implementation plan',
      '',
      '- **Project** ' + literal(project.metadata.name),
      '- **Project reference** ' + codeSpan(project.metadata.id),
      '- **Saved revision** ' + saved.revision,
      '- **Project schema** ' + codeSpan(project.schemaVersion),
      '- **Plan format** ' + codeSpan('v1alpha1'),
      '',
      '## Actions in dependency order',
    ].join('\n'),
  ];

  // The project schema caps remediation actions at 300. Walk the sorted selection
  // to select the lowest ID whose selected dependencies have already been placed.
  while (statuses.size < selected.size) {
    const id = orderedIds.find(
      (key) =>
        !statuses.has(key) &&
        getRecord(selected, key, 'selected action').dependencies.every(
          (dependency) =>
            !selected.has(dependency.id) || statuses.has(dependency.id),
        ),
    );
    if (!id)
      throw new ImplementationPlanError(
        'The selected action dependencies cannot be ordered.',
      );

    const item = getRecord(selected, id, 'selected action');
    const blockers = blockersFor(item, selected, statuses);
    const status =
      item.action.status === 'completed'
        ? 'Completed'
        : blockers.length
          ? 'Blocked'
          : 'Included';
    statuses.set(id, status);
    sections.push(
      renderAction(item, statuses.size, status, blockers, selected),
    );
  }

  return sections.join('\n\n') + '\n';
}
