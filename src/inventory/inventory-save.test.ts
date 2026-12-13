import { describe, expect, it, vi } from 'vitest';
import northwind from '../../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import { fictionalProject } from '../assessment/fictional-project';
import { copyProject, type Project } from '../projects/project';
import {
  MAX_PROJECT_BYTES,
  readProjectFile,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import {
  ProjectStorageError,
  type ProjectRepository,
  type SavedProject,
} from '../projects/project-repository';
import { placeComponent } from '../target/target';
import {
  previewProjectInventory,
  saveInventoryEvidence,
} from './inventory-save';
import { readInventorySummary } from './inventory-summary';

async function read(value: unknown = northwind) {
  return readInventorySummary(new Blob([JSON.stringify(value)]));
}

function setup(project = fictionalProject()) {
  const { nodes } = project.currentState.topology;
  const root = nodes.find(({ kind }) => kind === 'tenant')!;
  const group = nodes.find(({ kind }) => kind === 'managementGroup')!;
  const orders = nodes.find(({ kind }) => kind === 'subscription')!;
  let current: SavedProject = { project, revision: 1 };
  const update = vi.fn<ProjectRepository['update']>(
    async (id, revision, change) => {
      if (id !== current.project.metadata.id || revision !== current.revision) {
        throw new ProjectStorageError('This project changed in another tab.');
      }
      const changed = change(structuredClone(current.project));
      if (changed === undefined) return current;
      const next = validateProject(changed);
      serializeProject(next);
      current = { project: next, revision: revision + 1 };
      return current;
    },
  );
  return {
    project,
    root,
    group,
    orders,
    repository: { update },
    get saved() {
      return current;
    },
  };
}

const ordersKey = 'shared-orders-and-test';
const sandboxKey = 'training-sandbox';
const unmatched = { itemKey: sandboxKey, currentId: null };
const onlyScope = (project: Project) => project.inventoryEvidence[0]!;

describe('inventory evidence persistence', () => {
  it('saves selected Northwind evidence and its binding in one revision-checked update', async () => {
    const store = setup();
    const summary = await read();
    const original = structuredClone(store.project);
    const saved = await saveInventoryEvidence(
      store.saved,
      summary,
      store.root.id,
      [{ itemKey: ordersKey, currentId: store.orders.id }, unmatched],
      store.repository,
    );

    expect(store.repository.update).toHaveBeenCalledExactlyOnceWith(
      original.metadata.id,
      1,
      expect.any(Function),
    );
    expect(saved.revision).toBe(2);
    expect(saved.project.inventoryEvidence).toEqual([
      {
        sourceKey: northwind.source.key,
        scopeKey: northwind.scope.key,
        rootId: store.root.id,
        snapshots: [
          {
            snapshotKey: northwind.snapshotKey,
            digest: expect.stringMatching(/^[a-f0-9]{64}$/),
            schemaVersion: northwind.schemaVersion,
            sourceKind: northwind.source.kind,
            sourceLabel: northwind.source.label,
            capturedAt: northwind.source.capturedAt,
            scopeRootName: northwind.scope.rootName,
          },
        ],
        observations: [
          {
            ...summary.items.find(({ key }) => key === ordersKey),
            snapshotKey: northwind.snapshotKey,
            currentId: store.orders.id,
          },
          {
            ...summary.items.find(({ key }) => key === sandboxKey),
            snapshotKey: northwind.snapshotKey,
            currentId: null,
          },
        ],
      },
    ]);
    expect(saved.project.currentState).toEqual(original.currentState);
    expect(saved.project.targetState).toEqual(original.targetState);
    expect(saved.project.architecture).toEqual(original.architecture);
    expect(saved.project.analysis).toEqual(original.analysis);
    expect(store.project).toEqual(original);
    expect(serializeProject(saved.project)).not.toContain('shared-services-a');
  });

  it('round-trips provenance and remaps component references for an imported or duplicated copy', async () => {
    const store = setup();
    const summary = await read();
    const { project } = await saveInventoryEvidence(
      store.saved,
      summary,
      store.root.id,
      [{ itemKey: ordersKey, currentId: store.orders.id }, unmatched],
      store.repository,
    );
    const imported = await readProjectFile(
      new Blob([serializeProject(project)]),
    );
    expect(imported.migratedFrom).toBeUndefined();
    expect(imported.project).toEqual(project);
    const restored = onlyScope(imported.project);

    for (const duplicate of [false, true]) {
      const copy = validateProject(copyProject(imported.project, duplicate));
      const copiedScope = onlyScope(copy);
      const copiedRoot = copy.currentState.topology.nodes.find(
        ({ kind }) => kind === 'tenant',
      )!;
      const copiedOrders = copy.currentState.topology.nodes.find(
        ({ kind }) => kind === 'subscription',
      )!;
      expect(copiedRoot.id).not.toBe(store.root.id);
      expect(copiedOrders.id).not.toBe(store.orders.id);
      expect(copiedScope).toEqual({
        ...restored,
        rootId: copiedRoot.id,
        observations: restored.observations.map((entry) => ({
          ...entry,
          currentId: entry.currentId === null ? null : copiedOrders.id,
        })),
      });
      const preview = previewProjectInventory(copy, summary, copiedRoot.id);
      expect(
        preview.items.find(({ item }) => item.key === ordersKey)?.match,
      ).toMatchObject({
        status: 'confirmed',
        component: { id: copiedOrders.id },
      });
    }
  });

  it('keeps removed component links stale and uses fresh local IDs when copying', async () => {
    const store = setup();
    const summary = await read();
    const { project } = await saveInventoryEvidence(
      store.saved,
      summary,
      store.root.id,
      [{ itemKey: ordersKey, currentId: store.orders.id }],
      store.repository,
    );
    const topology = project.currentState.topology;
    topology.nodes = topology.nodes.filter(({ id }) => id !== store.orders.id);
    topology.relationships = topology.relationships.filter(
      ({ parentId, childId }) =>
        parentId !== store.orders.id && childId !== store.orders.id,
    );
    project.architecture.mappings = project.architecture.mappings.filter(
      ({ currentId }) => currentId !== store.orders.id,
    );
    const { project: reopened } = await readProjectFile(
      new Blob([serializeProject(project)]),
    );
    expect(onlyScope(reopened).observations[0]?.currentId).toBe(
      store.orders.id,
    );
    const copy = validateProject(copyProject(reopened));
    const copiedScope = onlyScope(copy);
    const copiedId = copiedScope.observations[0]?.currentId;
    expect(copiedId).toEqual(expect.any(String));
    expect(copiedId).not.toBe(store.orders.id);
    const preview = previewProjectInventory(copy, summary, copiedScope.rootId);
    expect(
      preview.items.find(({ item }) => item.key === ordersKey)?.match,
    ).toEqual({
      status: 'stale-link',
      previousCurrentIds: [copiedId],
    });
  });

  it('deduplicates repeated selections and accepts new picks from the same reordered capture', async () => {
    const store = setup();
    const first = await saveInventoryEvidence(
      store.saved,
      await read(),
      store.root.id,
      [unmatched],
      store.repository,
    );
    const reordered = {
      ...northwind,
      items: [...northwind.items]
        .reverse()
        .map(({ name, parentKey, kind, key }) => ({
          name,
          parentKey,
          kind,
          key,
        })),
    };
    const summary = await readInventorySummary(
      new Blob([JSON.stringify(reordered, null, 4)]),
    );
    const second = await saveInventoryEvidence(
      first,
      summary,
      store.root.id,
      [unmatched, { itemKey: ordersKey, currentId: store.orders.id }],
      store.repository,
    );
    const retry = await saveInventoryEvidence(
      second,
      await read(),
      store.root.id,
      [unmatched],
      store.repository,
    );
    expect(retry).toBe(second);
    expect(retry.revision).toBe(second.revision);
    expect(onlyScope(retry.project).snapshots).toEqual(
      onlyScope(first.project).snapshots,
    );
    expect(onlyScope(retry.project).observations.map(({ key }) => key)).toEqual(
      [sandboxKey, ordersKey],
    );
    expect(retry.project.metadata.updatedAt).toBe(
      second.project.metadata.updatedAt,
    );
  });

  it.each(['source label', 'unselected observation'] as const)(
    'rejects replaying a snapshot key after changing its %s',
    async (changed) => {
      const store = setup();
      const saved = await saveInventoryEvidence(
        store.saved,
        await read(),
        store.root.id,
        [unmatched],
        store.repository,
      );
      const modified =
        changed === 'source label'
          ? {
              ...northwind,
              source: { ...northwind.source, label: 'Northwind workshop copy' },
            }
          : {
              ...northwind,
              items: northwind.items.map((item) =>
                item.key === ordersKey
                  ? { ...item, name: 'Renamed orders' }
                  : item,
              ),
            };
      await expect(
        saveInventoryEvidence(
          saved,
          await read(modified),
          store.root.id,
          [unmatched],
          store.repository,
        ),
      ).rejects.toMatchObject({ code: 'changed-snapshot' });
      expect(store.saved).toBe(saved);
    },
  );

  it('preserves earlier links while applying a later explicitly confirmed replacement', async () => {
    const store = setup();
    const first = await saveInventoryEvidence(
      store.saved,
      await read(),
      store.root.id,
      [{ itemKey: ordersKey, currentId: store.orders.id }],
      store.repository,
    );
    const replacement = {
      ...store.orders,
      id: crypto.randomUUID(),
      name: 'Replacement orders record',
    };
    const edited = await store.repository.update(
      first.project.metadata.id,
      first.revision,
      (project) => {
        project.currentState.topology = placeComponent(
          project.currentState.topology,
          replacement,
          store.group.id,
        );
        return project;
      },
    );
    const summary = await read({
      ...northwind,
      snapshotKey: 'northwind-review-capture',
    });
    const updated = await saveInventoryEvidence(
      edited,
      summary,
      store.root.id,
      [{ itemKey: ordersKey, currentId: replacement.id }],
      store.repository,
    );
    expect(
      onlyScope(updated.project).observations.map(({ currentId }) => currentId),
    ).toEqual([store.orders.id, replacement.id]);
    expect(
      previewProjectInventory(
        updated.project,
        summary,
        store.root.id,
      ).items.find(({ item }) => item.key === ordersKey)?.match,
    ).toMatchObject({ status: 'confirmed', component: { id: replacement.id } });
  });

  it('leaves a cancelled or stale review without a partial binding or observations', async () => {
    const store = setup();
    const summary = await read();
    const review = store.saved;
    expect(
      await saveInventoryEvidence(
        review,
        summary,
        store.root.id,
        [],
        store.repository,
      ),
    ).toBe(review);
    expect(store.repository.update).not.toHaveBeenCalled();
    await store.repository.update(
      review.project.metadata.id,
      review.revision,
      (project) => project,
    );
    const newer = store.saved;
    await expect(
      saveInventoryEvidence(
        review,
        summary,
        store.root.id,
        [unmatched],
        store.repository,
      ),
    ).rejects.toThrow('changed in another tab');
    expect(store.saved).toBe(newer);
    expect(newer.project.inventoryEvidence).toEqual([]);
  });

  it('rejects a mixed batch with a link outside the bound root', async () => {
    const store = setup();
    const before = store.saved;
    await expect(
      saveInventoryEvidence(
        before,
        await read(),
        store.group.id,
        [unmatched, { itemKey: ordersKey, currentId: store.orders.id }],
        store.repository,
      ),
    ).rejects.toMatchObject({ code: 'invalid-evidence-link' });
    expect(store.saved).toBe(before);
    expect(before.project.inventoryEvidence).toEqual([]);
  });

  it('rejects two accepted items competing for the same current component', async () => {
    const store = setup();
    const before = store.saved;
    await expect(
      saveInventoryEvidence(
        before,
        await read(),
        store.root.id,
        [
          { itemKey: ordersKey, currentId: store.orders.id },
          { itemKey: sandboxKey, currentId: store.orders.id },
        ],
        store.repository,
      ),
    ).rejects.toThrow('only one confirmed inventory item');
    expect(store.saved).toBe(before);
  });

  it.each(['unlinked', 'stale'] as const)(
    'confirms an %s observation from the same capture',
    async (status) => {
      const store = setup();
      const summary = await read();
      const saved = await saveInventoryEvidence(
        store.saved,
        summary,
        store.root.id,
        [
          {
            itemKey: ordersKey,
            currentId: status === 'unlinked' ? null : store.orders.id,
          },
        ],
        store.repository,
      );
      const original = onlyScope(saved.project);
      let review = saved;
      let currentId = store.orders.id;
      if (status === 'stale') {
        const replacement = { ...store.orders, id: crypto.randomUUID() };
        currentId = replacement.id;
        review = await store.repository.update(
          saved.project.metadata.id,
          saved.revision,
          (project) => {
            const unplaced = placeComponent(
              project.currentState.topology,
              store.orders,
              '',
            );
            project.currentState.topology = placeComponent(
              unplaced,
              replacement,
              store.group.id,
            );
            return project;
          },
        );
        expect(
          previewProjectInventory(
            review.project,
            summary,
            store.root.id,
          ).items.find(({ item }) => item.key === ordersKey)?.match.status,
        ).toBe('stale-link');
      }

      const confirmed = await saveInventoryEvidence(
        review,
        summary,
        store.root.id,
        [{ itemKey: ordersKey, currentId }],
        store.repository,
      );
      expect(confirmed.revision).toBe(review.revision + 1);
      expect(onlyScope(confirmed.project)).toEqual({
        ...original,
        observations: [{ ...original.observations[0], currentId }],
      });
      expect(
        previewProjectInventory(
          confirmed.project,
          summary,
          store.root.id,
        ).items.find(({ item }) => item.key === ordersKey)?.match,
      ).toMatchObject({ status: 'confirmed', component: { id: currentId } });
    },
  );

  it('rejects selecting another root or replacing a live link from the same capture', async () => {
    const project = fictionalProject();
    const { topology } = project.currentState;
    const root = topology.nodes.find(({ kind }) => kind === 'tenant')!;
    const orders = topology.nodes.find(({ kind }) => kind === 'subscription')!;
    const alternative = {
      ...orders,
      id: crypto.randomUUID(),
      name: 'Training replacement',
    };
    project.currentState.topology = placeComponent(
      topology,
      alternative,
      root.id,
    );
    const store = setup(project);
    const summary = await read();
    const selection = [{ itemKey: ordersKey, currentId: store.orders.id }];
    const saved = await saveInventoryEvidence(
      store.saved,
      summary,
      store.root.id,
      selection,
      store.repository,
    );
    await expect(
      saveInventoryEvidence(
        saved,
        summary,
        store.group.id,
        selection,
        store.repository,
      ),
    ).rejects.toMatchObject({ code: 'different-bound-root' });
    await expect(
      saveInventoryEvidence(
        saved,
        summary,
        store.root.id,
        [{ itemKey: ordersKey, currentId: alternative.id }],
        store.repository,
      ),
    ).rejects.toMatchObject({ code: 'different-accepted-link' });
    expect(store.saved).toBe(saved);
  });

  it.each(['snapshot provenance', 'unselected saved observation'] as const)(
    'rejects a replay when restored %s disagrees with the capture',
    async (field) => {
      const store = setup();
      const summary = await read();
      const accepted = await saveInventoryEvidence(
        store.saved,
        summary,
        store.root.id,
        [unmatched, { itemKey: ordersKey, currentId: null }],
        store.repository,
      );
      const original = onlyScope(accepted.project);
      const restored = structuredClone(accepted.project);
      const scope = onlyScope(restored);
      if (field === 'snapshot provenance') {
        scope.snapshots[0]!.sourceLabel = 'Northwind workshop backup label';
      } else {
        scope.observations[1] = {
          ...scope.observations[1]!,
          name: 'Northwind workshop item',
        };
      }
      const imported = await readProjectFile(
        new Blob([serializeProject(restored)]),
      );
      const copied = setup(copyProject(imported.project));
      const savedCopy = copied.saved;
      expect(onlyScope(savedCopy.project).snapshots[0]?.digest).toBe(
        original.snapshots[0]?.digest,
      );

      await expect(
        saveInventoryEvidence(
          savedCopy,
          summary,
          copied.root.id,
          [unmatched],
          copied.repository,
        ),
      ).rejects.toMatchObject({ code: 'inconsistent-snapshot' });
      expect(copied.saved).toBe(savedCopy);
      expect(copied.saved.revision).toBe(1);
    },
  );
});

describe('inventory evidence in portable projects', () => {
  it('migrates a v1alpha6 backup without changing existing authored records', async () => {
    const { inventoryEvidence, ...project } = fictionalProject();
    const legacy = {
      ...project,
      schema: 'urn:msp-azure-blueprint:project:v1alpha6',
      schemaVersion: 'v1alpha6',
      provenance: { ...project.provenance, schemaVersion: 'v1alpha6' },
    };
    const { project: migrated, migratedFrom } = await readProjectFile(
      new Blob([JSON.stringify(legacy)]),
    );
    expect(migratedFrom).toBe('v1alpha6');
    expect(migrated).toEqual({ ...project, inventoryEvidence });
    await expect(
      readProjectFile(
        new Blob([JSON.stringify({ ...legacy, inventoryEvidence })]),
      ),
    ).rejects.toThrow('v1alpha6 schema');
  });

  it('can export and round-trip a v1alpha6 backup just below the byte limit', async () => {
    const { inventoryEvidence, ...project } = fictionalProject();
    const actions: Project['remediation']['actions'] = Array.from(
      { length: 300 },
      (_, index) => ({
        id: crypto.randomUUID(),
        title: 'Fictional remediation action ' + index,
        outcome: 'F'.repeat(1900),
        kind: 'implementation',
        findingIds: [],
        requirementIds: [],
        acceptanceCriteria: '',
        owner: '',
        priorityOverride: null,
        effort: 'unestimated',
        dependencyIds: [],
        prerequisites: '',
        phase: '',
        status: 'planned',
        notes: '',
      }),
    );
    const legacy = {
      ...project,
      schema: 'urn:msp-azure-blueprint:project:v1alpha6',
      schemaVersion: 'v1alpha6',
      provenance: { ...project.provenance, schemaVersion: 'v1alpha6' },
      remediation: { actions },
    };
    const formatted = () => JSON.stringify(legacy, null, 2) + '\n';
    let remaining = MAX_PROJECT_BYTES - 5 - new Blob([formatted()]).size;
    for (const action of actions) {
      if (remaining <= 0) break;
      const length = Math.min(remaining, 2000);
      action.notes = 'F'.repeat(length);
      remaining -= length;
    }

    const backup = new Blob([formatted()]);
    expect(backup.size).toBe(MAX_PROJECT_BYTES - 5);
    const { project: migrated, migratedFrom } = await readProjectFile(backup);
    expect(migratedFrom).toBe('v1alpha6');
    expect(migrated.inventoryEvidence).toEqual(inventoryEvidence);
    expect(migrated.remediation.actions).toEqual(actions);
    expect(
      new Blob([JSON.stringify(migrated, null, 2) + '\n']).size,
    ).toBeGreaterThan(MAX_PROJECT_BYTES);

    for (const saved of [migrated, copyProject(migrated)]) {
      const exported = new Blob([serializeProject(saved)]);
      expect(exported.size).toBeLessThanOrEqual(MAX_PROJECT_BYTES);
      const roundTrip = await readProjectFile(exported);
      expect(roundTrip.project).toEqual(saved);
    }
    for (const action of migrated.remediation.actions) {
      action.notes = 'F'.repeat(2000);
    }
    expect(() => serializeProject(migrated)).toThrow('exceeds 1 MiB');
  });

  it.each([
    'duplicate binding',
    'missing snapshot',
    'restricted label',
    'duplicate observation',
    'cycle',
  ] as const)('rejects a portable project with %s', async (problem) => {
    const store = setup();
    const { project } = await saveInventoryEvidence(
      store.saved,
      await read(),
      store.root.id,
      [{ itemKey: 'existing-workloads', currentId: store.group.id }],
      store.repository,
    );
    const scope = onlyScope(project);
    const record = scope.observations[0]!;
    const snapshot = scope.snapshots[0]!;
    switch (problem) {
      case 'duplicate binding':
        project.inventoryEvidence.push(structuredClone(scope));
        break;
      case 'missing snapshot':
        record.snapshotKey = 'unknown-training-snapshot';
        break;
      case 'restricted label':
        snapshot.sourceLabel = 'Runbook https://northwind.example/training';
        break;
      case 'duplicate observation':
        scope.observations.push({ ...record });
        break;
      case 'cycle':
        scope.observations[0] = { ...record, parentKey: record.key };
        break;
    }
    const result = readProjectFile(new Blob([JSON.stringify(project)]));
    await expect(result).rejects.toThrow();
    await expect(result).rejects.not.toThrow(
      'https://northwind.example/training',
    );
  });
});
