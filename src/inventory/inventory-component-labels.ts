import type { CurrentComponent } from '../architecture/architecture';
import type { TreeRow } from '../architecture/projection';

export function inventoryComponentLabels(
  hierarchy: readonly TreeRow<CurrentComponent>[],
  choices: readonly TreeRow<CurrentComponent>[],
  name: (component: CurrentComponent) => string = (component) => component.name,
): ReadonlyMap<string, string> {
  const names = new Map(hierarchy.map(({ node }) => [node.id, node.name]));
  const labels = new Map<string, string>();
  const counts = new Map<string, number>();

  for (const { node, ancestors } of choices) {
    const path = ancestors.map((id) => names.get(id)).join(' / ');
    const label = name(node) + (path ? ' — under ' + path : '');
    labels.set(node.id, label);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const used = new Set(labels.values());
  for (const [id, label] of labels) {
    if (counts.get(label) === 1) continue;
    const reference = label + ' · Ref ' + id.slice(0, 8);
    let distinct = reference;
    for (let suffix = 2; used.has(distinct); suffix += 1) {
      distinct = reference + '-' + suffix;
    }
    labels.set(id, distinct);
    used.add(distinct);
  }

  return labels;
}
