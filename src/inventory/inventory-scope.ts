import type { CurrentTopology } from '../architecture/architecture';
import {
  InventoryValidationError,
  type InventorySummary,
} from './inventory-summary';

export interface InventoryScopeBinding {
  readonly sourceKey: string;
  readonly scopeKey: string;
  readonly rootId: string;
}

export function proposeInventoryScopeBinding(
  summary: InventorySummary,
  topology: CurrentTopology,
  selectedRootId: string,
  existingBindings: readonly InventoryScopeBinding[] = [],
): InventoryScopeBinding {
  const sourceKey = summary.source.key;
  const scopeKey = summary.scope.key;
  const matches = existingBindings.filter(
    (binding) =>
      binding.sourceKey === sourceKey && binding.scopeKey === scopeKey,
  );
  const previous = matches[0];
  const eligibleRoot = (id: string) =>
    topology.nodes.some(
      (node) =>
        node.id === id &&
        (node.kind === 'tenant' || node.kind === 'managementGroup'),
    );

  if (matches.length > 1) {
    throw new InventoryValidationError('duplicate-binding', '#/scope');
  }
  if (previous && !eligibleRoot(previous.rootId)) {
    throw new InventoryValidationError('missing-bound-root', '#/scope');
  }
  if (!eligibleRoot(selectedRootId)) {
    throw new InventoryValidationError('invalid-root', '#/scope');
  }
  if (previous && previous.rootId !== selectedRootId) {
    throw new InventoryValidationError('different-bound-root', '#/scope');
  }

  return { sourceKey, scopeKey, rootId: selectedRootId };
}
