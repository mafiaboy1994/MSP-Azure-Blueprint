import type { TargetNode, TargetTopology } from '../target/target';
import type {
  ArchitectureDesign,
  CurrentComponent,
  CurrentTopology,
} from './architecture';

export function orderedNodes<T extends TargetNode>(nodes: readonly T[]): T[] {
  return [...nodes].sort((a, b) => {
    const left = a.name.toLowerCase();
    const right = b.name.toLowerCase();
    return left < right
      ? -1
      : left > right
        ? 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0;
  });
}

export interface TreeRow<T extends TargetNode = TargetNode> {
  node: T;
  parent: T | undefined;
  depth: number;
  rooted: boolean;
  ancestors: string[];
  childCount: number;
}

export function hierarchyRows<T extends TargetNode>(topology: {
  nodes: T[];
  relationships: TargetTopology['relationships'];
}): TreeRow<T>[] {
  const ordered = orderedNodes(topology.nodes);
  const parents = new Map(
    topology.relationships.map((link) => [link.childId, link.parentId]),
  );
  const children = new Map<string, T[]>();
  for (const node of ordered) {
    const parent = parents.get(node.id);
    if (parent) {
      const group = children.get(parent) ?? [];
      group.push(node);
      children.set(parent, group);
    }
  }
  const rows: TreeRow<T>[] = [];
  const include = (
    node: T,
    parent: T | undefined,
    rooted: boolean,
    ancestors: string[],
  ) => {
    const descendants = children.get(node.id) ?? [];
    rows.push({
      node,
      parent,
      rooted,
      depth: ancestors.length,
      ancestors,
      childCount: descendants.length,
    });
    for (const child of descendants)
      include(child, node, rooted, [...ancestors, node.id]);
  };
  const roots = ordered.filter((node) => !parents.has(node.id));
  for (const root of roots.filter(({ kind }) => kind === 'tenant'))
    include(root, undefined, true, []);
  for (const root of roots.filter(({ kind }) => kind !== 'tenant'))
    include(root, undefined, false, []);
  return rows;
}

export const changeLabels = {
  moved: 'Planned move',
  attributes: 'Details differ',
  unchanged: 'Matches recorded details',
  needsEvidence: 'Placement needs confirmation',
  unmapped: 'Mapping needed',
  addition: 'Planned addition',
  retirement: 'Planned retirement',
};

export interface ArchitectureChange {
  key: string;
  current?: TreeRow<CurrentComponent>;
  target?: TreeRow;
  state: keyof typeof changeLabels;
  details: string[];
  note: string;
}

function knownChanges(before: CurrentComponent, after: TargetNode): string[] {
  if (before.observation === 'unknown') return [];
  const fields = [
    ['Name', before.name, after.name],
    ['Owner', before.owner, after.owner],
    [
      'Subscription purpose',
      before.subscriptionRole === 'undecided' ? null : before.subscriptionRole,
      after.subscriptionRole === 'undecided' ? null : after.subscriptionRole,
    ],
  ] as const;
  return fields.flatMap(([field, current, target]) =>
    current?.trim() && target?.trim() && current.trim() !== target.trim()
      ? [
          field +
            ' changes from ' +
            current.trim() +
            ' to ' +
            target.trim() +
            '.',
        ]
      : [],
  );
}

export function architectureChanges(
  current: CurrentTopology,
  target: TargetTopology,
  design: ArchitectureDesign,
): ArchitectureChange[] {
  const currentRows = hierarchyRows(current);
  const targetRows = hierarchyRows(target);
  const targetById = new Map(targetRows.map((row) => [row.node.id, row]));
  const currentMappings = new Map(
    design.mappings.flatMap((mapping) =>
      mapping.currentId ? [[mapping.currentId, mapping] as const] : [],
    ),
  );
  const targetMappings = new Map(
    design.mappings.flatMap((mapping) =>
      mapping.targetId ? [[mapping.targetId, mapping] as const] : [],
    ),
  );
  const rows: ArchitectureChange[] = [];

  for (const before of currentRows) {
    const mapping = currentMappings.get(before.node.id);
    if (!mapping) {
      rows.push({
        key: 'current:' + before.node.id,
        current: before,
        state: 'unmapped',
        details: [
          'Match the component to its target or record a planned retirement.',
        ],
        note: '',
      });
      continue;
    }
    if (mapping.intention === 'retire') {
      rows.push({
        key: mapping.id,
        current: before,
        state: 'retirement',
        details: [
          'The design explicitly records a retirement for this component.',
        ],
        note: mapping.note,
      });
      continue;
    }
    const after = mapping.targetId
      ? targetById.get(mapping.targetId)
      : undefined;
    if (!after) continue;

    const details = knownChanges(before.node, after.node);
    let placement: 'same' | 'moved' | 'unconfirmed' = 'same';
    if (before.node.observation === 'unknown') {
      placement = 'unconfirmed';
      details.push('Confirm the current component and its placement.');
    } else if (before.node.kind !== 'tenant') {
      if (!before.parent || before.parent.observation === 'unknown') {
        placement = 'unconfirmed';
        details.push('Confirm the current parent.');
      } else if (!after.parent) {
        placement = 'unconfirmed';
        details.push('Set the target parent.');
      } else {
        const currentParent = currentMappings.get(before.parent.id);
        const targetParent = targetMappings.get(after.parent.id);
        if (currentParent?.targetId !== after.parent.id) {
          if (currentParent || targetParent) {
            placement = 'moved';
            details.push('The component is planned under a different parent.');
          } else {
            placement = 'unconfirmed';
            details.push(
              'Match the current and target parents to confirm the placement difference.',
            );
          }
        }
      }
    }
    rows.push({
      key: mapping.id,
      current: before,
      target: after,
      state:
        placement === 'unconfirmed'
          ? 'needsEvidence'
          : placement === 'moved'
            ? 'moved'
            : details.length
              ? 'attributes'
              : 'unchanged',
      details,
      note: mapping.note,
    });
  }
  for (const after of targetRows) {
    const mapping = targetMappings.get(after.node.id);
    if (mapping?.intention === 'match') continue;
    rows.push(
      mapping
        ? {
            key: mapping.id,
            target: after,
            state: 'addition',
            details: ['The design explicitly records a planned addition.'],
            note: mapping.note,
          }
        : {
            key: 'target:' + after.node.id,
            target: after,
            state: 'unmapped',
            details: [
              'Match the target to a current component or record a planned addition.',
            ],
            note: '',
          },
    );
  }
  return rows;
}
