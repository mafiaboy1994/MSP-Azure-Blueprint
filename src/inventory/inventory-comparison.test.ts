import { describe, expect, it } from 'vitest';
import northwind from '../../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import northwindFollowUp from '../../docs/fixtures/northwind-inventory-follow-up.v1.json' with { type: 'json' };
import { fictionalProject } from '../assessment/fictional-project';
import { copyProject } from '../projects/project';
import {
  readProjectFile,
  serializeProject,
  validateProject,
} from '../projects/project-file';
import type {
  ProjectRepository,
  SavedProject,
} from '../projects/project-repository';
import { compareInventoryCaptures } from './inventory-comparison';
import { saveInventoryEvidence } from './inventory-save';
import {
  readInventorySummary,
  type InventorySummary,
} from './inventory-summary';

const ordersKey = 'shared-orders-and-test';
const sandboxKey = 'training-sandbox';

async function read(value: unknown) {
  return readInventorySummary(new Blob([JSON.stringify(value)]));
}

function setup() {
  const project = fictionalProject();
  const { nodes } = project.currentState.topology;
  const root = nodes.find(({ kind }) => kind === 'tenant')!;
  const orders = nodes.find(({ kind }) => kind === 'subscription')!;
  let saved: SavedProject = { project, revision: 1 };
  const repository: Pick<ProjectRepository, 'update'> = {
    async update(id, revision, change) {
      expect(id).toBe(saved.project.metadata.id);
      expect(revision).toBe(saved.revision);
      const next = change(structuredClone(saved.project));
      if (next)
        saved = { project: validateProject(next), revision: revision + 1 };
      return saved;
    },
  };

  return {
    orders,
    root,
    get saved() {
      return saved;
    },
    reference(capture: InventorySummary) {
      return {
        projectId: project.metadata.id,
        sourceKey: capture.source.key,
        scopeKey: capture.scope.key,
        rootId: root.id,
        snapshotKey: capture.snapshotKey,
      };
    },
    save(
      capture: InventorySummary,
      keys = capture.items.map(({ key }) => key),
      ordersId: string | null = null,
    ) {
      return saveInventoryEvidence(
        saved,
        capture,
        root.id,
        keys.map((itemKey) => ({
          itemKey,
          currentId: itemKey === ordersKey ? ordersId : null,
        })),
        repository,
      );
    },
  };
}

async function saveNorthwindPair() {
  const store = setup();
  const baseline = await read(northwind);
  const followUp = await read(northwindFollowUp);
  await store.save(
    baseline,
    baseline.items.map(({ key }) => key).reverse(),
    store.orders.id,
  );
  await store.save(
    followUp,
    followUp.items
      .filter(({ key }) => key !== sandboxKey)
      .map(({ key }) => key),
    store.orders.id,
  );
  return {
    store,
    baseline,
    followUp,
    baselineRef: store.reference(baseline),
    followUpRef: store.reference(followUp),
  };
}

describe('saved inventory comparison', () => {
  it('pairs accepted Northwind observations by stable key in deterministic order', async () => {
    const { store, baselineRef, followUpRef } = await saveNorthwindPair();
    const before = structuredClone(store.saved);
    const result = compareInventoryCaptures(
      store.saved,
      baselineRef,
      followUpRef,
    );

    expect(store.saved).toEqual(before);
    expect(result).toMatchObject({
      projectId: before.project.metadata.id,
      revision: before.revision,
      binding: {
        sourceKey: northwind.source.key,
        scopeKey: northwind.scope.key,
        rootId: store.root.id,
      },
      baseline: {
        snapshotKey: northwind.snapshotKey,
        capturedAt: northwind.source.capturedAt,
      },
      followUp: {
        snapshotKey: northwindFollowUp.snapshotKey,
        capturedAt: northwindFollowUp.source.capturedAt,
      },
    });
    expect(
      result.rows.map(({ itemKey, status, changes }) => [
        itemKey,
        status,
        changes,
      ]),
    ).toEqual([
      ['existing-workloads', 'unchanged', undefined],
      [ordersKey, 'changed', ['name']],
      ['shared-services-a', 'changed', ['parent']],
      ['shared-services-b', 'unchanged', undefined],
      [sandboxKey, 'baseline-only', undefined],
      ['training-validation', 'follow-up-only', undefined],
    ]);
    expect(result.rows[1]).toMatchObject({
      baseline: {
        name: 'Shared orders and test',
        parentKey: 'existing-workloads',
      },
      followUp: {
        name: 'Shared orders and staging',
        parentKey: 'existing-workloads',
      },
    });
    expect(result.rows[2]).toMatchObject({
      baseline: {
        name: 'Shared services',
        parentKey: 'existing-workloads',
        parentName: 'Existing workloads',
      },
      followUp: {
        name: 'Shared services',
        parentKey: null,
        parentName: northwindFollowUp.scope.rootName,
      },
    });
    expect(result.rows[4]?.followUp).toBeNull();
    expect(result.rows[5]?.baseline).toBeNull();
  });

  it.each(['scope', 'source'] as const)(
    'rejects a different %s binding with the same root, labels, and capture key',
    async (field) => {
      const { store, baselineRef, followUpRef } = await saveNorthwindPair();
      const other = await read({
        ...northwindFollowUp,
        [field]: {
          ...northwindFollowUp[field],
          key: 'another-northwind-alias',
        },
      });
      await store.save(other);

      expect(store.saved.project.inventoryEvidence).toHaveLength(2);
      expect(() =>
        compareInventoryCaptures(
          store.saved,
          baselineRef,
          store.reference(other),
        ),
      ).toThrow(expect.objectContaining({ code: 'different-binding' }));
      expect(
        compareInventoryCaptures(
          store.saved,
          baselineRef,
          followUpRef,
        ).rows.find(({ itemKey }) => itemKey === sandboxKey)?.status,
      ).toBe('baseline-only');
    },
  );

  it('checks project, root, and capture identity against the saved revision', async () => {
    const { store, baselineRef, followUpRef } = await saveNorthwindPair();
    const foreignProject = fictionalProject().metadata.id;
    const otherRoot = store.orders.id;
    const staleBaseline = { ...baselineRef, rootId: otherRoot };
    const staleFollowUp = { ...followUpRef, rootId: otherRoot };
    expect(() =>
      compareInventoryCaptures(store.saved, baselineRef, {
        ...followUpRef,
        projectId: foreignProject,
      }),
    ).toThrow(expect.objectContaining({ code: 'different-project' }));
    expect(() =>
      compareInventoryCaptures(store.saved, baselineRef, staleFollowUp),
    ).toThrow(expect.objectContaining({ code: 'different-binding' }));
    expect(() =>
      compareInventoryCaptures(store.saved, staleBaseline, staleFollowUp),
    ).toThrow(expect.objectContaining({ code: 'missing-binding' }));
    expect(() =>
      compareInventoryCaptures(store.saved, baselineRef, {
        ...followUpRef,
        snapshotKey: 'missing',
      }),
    ).toThrow(expect.objectContaining({ code: 'missing-capture' }));
    expect(() =>
      compareInventoryCaptures(store.saved, baselineRef, baselineRef),
    ).toThrow(expect.objectContaining({ code: 'same-capture' }));
  });

  it.each([
    { precision: 'sub-millisecond', digits: '000', padding: '0' },
    {
      precision: 'long',
      digits: '123456789'.repeat(512),
      padding: '0'.repeat(2048),
    },
  ])(
    'orders UTC capture times with $precision fractions regardless of save order',
    async ({ digits, padding }) => {
      const store = setup();
      const seconds = '2026-12-12T10:00:00.';
      const baseline = await read({
        ...northwind,
        source: { ...northwind.source, capturedAt: seconds + digits + '1Z' },
      });
      const followUp = await read({
        ...northwindFollowUp,
        source: {
          ...northwindFollowUp.source,
          capturedAt: seconds + digits + '2Z',
        },
      });
      const sameTime = await read({
        ...northwind,
        snapshotKey: 'northwind-same-instant',
        source: {
          ...northwind.source,
          capturedAt: seconds + digits + '1' + padding + 'Z',
        },
      });
      await store.save(followUp);
      await store.save(baseline);
      await store.save(sameTime);
      const baselineRef = store.reference(baseline);
      const followUpRef = store.reference(followUp);
      const sameTimeRef = store.reference(sameTime);
      expect(
        compareInventoryCaptures(store.saved, baselineRef, followUpRef)
          .baseline,
      ).toMatchObject({ capturedAt: baseline.source.capturedAt });
      expect(() =>
        compareInventoryCaptures(store.saved, followUpRef, baselineRef),
      ).toThrow(expect.objectContaining({ code: 'invalid-order' }));
      expect(() =>
        compareInventoryCaptures(store.saved, baselineRef, sameTimeRef),
      ).toThrow(expect.objectContaining({ code: 'invalid-order' }));
      expect(() =>
        compareInventoryCaptures(store.saved, sameTimeRef, baselineRef),
      ).toThrow(expect.objectContaining({ code: 'invalid-order' }));
    },
  );

  it('pins the result to the saved revision when acceptance changes for the same capture', async () => {
    const { store, baselineRef, followUpRef, followUp } =
      await saveNorthwindPair();
    const saved = store.saved;
    const pinned = compareInventoryCaptures(saved, baselineRef, followUpRef);
    const original = structuredClone(pinned);

    await store.save(followUp, [sandboxKey]);
    expect(store.saved.revision).toBe(saved.revision + 1);
    const reopened = compareInventoryCaptures(
      store.saved,
      baselineRef,
      followUpRef,
    );
    expect(reopened.baseline).toEqual(original.baseline);
    expect(reopened.followUp).toEqual(original.followUp);
    expect(
      reopened.rows.find(({ itemKey }) => itemKey === sandboxKey),
    ).toMatchObject({
      status: 'unchanged',
      followUp: { name: 'Training sandbox' },
    });
    expect(reopened.revision).toBe(store.saved.revision);
    const latest = store.saved;
    expect(await store.save(followUp, [sandboxKey])).toBe(latest);

    saved.project.inventoryEvidence[0]!.snapshots[0]!.sourceLabel =
      'Edited in memory';
    saved.project.inventoryEvidence[0]!.observations.length = 0;
    expect(pinned).toEqual(original);
    expect(
      pinned.rows.find(({ itemKey }) => itemKey === sandboxKey),
    ).toMatchObject({
      status: 'baseline-only',
      followUp: null,
    });
  });

  it.each([true, false])(
    'describes parents from the same capture with parent accepted = %s',
    async (parentAccepted) => {
      const store = setup();
      const baseline = await read(northwind);
      const followUp = await read({
        ...northwindFollowUp,
        scope: {
          ...northwindFollowUp.scope,
          rootName: 'Northwind reviewed root',
        },
        source: {
          ...northwindFollowUp.source,
          label: 'Northwind follow-up inventory',
        },
        items: northwindFollowUp.items.map((item) =>
          item.key === 'existing-workloads'
            ? { ...item, name: 'Renamed workloads' }
            : item,
        ),
      });
      await store.save(baseline);
      await store.save(followUp, parentAccepted ? undefined : [sandboxKey]);
      const result = compareInventoryCaptures(
        store.saved,
        store.reference(baseline),
        store.reference(followUp),
      );
      expect(result.followUp).toMatchObject({
        sourceLabel: 'Northwind follow-up inventory',
        scopeRootName: 'Northwind reviewed root',
      });
      expect(
        result.rows.find(({ itemKey }) => itemKey === sandboxKey),
      ).toMatchObject({
        status: 'unchanged',
        baseline: {
          parentKey: 'existing-workloads',
          parentName: 'Existing workloads',
        },
        followUp: {
          parentKey: 'existing-workloads',
          parentName: parentAccepted ? 'Renamed workloads' : null,
        },
      });
    },
  );

  it('reports identity conflicts without change conclusions and captures combined changes', async () => {
    const store = setup();
    const baseline = await read(northwind);
    const followUp = await read({
      ...northwindFollowUp,
      items: northwindFollowUp.items.map((item) => {
        if (item.key === sandboxKey)
          return { ...item, kind: 'managementGroup', parentKey: null };
        if (item.key === ordersKey) return { ...item, parentKey: null };
        return item;
      }),
    });
    await store.save(baseline);
    await store.save(followUp);
    const { rows } = compareInventoryCaptures(
      store.saved,
      store.reference(baseline),
      store.reference(followUp),
    );
    const conflict = rows.find(({ itemKey }) => itemKey === sandboxKey);
    expect(conflict).toMatchObject({
      status: 'identity-conflict',
      baseline: { kind: 'subscription' },
      followUp: { kind: 'managementGroup' },
    });
    expect(conflict).not.toHaveProperty('changes');
    expect(rows.find(({ itemKey }) => itemKey === ordersKey)?.changes).toEqual([
      'name',
      'parent',
    ]);
  });

  it('reproduces the comparison after a portable round trip and with a stale authored root', async () => {
    const { store, baselineRef, followUpRef } = await saveNorthwindPair();
    const original = compareInventoryCaptures(
      store.saved,
      baselineRef,
      followUpRef,
    );
    const { project } = await readProjectFile(
      new Blob([serializeProject(store.saved.project)]),
    );
    const imported = validateProject(copyProject(project));
    const rootId = imported.inventoryEvidence[0]!.rootId;
    const projectId = imported.metadata.id;
    expect(rootId).not.toBe(store.root.id);
    const copiedOrders = imported.currentState.topology.nodes.find(
      ({ kind }) => kind === 'subscription',
    )!;
    expect(copiedOrders.id).not.toBe(store.orders.id);
    expect(
      imported.inventoryEvidence[0]!.observations.find(
        ({ key }) => key === ordersKey,
      )?.currentId,
    ).toBe(copiedOrders.id);
    const baseline = { ...baselineRef, rootId, projectId };
    const followUp = { ...followUpRef, rootId, projectId };
    const saved = { project: imported, revision: 1 };
    const comparison = compareInventoryCaptures(saved, baseline, followUp);

    expect(comparison).toEqual({
      ...original,
      projectId,
      revision: 1,
      binding: { ...original.binding, rootId },
    });
    imported.currentState.topology.nodes =
      imported.currentState.topology.nodes.filter(({ id }) => id !== rootId);
    const stale = compareInventoryCaptures(
      { project: imported, revision: 2 },
      baseline,
      followUp,
    );
    expect(stale).toEqual({ ...comparison, revision: 2 });
  });
});
