import { hierarchyRows } from '../architecture/projection';
import { editProjectSection, type Project } from '../projects/project';
import {
  projectRepository,
  type ProjectRepository,
  type SavedProject,
} from '../projects/project-repository';
import {
  confirmedInventoryLinks,
  type InventoryEvidenceObservation,
  type InventoryEvidenceScope,
  type InventoryEvidenceSnapshot,
} from './inventory-evidence';
import { buildInventoryPreview } from './inventory-preview';
import { proposeInventoryScopeBinding } from './inventory-scope';
import {
  InventoryValidationError,
  type InventorySummary,
  type InventorySummaryItem,
} from './inventory-summary';

export interface InventoryAcceptance {
  readonly itemKey: string;
  readonly currentId: string | null;
}

export function previewProjectInventory(
  project: Project,
  summary: InventorySummary,
  selectedRootId: string,
) {
  return buildInventoryPreview(summary, project.currentState.topology, {
    selectedRootId,
    existingBindings: project.inventoryEvidence,
    confirmedLinks: project.inventoryEvidence.flatMap(confirmedInventoryLinks),
  });
}

async function snapshotDigest(summary: InventorySummary): Promise<string> {
  const canonical = {
    format: summary.format,
    schemaVersion: summary.schemaVersion,
    snapshotKey: summary.snapshotKey,
    scope: { key: summary.scope.key, rootName: summary.scope.rootName },
    source: {
      key: summary.source.key,
      kind: summary.source.kind,
      label: summary.source.label,
      capturedAt: summary.source.capturedAt,
    },
    items: [...summary.items]
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .map(({ key, kind, name, parentKey }) => ({
        key,
        kind,
        name,
        parentKey,
      })),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(canonical));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

async function snapshotProvenance(
  summary: InventorySummary,
): Promise<InventoryEvidenceSnapshot> {
  return {
    snapshotKey: summary.snapshotKey,
    digest: await snapshotDigest(summary),
    schemaVersion: summary.schemaVersion,
    sourceKind: summary.source.kind,
    sourceLabel: summary.source.label,
    capturedAt: summary.source.capturedAt,
    scopeRootName: summary.scope.rootName,
  };
}

function checkRecordedCapture(
  scope: InventoryEvidenceScope | undefined,
  snapshot: InventoryEvidenceSnapshot,
  items: ReadonlyMap<string, InventorySummaryItem>,
) {
  const previousSnapshot = scope?.snapshots.find(
    (entry) => entry.snapshotKey === snapshot.snapshotKey,
  );
  if (previousSnapshot && previousSnapshot.digest !== snapshot.digest) {
    throw new InventoryValidationError('changed-snapshot', '#/snapshotKey');
  }
  if (
    previousSnapshot &&
    (previousSnapshot.schemaVersion !== snapshot.schemaVersion ||
      previousSnapshot.sourceKind !== snapshot.sourceKind ||
      previousSnapshot.sourceLabel !== snapshot.sourceLabel ||
      previousSnapshot.capturedAt !== snapshot.capturedAt ||
      previousSnapshot.scopeRootName !== snapshot.scopeRootName)
  ) {
    throw new InventoryValidationError('inconsistent-snapshot', '#/source');
  }
  const recorded = new Map(
    scope?.observations
      .filter(({ snapshotKey }) => snapshotKey === snapshot.snapshotKey)
      .map((item) => [item.key, item]),
  );
  for (const observation of recorded.values()) {
    const item = items.get(observation.key);
    if (
      !item ||
      item.kind !== observation.kind ||
      item.name !== observation.name ||
      item.parentKey !== observation.parentKey
    ) {
      throw new InventoryValidationError('inconsistent-snapshot', '#/items');
    }
  }
  return { previousSnapshot, recorded };
}

export async function prepareInventoryReview(
  project: Project,
  summary: InventorySummary,
  selectedRootId: string,
) {
  const preview = previewProjectInventory(project, summary, selectedRootId);
  const scope = project.inventoryEvidence.find(
    (entry) =>
      entry.sourceKey === preview.binding.sourceKey &&
      entry.scopeKey === preview.binding.scopeKey,
  );
  if (
    scope?.snapshots.some(
      ({ snapshotKey }) => snapshotKey === summary.snapshotKey,
    )
  ) {
    checkRecordedCapture(
      scope,
      await snapshotProvenance(summary),
      new Map(summary.items.map((item) => [item.key, item])),
    );
  }
  return preview;
}

export async function saveInventoryEvidence(
  saved: SavedProject,
  summary: InventorySummary,
  selectedRootId: string,
  selections: readonly InventoryAcceptance[],
  repository: Pick<ProjectRepository, 'update'> = projectRepository,
): Promise<SavedProject> {
  if (selections.length === 0) return saved;

  const capture = structuredClone(summary);
  const items = new Map(capture.items.map((item) => [item.key, item]));
  const selectedKeys = new Set<string>();
  const selected = selections.map(({ itemKey, currentId }) => {
    const item = items.get(itemKey);
    if (!item)
      throw new InventoryValidationError('unknown-selection', '#/items');
    if (selectedKeys.has(itemKey)) {
      throw new InventoryValidationError('duplicate-selection', '#/items');
    }
    selectedKeys.add(itemKey);
    return { ...item, snapshotKey: capture.snapshotKey, currentId };
  });

  // Finish the asynchronous digest before opening the IndexedDB transaction.
  const snapshot = await snapshotProvenance(capture);

  return repository.update(
    saved.project.metadata.id,
    saved.revision,
    (project) => {
      const topology = project.currentState.topology;
      const binding = proposeInventoryScopeBinding(
        capture,
        topology,
        selectedRootId,
        project.inventoryEvidence,
      );
      const previous = project.inventoryEvidence.find(
        (scope) =>
          scope.sourceKey === binding.sourceKey &&
          scope.scopeKey === binding.scopeKey,
      );
      const snapshots = previous?.snapshots ?? [];
      const { previousSnapshot, recorded } = checkRecordedCapture(
        previous,
        snapshot,
        items,
      );

      const currentKinds = new Map(
        hierarchyRows(topology)
          .filter((row) => row.ancestors.includes(binding.rootId))
          .map(({ node }) => [node.id, node.kind]),
      );
      const changes = new Map<string, InventoryEvidenceObservation>();
      for (const observation of selected) {
        const existing = recorded.get(observation.key);
        if (existing?.currentId === observation.currentId) continue;
        if (
          existing &&
          (observation.currentId === null ||
            (existing.currentId !== null &&
              currentKinds.get(existing.currentId) === existing.kind))
        ) {
          throw new InventoryValidationError(
            'different-accepted-link',
            '#/items',
          );
        }
        if (
          observation.currentId !== null &&
          currentKinds.get(observation.currentId) !== observation.kind
        ) {
          throw new InventoryValidationError(
            'invalid-evidence-link',
            '#/items',
          );
        }
        changes.set(
          observation.key,
          existing
            ? { ...existing, currentId: observation.currentId }
            : observation,
        );
      }
      if (changes.size === 0) return undefined;

      const retained =
        previous?.observations.filter(
          ({ snapshotKey, key }) =>
            snapshotKey !== snapshot.snapshotKey || !changes.has(key),
        ) ?? [];
      const scope: InventoryEvidenceScope = {
        ...binding,
        snapshots: previousSnapshot ? snapshots : [...snapshots, snapshot],
        // Put new confirmations last so the preview uses the most recent review.
        observations: [...retained, ...changes.values()],
      };
      const scopes = previous
        ? project.inventoryEvidence.map((entry) =>
            entry === previous ? scope : entry,
          )
        : [...project.inventoryEvidence, scope];
      return editProjectSection(project, 'inventoryEvidence', scopes);
    },
  );
}
