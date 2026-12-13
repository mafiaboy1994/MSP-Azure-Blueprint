import type { SavedProject } from '../projects/project-repository';
import type {
  InventoryEvidenceObservation,
  InventoryEvidenceScope,
  InventoryEvidenceSnapshot,
} from './inventory-evidence';
import type { InventoryScopeBinding } from './inventory-scope';

export interface InventoryCaptureReference extends InventoryScopeBinding {
  readonly projectId: string;
  readonly snapshotKey: string;
}

interface ComparisonObservation {
  readonly kind: InventoryEvidenceObservation['kind'];
  readonly name: string;
  readonly parentKey: string | null;
  readonly parentName: string | null;
}

interface InventoryComparisonRow {
  readonly itemKey: string;
  readonly baseline: ComparisonObservation | null;
  readonly followUp: ComparisonObservation | null;
  readonly status:
    | 'unchanged'
    | 'changed'
    | 'identity-conflict'
    | 'baseline-only'
    | 'follow-up-only';
  readonly changes?: readonly ('name' | 'parent')[];
}

export interface InventoryComparison {
  readonly projectId: string;
  readonly revision: number;
  readonly binding: InventoryScopeBinding;
  readonly baseline: Readonly<InventoryEvidenceSnapshot>;
  readonly followUp: Readonly<InventoryEvidenceSnapshot>;
  readonly rows: readonly InventoryComparisonRow[];
}

const comparisonErrors = {
  'different-project': 'Choose two captures from this project.',
  'different-binding': 'Choose two captures from the same inventory binding.',
  'missing-binding': 'The selected inventory binding is unavailable.',
  'missing-capture': 'A selected capture is unavailable in this binding.',
  'same-capture': 'Choose two distinct captures.',
  'invalid-order': 'The baseline must have an earlier capture time.',
};

export class InventoryComparisonError extends Error {
  constructor(readonly code: keyof typeof comparisonErrors) {
    super(comparisonErrors[code]);
  }
}

function sameBinding(
  left: InventoryScopeBinding,
  right: InventoryScopeBinding,
) {
  return (
    left.sourceKey === right.sourceKey &&
    left.scopeKey === right.scopeKey &&
    left.rootId === right.rootId
  );
}

function captureTimeKey(capturedAt: string): string {
  // The schema uses fixed-width UTC seconds and allows arbitrary fractional precision.
  const seconds = capturedAt.slice(0, 19);
  const fraction = capturedAt.slice(20, -1);
  let fractionEnd = fraction.length;
  while (fractionEnd > 0 && fraction[fractionEnd - 1] === '0') {
    fractionEnd--;
  }
  return seconds + fraction.slice(0, fractionEnd);
}

function observationsFor(scope: InventoryEvidenceScope, snapshotKey: string) {
  return new Map(
    scope.observations
      .filter((item) => item.snapshotKey === snapshotKey)
      .map((item) => [item.key, item]),
  );
}

function describeObservation(
  items: ReadonlyMap<string, InventoryEvidenceObservation>,
  itemKey: string,
  scopeRootName: string,
): ComparisonObservation | null {
  const item = items.get(itemKey);
  if (!item) return null;

  const { kind, name, parentKey } = item;
  const parentName =
    parentKey === null ? scopeRootName : (items.get(parentKey)?.name ?? null);
  return { kind, name, parentKey, parentName };
}

export function compareInventoryCaptures(
  saved: SavedProject,
  baselineRef: InventoryCaptureReference,
  followUpRef: InventoryCaptureReference,
): InventoryComparison {
  const { project, revision } = saved;
  const projectId = project.metadata.id;
  if (
    baselineRef.projectId !== projectId ||
    followUpRef.projectId !== projectId
  )
    throw new InventoryComparisonError('different-project');
  if (!sameBinding(baselineRef, followUpRef))
    throw new InventoryComparisonError('different-binding');

  const scope = project.inventoryEvidence.find((binding) =>
    sameBinding(binding, baselineRef),
  );
  if (!scope) throw new InventoryComparisonError('missing-binding');

  const baseline = scope.snapshots.find(
    ({ snapshotKey }) => snapshotKey === baselineRef.snapshotKey,
  );
  const followUp = scope.snapshots.find(
    ({ snapshotKey }) => snapshotKey === followUpRef.snapshotKey,
  );
  if (!baseline || !followUp)
    throw new InventoryComparisonError('missing-capture');
  if (baseline === followUp) throw new InventoryComparisonError('same-capture');
  if (
    captureTimeKey(baseline.capturedAt) >= captureTimeKey(followUp.capturedAt)
  )
    throw new InventoryComparisonError('invalid-order');

  const before = observationsFor(scope, baseline.snapshotKey);
  const after = observationsFor(scope, followUp.snapshotKey);
  const itemKeys = [...new Set([...before.keys(), ...after.keys()])].sort();
  const rows = itemKeys.map((itemKey): InventoryComparisonRow => {
    const left = describeObservation(before, itemKey, baseline.scopeRootName);
    const right = describeObservation(after, itemKey, followUp.scopeRootName);
    const row = { itemKey, baseline: left, followUp: right };
    if (!left) return { ...row, status: 'follow-up-only' };
    if (!right) return { ...row, status: 'baseline-only' };
    if (left.kind !== right.kind)
      return { ...row, status: 'identity-conflict' };

    const changes: ('name' | 'parent')[] = [];
    if (left.name !== right.name) changes.push('name');
    if (left.parentKey !== right.parentKey) changes.push('parent');
    return changes.length
      ? { ...row, status: 'changed', changes }
      : { ...row, status: 'unchanged' };
  });

  const { sourceKey, scopeKey, rootId } = scope;
  return {
    projectId,
    revision,
    binding: { sourceKey, scopeKey, rootId },
    baseline: { ...baseline },
    followUp: { ...followUp },
    rows,
  };
}
