import type { SavedProject } from '../projects/project-repository';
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

const resourceType = 'Microsoft.Management/managementGroups';
const resourceApiVersion = '2020-05-01';

function renderBicep(
  revision: number,
  parentParameters: Iterable<string>,
  groups: readonly {
    resource: PreviewResource;
    dependencies: readonly string[];
  }[],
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
      "@description('ID of the existing parent management group, without its resource path.')\n" +
        '@minLength(1)\n' +
        'param ' +
        parameter +
        ' string',
    );
  }
  for (const { resource } of groups) {
    blocks.push(
      '@minLength(1)\n' +
        'param ' +
        resource.groupIdParameter +
        ' string\n\n' +
        '@minLength(1)\n' +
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
): BicepPreview {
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
            formatPlanBlocker(
              blocker,
              (_label, id, status) => id + (status ? ' (' + status + ')' : ''),
            ),
          ),
        ),
      );
    } else if (
      scaffoldCandidate &&
      target &&
      (parent?.kind === 'tenant' || parent?.kind === 'managementGroup')
    ) {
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
        block(['Select one creation action for target ' + targetId + '.']),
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
            parentId +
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

  const groups = new Map<
    string,
    { resource: PreviewResource; dependencies: readonly string[] }
  >();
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
              id +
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
    groups.set(actionId, {
      resource,
      dependencies: dependencies
        .filter((id) => id !== parentActionId)
        .map((id) => groups.get(id)!.resource.symbol),
    });
    outcomes.set(actionId, { status: 'previewed', resource });
  }

  return {
    format: 'v1alpha1',
    projectId: project.metadata.id,
    savedRevision: revision,
    bicep: groups.size
      ? renderBicep(revision, externalParents.values(), [...groups.values()])
      : null,
    actions: ordered.map(({ item }) => ({
      actionId: item.action.id,
      decisionId: item.decision?.id ?? null,
      targetNodeId: item.target?.node.id ?? null,
      ...outcomes.get(item.action.id)!,
    })),
  };
}
