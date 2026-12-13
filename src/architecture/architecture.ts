import type { TargetNode, TargetTopology } from '../target/target';

export const observationLabels = {
  unknown: 'Unconfirmed',
  reported: 'Reported',
  documented: 'Documented',
  observed: 'Manually observed',
};

export interface CurrentComponent extends TargetNode {
  observation: keyof typeof observationLabels;
  evidenceIds: string[];
}

export interface CurrentTopology extends TargetTopology {
  nodes: CurrentComponent[];
}

export const mappingLabels = {
  match: 'Match current and target',
  add: 'Plan an addition',
  retire: 'Plan a retirement',
};

export interface ArchitectureMapping {
  id: string;
  intention: keyof typeof mappingLabels;
  currentId: string | null;
  targetId: string | null;
  note: string;
}

export interface ArchitectureDesign {
  mappings: ArchitectureMapping[];
}

export function architectureIssue(
  current: CurrentTopology,
  target: TargetTopology,
  architecture: ArchitectureDesign,
  evidenceIds: ReadonlySet<string>,
): string | undefined {
  const currentById = new Map(current.nodes.map((node) => [node.id, node]));
  const targetById = new Map(target.nodes.map((node) => [node.id, node]));
  for (const node of current.nodes) {
    if (node.evidenceIds.some((id) => !evidenceIds.has(id))) {
      return 'A current architecture component refers to missing evidence. Unlink the evidence before removing it.';
    }
    if (
      ['documented', 'observed'].includes(node.observation) &&
      node.evidenceIds.length === 0
    ) {
      return 'Documented and manually observed components need a linked evidence reference.';
    }
  }

  const usedCurrent = new Set<string>();
  const usedTarget = new Set<string>();
  for (const link of architecture.mappings) {
    const before = link.currentId ? currentById.get(link.currentId) : undefined;
    const after = link.targetId ? targetById.get(link.targetId) : undefined;
    if ((link.currentId && !before) || (link.targetId && !after)) {
      return 'An architecture mapping refers to a missing component. Remove its mapping first.';
    }
    if (
      (link.intention === 'match' && (!before || !after)) ||
      (link.intention === 'add' && (!after || before)) ||
      (link.intention === 'retire' && (!before || after))
    ) {
      return 'Match a current and a target component, or choose one side for an addition or retirement.';
    }
    if (before && after && before.kind !== after.kind) {
      return 'An architecture match must link components of the same type.';
    }
    if (before) {
      if (usedCurrent.has(before.id))
        return 'A current component can only have one architecture mapping.';
      usedCurrent.add(before.id);
    }
    if (after) {
      if (usedTarget.has(after.id))
        return 'A target component can only have one architecture mapping.';
      usedTarget.add(after.id);
    }
  }
}
