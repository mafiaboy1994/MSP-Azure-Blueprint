import type { SavedProject } from '../projects/project-repository';
import { maxManagementGroupDepth } from '../target/target';
import {
  formatPlanBlocker,
  projectImplementationPlan,
  type ImplementationPlanSelection,
} from './implementation-plan';

type ParentReference =
  | { readonly nodeId: string; readonly groupIdParameter: string }
  | { readonly nodeId: string; readonly resourceSymbol: string };

interface PreviewResource {
  readonly symbol: string;
  readonly groupIdParameter: string;
  readonly displayNameParameter: string;
  readonly parent: ParentReference;
}

type PreviewOutcome =
  | { readonly status: 'previewed'; readonly resource: PreviewResource }
  | {
      readonly status: 'blocked' | 'manual' | 'completed';
      readonly reasons: readonly string[];
    };

type PreviewAction = PreviewOutcome & {
  readonly actionId: string;
  readonly decisionId: string | null;
  readonly targetNodeId: string | null;
};

export interface BicepPreview {
  readonly format: 'v1alpha1';
  readonly projectId: string;
  readonly savedRevision: number;
  readonly bicep: string | null;
  readonly actions: readonly PreviewAction[];
}

interface Candidate {
  readonly actionId: string;
  readonly targetId: string;
  readonly parentId: string;
  readonly parentKind: 'tenant' | 'managementGroup';
  readonly dependencies: readonly string[];
}

interface PendingCandidate extends Candidate {
  readonly parentActionId: string | undefined;
}

interface PreviewGroup {
  readonly resource: PreviewResource;
  readonly dependencies: readonly string[];
  readonly prerequisiteIds: ReadonlySet<string>;
}

const resourceType = 'Microsoft.Management/managementGroups';
const resourceApiVersion = '2020-05-01';
const maxTemplateParameters = 256;

function groupIdParameter(name: string, description: string): string {
  return [
    "@description('" +
      description +
      ' Start with a letter or digit. Use letters, digits, hyphens, underscores, periods or parentheses. End with a character other than a period.' +
      "')",
    '@minLength(1)',
    '@maxLength(90)',
    'param ' + name + ' string',
  ].join('\n');
}

function renderBicep(
  revision: number,
  parentParameters: Iterable<string>,
  groups: readonly PreviewGroup[],
): string {
  const blocks = [
    '// Draft management group preview. Review with the implementation plan.\n' +
      '// Saved project revision ' +
      revision +
      '.\n' +
      "targetScope = 'tenant'",
  ];
  for (const parameter of parentParameters) {
    blocks.push(
      groupIdParameter(
        parameter,
        'ID of the existing parent management group, without its resource path.',
      ),
    );
  }
  for (const { resource } of groups) {
    blocks.push(
      groupIdParameter(
        resource.groupIdParameter,
        'Unused ID for the new management group.',
      ) +
        '\n\n@minLength(1)\n' +
        'param ' +
        resource.displayNameParameter +
        ' string',
    );
  }
  for (const { resource, dependencies } of groups) {
    const { parent } = resource;
    const parentId =
      'resourceSymbol' in parent
        ? parent.resourceSymbol + '.id'
        : "tenantResourceId('" +
          resourceType +
          "', " +
          parent.groupIdParameter +
          ')';
    const lines = [
      'resource ' +
        resource.symbol +
        " '" +
        resourceType +
        '@' +
        resourceApiVersion +
        "' = {",
      '  name: ' + resource.groupIdParameter,
      '  properties: {',
      '    displayName: ' + resource.displayNameParameter,
      '    details: {',
      '      parent: {',
      '        id: ' + parentId,
      '      }',
      '    }',
      '  }',
    ];
    if (dependencies.length)
      lines.push(
        '  dependsOn: [',
        ...dependencies.map((id) => '    ' + id),
        '  ]',
      );
    blocks.push([...lines, '}'].join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

function block(reasons: readonly string[]): PreviewOutcome {
  return { status: 'blocked', reasons };
}

export function generateBicepPreview(
  saved: SavedProject,
  selections: readonly ImplementationPlanSelection[],
  reviewLabel?: (id: string) => string | undefined,
): BicepPreview {
  function reviewReference(id: string, status?: string): string {
    const label = reviewLabel?.(id);
    if (label) return label + ' (' + id + (status ? ', ' + status : '') + ')';
    return id + (status ? ' (' + status + ')' : '');
  }

  const { project, revision, ordered, mappings } = projectImplementationPlan(
    saved,
    selections,
  );
  const outcomes = new Map<string, PreviewOutcome>();
  const candidates: Candidate[] = [];
  const creatorsByTarget = new Map<string, string[]>();

  for (const {
    item,
    status,
    blockers,
    scaffoldCandidate,
    limitation,
  } of ordered) {
    const { action, target } = item;
    const parent = target?.parent;
    if (status === 'Completed') {
      outcomes.set(action.id, {
        status: 'completed',
        reasons: ['The action is recorded as completed.'],
      });
    } else if (status === 'Blocked') {
      outcomes.set(
        action.id,
        block(
          blockers.map((blocker) =>
            formatPlanBlocker(blocker, (_label, id, status) =>
              reviewReference(id, status),
            ),
          ),
        ),
      );
    } else if (
      scaffoldCandidate &&
      target &&
      (parent?.kind === 'tenant' || parent?.kind === 'managementGroup')
    ) {
      // Only a tenant root or other management groups can be ancestors of this node.
      const groupDepth = target.depth + (target.rooted ? 0 : 1);
      if (groupDepth > maxManagementGroupDepth) {
        outcomes.set(
          action.id,
          block([
            'Target ' +
              reviewReference(target.node.id) +
              ' is at management-group level ' +
              groupDepth +
              '. Azure allows ' +
              maxManagementGroupDepth +
              ' levels below the tenant root.',
          ]),
        );
        continue;
      }
      candidates.push({
        actionId: action.id,
        targetId: target.node.id,
        parentId: parent.id,
        parentKind: parent.kind,
        dependencies: item.dependencies
          .filter(({ status }) => status !== 'completed')
          .map(({ id }) => id),
      });
      const creators = creatorsByTarget.get(target.node.id) ?? [];
      creators.push(action.id);
      creatorsByTarget.set(target.node.id, creators);
    } else {
      outcomes.set(action.id, {
        status: 'manual',
        reasons: [limitation ?? 'This action is planned for manual delivery.'],
      });
    }
  }

  const pending = new Map<string, PendingCandidate>();
  for (const candidate of candidates) {
    const { actionId, targetId, parentId, parentKind } = candidate;
    if (creatorsByTarget.get(targetId)!.length > 1) {
      outcomes.set(
        actionId,
        block([
          'Select one creation action for target ' +
            reviewReference(targetId) +
            '.',
        ]),
      );
      continue;
    }
    if (
      parentKind === 'tenant' ||
      mappings.get(parentId)?.intention === 'match'
    ) {
      pending.set(actionId, { ...candidate, parentActionId: undefined });
      continue;
    }
    const parentCreators = creatorsByTarget.get(parentId);
    if (parentCreators?.length !== 1) {
      outcomes.set(
        actionId,
        block([
          'Parent ' +
            reviewReference(parentId) +
            ' needs a current-to-target match or one eligible creation in this preview.',
        ]),
      );
      continue;
    }
    const [parentActionId] = parentCreators;
    pending.set(actionId, {
      ...candidate,
      parentActionId,
      dependencies: [
        ...new Set([...candidate.dependencies, ...parentCreators]),
      ],
    });
  }

  const groups = new Map<string, PreviewGroup>();
  const externalParents = new Map<string, string>();
  while (pending.size) {
    const next = [...pending.values()].find(({ dependencies }) =>
      dependencies.every((id) => outcomes.has(id)),
    );
    if (!next) {
      for (const id of pending.keys())
        outcomes.set(
          id,
          block([
            'Cannot order the preview prerequisites. Review target parents and action dependencies.',
          ]),
        );
      break;
    }
    const { actionId, parentId, parentActionId, dependencies } = next;
    pending.delete(actionId);
    const unavailable = dependencies.filter((id) => !groups.has(id));
    if (unavailable.length) {
      outcomes.set(
        actionId,
        block(
          unavailable.map(
            (id) =>
              'Prerequisite action ' +
              reviewReference(id) +
              ' must be completed or included in this Bicep preview.',
          ),
        ),
      );
      continue;
    }

    const parentGroup =
      parentActionId === undefined ? undefined : groups.get(parentActionId);
    let parent: ParentReference;
    if (parentGroup) {
      parent = {
        nodeId: parentId,
        resourceSymbol: parentGroup.resource.symbol,
      };
    } else {
      const groupIdParameter =
        externalParents.get(parentId) ??
        'parent' + (externalParents.size + 1) + 'GroupId';
      externalParents.set(parentId, groupIdParameter);
      parent = { nodeId: parentId, groupIdParameter };
    }

    const symbol = 'group' + (groups.size + 1);
    const resource = {
      symbol,
      groupIdParameter: symbol + 'Id',
      displayNameParameter: symbol + 'DisplayName',
      parent,
    };
    const indirectPrerequisites = new Set<string>();
    for (const id of dependencies) {
      for (const prerequisite of groups.get(id)!.prerequisiteIds)
        indirectPrerequisites.add(prerequisite);
    }
    groups.set(actionId, {
      resource,
      dependencies: dependencies
        .filter((id) => id !== parentActionId && !indirectPrerequisites.has(id))
        .map((id) => groups.get(id)!.resource.symbol),
      prerequisiteIds: new Set([...dependencies, ...indirectPrerequisites]),
    });
    outcomes.set(actionId, { status: 'previewed', resource });
  }

  const parameterCount = groups.size * 2 + externalParents.size;
  let bicep = null;
  if (parameterCount > maxTemplateParameters) {
    const reason =
      'This selection needs ' +
      parameterCount +
      ' parameters. Select a smaller batch within the Bicep limit of ' +
      maxTemplateParameters +
      '.';
    for (const id of groups.keys()) outcomes.set(id, block([reason]));
  } else if (groups.size) {
    bicep = renderBicep(revision, externalParents.values(), [
      ...groups.values(),
    ]);
  }
  return {
    format: 'v1alpha1',
    projectId: project.metadata.id,
    savedRevision: revision,
    bicep,
    actions: ordered.map(({ item }) => ({
      actionId: item.action.id,
      decisionId: item.decision?.id ?? null,
      targetNodeId: item.target?.node.id ?? null,
      ...outcomes.get(item.action.id)!,
    })),
  };
}
