import type { ConfirmedInventoryLink } from './inventory-preview';
import type { InventoryScopeBinding } from './inventory-scope';
import {
  assertInventoryString,
  checkInventoryRelationships,
  MAX_INVENTORY_ITEMS,
  type InventorySummary,
  type InventorySummaryItem,
} from './inventory-summary';

export function formatInventoryCaptureTime(value: string) {
  return value.replace('T', ' ').replace(/Z$/, ' UTC');
}

export interface InventoryEvidenceSnapshot {
  snapshotKey: string;
  digest: string;
  schemaVersion: InventorySummary['schemaVersion'];
  sourceKind: InventorySummary['source']['kind'];
  sourceLabel: string;
  capturedAt: string;
  scopeRootName: string;
}

export interface InventoryEvidenceObservation extends InventorySummaryItem {
  snapshotKey: string;
  currentId: string | null;
}

export interface InventoryEvidenceScope extends InventoryScopeBinding {
  rootId: string;
  snapshots: InventoryEvidenceSnapshot[];
  observations: InventoryEvidenceObservation[];
}

export function confirmedInventoryLinks(
  scope: InventoryEvidenceScope,
): ConfirmedInventoryLink[] {
  const byItem = new Map<string, string>();
  for (const { key, currentId } of scope.observations) {
    if (currentId !== null) byItem.set(key, currentId);
  }
  return Array.from(byItem, ([itemKey, currentId]) => ({
    sourceKey: scope.sourceKey,
    scopeKey: scope.scopeKey,
    rootId: scope.rootId,
    itemKey,
    currentId,
  }));
}

export function inventoryEvidenceIssue(
  scopes: readonly InventoryEvidenceScope[],
): string | undefined {
  const bindings = new Set<string>();
  for (const [index, scope] of scopes.entries()) {
    const path = '#/inventoryEvidence/' + index;
    assertInventoryString(scope.sourceKey, path + '/sourceKey');
    assertInventoryString(scope.scopeKey, path + '/scopeKey');
    const bindingKey = scope.sourceKey + ':' + scope.scopeKey;
    if (bindings.has(bindingKey))
      return 'An inventory source and scope must have one binding.';
    bindings.add(bindingKey);

    const observations = new Map<string, InventoryEvidenceObservation[]>();
    for (const [snapshotIndex, snapshot] of scope.snapshots.entries()) {
      const snapshotPath = path + '/snapshots/' + snapshotIndex;
      assertInventoryString(
        snapshot.snapshotKey,
        snapshotPath + '/snapshotKey',
      );
      assertInventoryString(
        snapshot.sourceLabel,
        snapshotPath + '/sourceLabel',
      );
      assertInventoryString(
        snapshot.scopeRootName,
        snapshotPath + '/scopeRootName',
      );
      if (observations.has(snapshot.snapshotKey)) {
        return 'An inventory snapshot key must be unique within its scope.';
      }
      observations.set(snapshot.snapshotKey, []);
    }
    for (const [
      observationIndex,
      observation,
    ] of scope.observations.entries()) {
      const observationPath = path + '/observations/' + observationIndex;
      assertInventoryString(observation.key, observationPath + '/key');
      assertInventoryString(observation.name, observationPath + '/name');
      if (observation.parentKey !== null) {
        assertInventoryString(
          observation.parentKey,
          observationPath + '/parentKey',
        );
      }
      const entries = observations.get(observation.snapshotKey);
      if (!entries)
        return 'An inventory observation refers to a missing snapshot.';
      entries.push(observation);
    }
    for (const entries of observations.values()) {
      if (entries.length === 0 || entries.length > MAX_INVENTORY_ITEMS) {
        return 'An inventory snapshot must contain between one and 240 accepted observations.';
      }
      checkInventoryRelationships(entries, { allowUnselectedParents: true });
    }

    const currentIds = confirmedInventoryLinks(scope).map(
      ({ currentId }) => currentId,
    );
    if (new Set(currentIds).size !== currentIds.length) {
      return 'A current component can have only one confirmed inventory item in a scope.';
    }
  }
}
