import { describe, expect, it } from 'vitest';
import northwind from '../../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import type { CurrentTopology } from '../architecture/architecture';
import { fictionalProject } from '../assessment/fictional-project';
import { placeComponent } from '../target/target';
import {
  buildInventoryPreview,
  type ConfirmedInventoryLink,
  type InventoryPreview,
} from './inventory-preview';
import { readInventorySummary } from './inventory-summary';

function read(value: unknown = northwind) {
  return readInventorySummary(new Blob([JSON.stringify(value)]));
}

function rehearsal() {
  const { topology } = fictionalProject().currentState;
  const root = topology.nodes.find(
    (node) => node.name === 'Northwind tenant root',
  )!;
  const group = topology.nodes.find(
    (node) => node.name === 'Existing workloads',
  )!;
  const orders = topology.nodes.find(
    (node) => node.name === 'Shared orders and test',
  )!;
  const shared = {
    ...orders,
    id: crypto.randomUUID(),
    name: 'Shared services',
  };
  return {
    topology: placeComponent(topology, shared, group.id),
    root,
    group,
    orders,
    shared,
  };
}

function context(
  selectedRootId: string,
  confirmedLinks: readonly ConfirmedInventoryLink[] = [],
) {
  return {
    selectedRootId,
    existingBindings: confirmedLinks,
    confirmedLinks,
  };
}

function confirmedLink(
  rootId: string,
  itemKey: string,
  currentId: string,
): ConfirmedInventoryLink {
  return {
    sourceKey: northwind.source.key,
    scopeKey: northwind.scope.key,
    rootId,
    itemKey,
    currentId,
  };
}

function row(preview: InventoryPreview, key: string) {
  return preview.items.find(({ item }) => item.key === key)!;
}

describe('inventory preview', () => {
  it('rehearses the five Northwind observations against recorded current state', async () => {
    const summary = await read();
    const { topology, root, group, orders, shared } = rehearsal();
    const original = structuredClone(topology);
    const preview = buildInventoryPreview(summary, topology, context(root.id));

    expect(preview.binding).toEqual({
      rootId: root.id,
      sourceKey: northwind.source.key,
      scopeKey: northwind.scope.key,
    });
    expect(preview.provenance).toEqual({
      schemaVersion: northwind.schemaVersion,
      snapshotKey: northwind.snapshotKey,
      scope: northwind.scope,
      source: northwind.source,
    });
    expect(preview.items.map(({ item }) => item)).toEqual(northwind.items);

    expect(row(preview, 'existing-workloads')).toMatchObject({
      match: { status: 'suggested', component: { id: group.id } },
      placement: {
        status: 'same',
        inventoryParent: {
          itemKey: null,
          name: northwind.scope.rootName,
          matchedCurrentId: root.id,
        },
        currentParent: { id: root.id, name: root.name },
      },
    });
    expect(row(preview, 'shared-orders-and-test')).toMatchObject({
      match: { status: 'suggested', component: { id: orders.id } },
      placement: {
        status: 'different',
        inventoryParent: {
          itemKey: 'existing-workloads',
          name: group.name,
          matchedCurrentId: group.id,
        },
        currentParent: { id: root.id, name: root.name },
      },
    });

    for (const [key, otherKey] of [
      ['shared-services-a', 'shared-services-b'],
      ['shared-services-b', 'shared-services-a'],
    ] as const) {
      expect(row(preview, key)).toMatchObject({
        match: {
          status: 'ambiguous',
          candidates: [{ id: shared.id }],
          conflictingItemKeys: [otherKey],
        },
        placement: { status: 'unresolved', currentParent: null },
      });
    }
    expect(row(preview, 'training-sandbox')).toMatchObject({
      match: { status: 'unmatched' },
      placement: {
        status: 'unresolved',
        inventoryParent: { itemKey: 'existing-workloads', name: group.name },
        currentParent: null,
      },
    });
    expect(topology).toEqual(original);
    expect(summary).toEqual(northwind);
  });

  it('offers all exact candidates for one name and leaves its placement unresolved', async () => {
    const { topology, root, group, orders } = rehearsal();
    const other = { ...orders, id: crypto.randomUUID() };
    const preview = buildInventoryPreview(
      await read(),
      placeComponent(topology, other, group.id),
      context(root.id),
    );
    const observation = row(preview, 'shared-orders-and-test');

    expect(observation.match.status).toBe('ambiguous');
    if (observation.match.status !== 'ambiguous')
      throw new Error('Expected ambiguous candidates.');
    expect(observation.match.candidates.map(({ id }) => id).sort()).toEqual(
      [orders.id, other.id].sort(),
    );
    expect(observation.match.conflictingItemKeys).toEqual([]);
    expect(observation.placement.currentParent).toBeNull();
    expect(observation.placement.status).toBe('unresolved');
  });

  it('shows the recorded parents of both same-name Shared services candidates', async () => {
    const { topology, root, group, shared } = rehearsal();
    const sharedAtRoot = { ...shared, id: crypto.randomUUID() };
    const preview = buildInventoryPreview(
      await read(),
      placeComponent(topology, sharedAtRoot, root.id),
      context(root.id),
    );

    for (const key of ['shared-services-a', 'shared-services-b']) {
      const { match, placement } = row(preview, key);
      expect(match.status).toBe('ambiguous');
      if (match.status !== 'ambiguous')
        throw new Error('Expected ambiguous candidates.');
      expect(match.candidates).toHaveLength(2);
      expect(match.candidates).toEqual(
        expect.arrayContaining([
          {
            id: shared.id,
            kind: shared.kind,
            name: shared.name,
            currentParent: { id: group.id, kind: group.kind, name: group.name },
          },
          {
            id: sharedAtRoot.id,
            kind: sharedAtRoot.kind,
            name: sharedAtRoot.name,
            currentParent: { id: root.id, kind: root.kind, name: root.name },
          },
        ]),
      );
      expect(placement).toMatchObject({
        status: 'unresolved',
        currentParent: null,
      });
    }
  });

  it('limits exact kind and name matching to descendants of the bound group', async () => {
    const { topology, group, orders } = rehearsal();
    const inScope = { ...orders, id: crypto.randomUUID() };
    const wrongKind = {
      ...group,
      id: crypto.randomUUID(),
      name: 'Training sandbox',
    };
    const differentCase = {
      ...orders,
      id: crypto.randomUUID(),
      name: 'training sandbox',
    };
    const scopedTopology = placeComponent(topology, inScope, group.id);
    const withWrongKind = placeComponent(scopedTopology, wrongKind, group.id);
    const preview = buildInventoryPreview(
      await read(),
      placeComponent(withWrongKind, differentCase, group.id),
      context(group.id),
    );

    expect(preview.scopeRoot.id).toBe(group.id);
    expect(row(preview, 'existing-workloads').match).toEqual({
      status: 'unmatched',
    });
    expect(row(preview, 'shared-orders-and-test').match).toMatchObject({
      status: 'suggested',
      component: { id: inScope.id },
    });
    expect(row(preview, 'training-sandbox').match).toEqual({
      status: 'unmatched',
    });
  });

  it.each(['ambiguous', 'unmatched'] as const)(
    'defers a parent comparison while the reported parent is %s',
    async (parentStatus) => {
      const { topology, root, group } = rehearsal();
      const changed =
        parentStatus === 'ambiguous'
          ? { ...group, id: crypto.randomUUID() }
          : { ...group, name: 'Renamed workloads' };
      const preview = buildInventoryPreview(
        await read(),
        placeComponent(topology, changed, root.id),
        context(root.id),
      );

      expect(row(preview, 'existing-workloads').match.status).toBe(
        parentStatus,
      );
      expect(row(preview, 'shared-orders-and-test')).toMatchObject({
        match: { status: 'suggested' },
        placement: {
          status: 'unresolved',
          inventoryParent: { name: group.name, matchedCurrentId: null },
          currentParent: { id: root.id, name: root.name },
        },
      });
    },
  );

  it.each([
    'component',
    'recorded parent',
    'matched inventory parent',
  ] as const)(
    'keeps both parent references when the %s is unconfirmed',
    async (unconfirmedPart) => {
      const { topology, root, group, orders } = rehearsal();
      const unconfirmed = {
        component: orders,
        'recorded parent': root,
        'matched inventory parent': group,
      }[unconfirmedPart];
      const updated: CurrentTopology = {
        ...topology,
        nodes: topology.nodes.map((node) =>
          node.id === unconfirmed.id
            ? { ...node, observation: 'unknown' }
            : node,
        ),
      };
      const preview = buildInventoryPreview(
        await read(),
        updated,
        context(root.id),
      );

      expect(row(preview, 'shared-orders-and-test')).toMatchObject({
        match: { status: 'suggested', component: { id: orders.id } },
        placement: {
          status: 'unresolved',
          inventoryParent: {
            itemKey: 'existing-workloads',
            name: group.name,
            matchedCurrentId: group.id,
          },
          currentParent: { id: root.id, name: root.name },
        },
      });
    },
  );

  it('leaves matching parent IDs unresolved while their placement is unconfirmed', async () => {
    const { topology, root, group, orders } = rehearsal();
    const updated = placeComponent(
      topology,
      { ...orders, observation: 'unknown' as const },
      group.id,
    );
    const preview = buildInventoryPreview(
      await read(),
      updated,
      context(root.id),
    );

    expect(row(preview, 'shared-orders-and-test').placement).toMatchObject({
      status: 'unresolved',
      inventoryParent: { matchedCurrentId: group.id },
      currentParent: { id: group.id, name: group.name },
    });
  });

  it('keeps comparisons against an unconfirmed bound root unresolved', async () => {
    const { topology, root, group, shared } = rehearsal();
    const updated: CurrentTopology = {
      ...topology,
      nodes: topology.nodes.map((node) =>
        node.id === root.id ? { ...node, observation: 'unknown' } : node,
      ),
    };
    const link = confirmedLink(root.id, 'shared-services-b', shared.id);
    const preview = buildInventoryPreview(
      await read(),
      updated,
      context(root.id, [link]),
    );

    expect(row(preview, 'shared-services-b')).toMatchObject({
      match: { status: 'confirmed', component: { id: shared.id } },
      placement: {
        status: 'unresolved',
        inventoryParent: { itemKey: null, matchedCurrentId: root.id },
        currentParent: { id: group.id, name: group.name },
      },
    });
  });

  it('compares parent IDs when both placements have the same label', async () => {
    const { topology, root, group, orders } = rehearsal();
    const otherGroup = { ...group, id: crypto.randomUUID() };
    const placed = placeComponent(
      placeComponent(topology, otherGroup, root.id),
      orders,
      otherGroup.id,
    );
    const preview = buildInventoryPreview(
      await read(),
      placed,
      context(root.id, [
        confirmedLink(root.id, 'existing-workloads', group.id),
      ]),
    );

    expect(row(preview, 'shared-orders-and-test').placement).toEqual({
      status: 'different',
      inventoryParent: {
        itemKey: 'existing-workloads',
        name: group.name,
        matchedCurrentId: group.id,
      },
      currentParent: {
        id: otherGroup.id,
        kind: 'managementGroup',
        name: group.name,
      },
    });
  });

  it('reuses a confirmed link after the recorded component is renamed', async () => {
    const { topology, root, orders } = rehearsal();
    const renamed = { ...orders, name: 'Operations and test' };
    const placed = placeComponent(topology, renamed, root.id);
    const preview = buildInventoryPreview(
      await read(),
      placed,
      context(root.id, [
        confirmedLink(root.id, 'shared-orders-and-test', orders.id),
      ]),
    );
    expect(row(preview, 'shared-orders-and-test')).toMatchObject({
      item: { name: orders.name },
      match: {
        status: 'confirmed',
        component: { id: orders.id, name: renamed.name },
      },
      placement: { status: 'different' },
    });
  });

  it.each(['present', 'absent'] as const)(
    'keeps a confirmed claim when its observation is %s in the capture',
    async (capture) => {
      const { topology, root, shared } = rehearsal();
      const items =
        capture === 'present'
          ? northwind.items
          : northwind.items.filter(({ key }) => key !== 'shared-services-a');
      const preview = buildInventoryPreview(
        await read({ ...northwind, items }),
        topology,
        context(root.id, [
          confirmedLink(root.id, 'shared-services-a', shared.id),
        ]),
      );

      if (capture === 'present') {
        expect(row(preview, 'shared-services-a').match).toMatchObject({
          status: 'confirmed',
          component: { id: shared.id },
        });
      }
      expect(preview.items).toHaveLength(items.length);
      expect(row(preview, 'shared-services-b').match).toMatchObject({
        status: 'ambiguous',
        candidates: [{ id: shared.id }],
        conflictingItemKeys: ['shared-services-a'],
      });
    },
  );

  it.each(['deleted', 'outside scope'] as const)(
    'flags a %s confirmed component without falling back to another name match',
    async (change) => {
      const { topology, group, orders } = rehearsal();
      const alternative = { ...orders, id: crypto.randomUUID() };
      const updated: CurrentTopology =
        change === 'deleted'
          ? {
              nodes: topology.nodes.filter(({ id }) => id !== orders.id),
              relationships: topology.relationships.filter(
                ({ parentId, childId }) =>
                  parentId !== orders.id && childId !== orders.id,
              ),
            }
          : topology;
      const preview = buildInventoryPreview(
        await read(),
        placeComponent(updated, alternative, group.id),
        context(group.id, [
          confirmedLink(group.id, 'shared-orders-and-test', orders.id),
        ]),
      );
      expect(row(preview, 'shared-orders-and-test')).toMatchObject({
        match: { status: 'stale-link', previousCurrentIds: [orders.id] },
        placement: { status: 'unresolved', currentParent: null },
      });
    },
  );

  it('leaves conflicting confirmed claims for the assessor to resolve', async () => {
    const { topology, root, shared } = rehearsal();
    const binding = confirmedLink(root.id, 'shared-services-a', shared.id);
    const preview = buildInventoryPreview(await read(), topology, {
      selectedRootId: root.id,
      existingBindings: [binding],
      confirmedLinks: [binding, { ...binding, itemKey: 'shared-services-b' }],
    });
    expect(row(preview, 'shared-services-a').match).toMatchObject({
      status: 'ambiguous',
      candidates: [{ id: shared.id }],
      conflictingItemKeys: ['shared-services-b'],
    });
    expect(row(preview, 'shared-services-b').match).toMatchObject({
      status: 'ambiguous',
      candidates: [{ id: shared.id }],
      conflictingItemKeys: ['shared-services-a'],
    });
  });

  it.each(['sourceKey', 'scopeKey'] as const)(
    'ignores confirmed claims for a different %s',
    async (field) => {
      const { topology, root, group } = rehearsal();
      const link = {
        ...confirmedLink(root.id, 'existing-workloads', group.id),
        [field]: 'other-training-key',
      };
      const preview = buildInventoryPreview(
        await read(),
        topology,
        context(root.id, [link]),
      );
      expect(row(preview, 'existing-workloads').match).toMatchObject({
        status: 'suggested',
        component: { id: group.id },
      });
    },
  );

  it('blocks a repeat preview when its selected root differs from the binding', async () => {
    const { topology, root, group, orders } = rehearsal();
    const summary = await read();
    const binding = confirmedLink(root.id, 'shared-orders-and-test', orders.id);
    expect(() =>
      buildInventoryPreview(summary, topology, {
        selectedRootId: group.id,
        existingBindings: [binding],
        confirmedLinks: [],
      }),
    ).toThrow(
      expect.objectContaining({
        code: 'different-bound-root',
        path: '#/scope',
      }),
    );
  });

  it('keeps match and placement results stable when records are reordered', async () => {
    const { topology, root } = rehearsal();
    const preview = buildInventoryPreview(
      await read(),
      topology,
      context(root.id),
    );
    const reversed = buildInventoryPreview(
      await read({ ...northwind, items: [...northwind.items].reverse() }),
      {
        nodes: [...topology.nodes].reverse(),
        relationships: [...topology.relationships].reverse(),
      },
      context(root.id),
    );
    expect(reversed.items).toEqual([...preview.items].reverse());
  });
});
