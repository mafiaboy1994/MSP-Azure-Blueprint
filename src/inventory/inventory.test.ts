import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import northwind from '../../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import { fictionalProject } from '../assessment/fictional-project';
import {
  proposeInventoryScopeBinding,
  type InventoryScopeBinding,
} from './inventory-scope';
import {
  InventoryValidationError,
  readInventorySummary,
} from './inventory-summary';

const fileLimit = 1024 * 1024;
const fictionalGuid = ['00000000', '0000', '0000', '0000', '000000000000'].join(
  '-',
);

function read(value: unknown) {
  return readInventorySummary(new Blob([JSON.stringify(value)]));
}

function starterTopology() {
  const { topology } = fictionalProject().currentState;
  const root = topology.nodes.find(
    (node) => node.name === 'Northwind tenant root',
  )!;
  const group = topology.nodes.find(
    (node) => node.name === 'Existing workloads',
  )!;
  const subscription = topology.nodes.find(
    (node) => node.name === 'Shared orders and test',
  )!;
  return { topology, root, group, subscription };
}

describe('inventory summary validation', () => {
  it('preserves the Northwind parent references and duplicate display names', async () => {
    const summary = await read(northwind);
    expect(summary).toEqual(northwind);
    const { topology, root, subscription } = starterTopology();
    const item = summary.items.find((item) => item.name === subscription.name);
    expect(item?.parentKey).toBe('existing-workloads');
    expect(topology.relationships).toContainEqual(
      expect.objectContaining({
        kind: 'parent',
        childId: subscription.id,
        parentId: root.id,
      }),
    );
    expect(
      summary.items.filter((item) => item.name === 'Shared services'),
    ).toHaveLength(2);
    expect(summary.items.some((item) => item.name === 'Training sandbox')).toBe(
      true,
    );
    expect(
      topology.nodes.some((node) => node.name === 'Training sandbox'),
    ).toBe(false);
  });

  it('accepts a file at the size limit and rejects an oversized file before reading it', async () => {
    const json = JSON.stringify(northwind);
    const padded = new Blob([json.padEnd(fileLimit, ' ')]);
    await expect(readInventorySummary(padded)).resolves.toEqual(northwind);
    const arrayBuffer = vi.fn();
    await expect(
      readInventorySummary({ size: fileLimit + 1, arrayBuffer }),
    ).rejects.toMatchObject({
      code: 'file-too-large',
      path: '#',
    });
    expect(arrayBuffer).not.toHaveBeenCalled();
  });

  it('also checks the byte count returned by the file reader', async () => {
    await expect(
      readInventorySummary({
        size: 10,
        arrayBuffer: async () => new ArrayBuffer(fileLimit + 1),
      }),
    ).rejects.toMatchObject({ code: 'file-too-large', path: '#' });
  });

  it.each([new Blob(['{']), new Blob([Uint8Array.of(0xff)])])(
    'rejects unreadable JSON',
    async (invalidFile) => {
      await expect(readInventorySummary(invalidFile)).rejects.toMatchObject({
        code: 'invalid-json',
        path: '#',
      });
    },
  );

  it.each([
    ['wrong format', { ...northwind, format: 'project' }, '#/format'],
    [
      'unknown version',
      { ...northwind, schemaVersion: 'v1alpha2' },
      '#/schemaVersion',
    ],
    [
      'long alias',
      { ...northwind, snapshotKey: 'a'.repeat(65) },
      '#/snapshotKey',
    ],
    [
      'invalid alias',
      { ...northwind, scope: { ...northwind.scope, key: 'Northwind' } },
      '#/scope/key',
    ],
    [
      'long label',
      {
        ...northwind,
        scope: { ...northwind.scope, rootName: 'a'.repeat(101) },
      },
      '#/scope/rootName',
    ],
    [
      'unknown source',
      { ...northwind, source: { ...northwind.source, kind: 'live' } },
      '#/source/kind',
    ],
    [
      'unknown item kind',
      {
        ...northwind,
        items: [{ ...northwind.items[0], kind: 'resourceGroup' }],
      },
      '#/items/0/kind',
    ],
    [
      'missing field',
      { ...northwind, scope: { key: northwind.scope.key } },
      '#/scope',
    ],
    [
      'too many items',
      {
        ...northwind,
        items: Array.from({ length: 241 }, (_, index) => ({
          key: 'group-' + index,
          name: 'Training group',
          kind: 'managementGroup',
          parentKey: null,
        })),
      },
      '#/items',
    ],
  ])('rejects %s', async (_label, value, path) => {
    await expect(read(value)).rejects.toMatchObject({
      code: 'invalid-schema',
      path,
    });
  });

  it.each([
    '2026-02-30T10:00:00Z',
    '2026-12-12T10:00:00+01:00',
    '2026-12-12T25:00:00Z',
    '2026-12-12T23:59:60Z',
  ])('rejects an invalid or non-UTC capture timestamp', async (capturedAt) => {
    await expect(
      read({ ...northwind, source: { ...northwind.source, capturedAt } }),
    ).rejects.toMatchObject({
      code: 'invalid-schema',
      path: '#/source/capturedAt',
    });
  });

  it.each([
    {
      key: 'rootName',
      repeatedKey: '"rootName"',
      keptValue: northwind.scope.rootName,
      path: '#/scope/rootName',
    },
    {
      key: 'name',
      repeatedKey: '"\\u006eame"',
      keptValue: northwind.items[4]!.name,
      path: '#/items/4/name',
    },
  ])(
    'rejects a repeated JSON field at $path without exposing its values',
    async ({ key, repeatedKey, keptValue, path }) => {
      const discardedValue = 'Northwind draft label';
      const member = JSON.stringify(key) + ':' + JSON.stringify(keptValue);
      const raw = JSON.stringify(northwind).replace(
        member,
        JSON.stringify(key) +
          ':' +
          JSON.stringify(discardedValue) +
          ', ' +
          repeatedKey +
          ' : ' +
          JSON.stringify(keptValue),
      );
      const error: unknown = await readInventorySummary(new Blob([raw])).catch(
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(InventoryValidationError);
      expect(error).toMatchObject({ code: 'duplicate-field', path });
      for (const value of [discardedValue, keptValue]) {
        expect(String(error)).not.toContain(value);
        expect(JSON.stringify(error)).not.toContain(value);
      }
    },
  );

  it('allows JSON punctuation and escaped quotes in a display label', async () => {
    const scope = {
      ...northwind.scope,
      rootName: 'Northwind {lab}, [pilot] "name": draft \\ review',
    };
    await expect(read({ ...northwind, scope })).resolves.toMatchObject({
      scope,
    });
  });

  it.each([
    ['root', { ...northwind, 'private-test-key': 'private-test-value' }, '#'],
    [
      'scope',
      {
        ...northwind,
        scope: { ...northwind.scope, 'private-test-key': 'private-test-value' },
      },
      '#/scope',
    ],
    [
      'source',
      {
        ...northwind,
        source: {
          ...northwind.source,
          'private-test-key': 'private-test-value',
        },
      },
      '#/source',
    ],
    [
      'item',
      {
        ...northwind,
        items: [
          { ...northwind.items[0], 'private-test-key': 'private-test-value' },
        ],
      },
      '#/items/0',
    ],
    [
      'prototype name',
      { ...northwind, ['__proto__']: 'private-test-value' },
      '#',
    ],
  ])(
    'rejects unknown %s fields with a safe diagnostic',
    async (_label, value, path) => {
      const error: unknown = await read(value).catch(
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(InventoryValidationError);
      expect(error).toMatchObject({ code: 'invalid-schema', path });
      expect(JSON.stringify(error)).not.toContain('private-test');
      expect(String(error)).not.toContain('private-test');
    },
  );

  it.each([
    [
      'duplicate item key',
      'duplicate-item',
      '#/items/1/key',
      [{ ...northwind.items[0] }, { ...northwind.items[0] }],
    ],
    [
      'missing parent',
      'invalid-parent',
      '#/items/0/parentKey',
      [{ ...northwind.items[0], parentKey: 'missing-group' }],
    ],
    [
      'subscription parent',
      'invalid-parent',
      '#/items/1/parentKey',
      [
        {
          key: 'training-subscription',
          kind: 'subscription',
          name: 'Training subscription',
          parentKey: null,
        },
        { ...northwind.items[0], parentKey: 'training-subscription' },
      ],
    ],
    [
      'self parent',
      'cyclic-parent',
      '#/items/0/parentKey',
      [{ ...northwind.items[0], parentKey: northwind.items[0]!.key }],
    ],
    [
      'multi-item cycle',
      'cyclic-parent',
      '#/items/0/parentKey',
      [
        { ...northwind.items[0], parentKey: 'other-group' },
        {
          key: 'other-group',
          kind: 'managementGroup',
          name: 'Other group',
          parentKey: northwind.items[0]!.key,
        },
      ],
    ],
    [
      'a cycle reached from a subscription',
      'cyclic-parent',
      '#/items/1/parentKey',
      [
        { ...northwind.items[4], parentKey: 'existing-workloads' },
        { ...northwind.items[0], parentKey: 'other-group' },
        {
          key: 'other-group',
          kind: 'managementGroup',
          name: 'Other group',
          parentKey: 'existing-workloads',
        },
      ],
    ],
  ])('rejects %s', async (_label, code, path, items) => {
    await expect(read({ ...northwind, items })).rejects.toMatchObject({
      code,
      path,
    });
  });

  it.each([
    ['GUID', 'Ref:' + fictionalGuid + 'end'],
    [
      'provider path',
      'Fictional /subscriptions/training/resourceGroups/sandbox',
    ],
    ['absolute URL', 'Runbook https://northwind.example/runbook'],
    ['normalised URL', 'Runbook ｈｔｔｐｓ：／／northwind.example'],
    ['bearer pattern', 'Simulated Bearer example-placeholder'],
    ['short bearer label', 'Simulated Bearer sample'],
    ['private key marker', 'Simulated -----BEGIN RSA PRIVATE KEY-----'],
    ['certificate marker', 'Simulated -----BEGIN CERTIFICATE-----'],
    ['secret assignment', 'Simulated ClientSecret = example-placeholder'],
    ['SAS signature assignment', 'Simulated sig=example-placeholder'],
    ['control character', 'Training\u0000name'],
    ['format character', 'Training\u200bname'],
  ])('rejects a nested %s without exposing the value', async (_label, name) => {
    const error: unknown = await read({
      ...northwind,
      items: [{ ...northwind.items[0], name }],
    }).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(InventoryValidationError);
    expect(error).toMatchObject({
      code: 'restricted-value',
      path: '#/items/0/name',
    });
    expect(String(error)).not.toContain(name);
    expect(JSON.stringify(error)).not.toContain(name);
  });

  it('checks aliases and top-level labels as well as item names', async () => {
    await expect(
      read({
        ...northwind,
        source: { ...northwind.source, key: fictionalGuid },
      }),
    ).rejects.toMatchObject({ code: 'restricted-value', path: '#/source/key' });
    await expect(
      read({
        ...northwind,
        scope: { ...northwind.scope, rootName: 'https://northwind.example' },
      }),
    ).rejects.toMatchObject({
      code: 'restricted-value',
      path: '#/scope/rootName',
    });
  });

  it('preserves safe Unicode display names', async () => {
    const source = {
      ...northwind.source,
      label: 'Northwind Ｔraining • Montréal',
    };
    await expect(read({ ...northwind, source })).resolves.toMatchObject({
      source,
    });
  });
});

describe('inventory scope binding', () => {
  it('proposes a binding from the declared keys to an explicitly selected root', async () => {
    expectTypeOf<
      Parameters<typeof proposeInventoryScopeBinding>[3]
    >().toEqualTypeOf<readonly InventoryScopeBinding[]>();
    const summary = await read(northwind);
    const { topology, root, group } = starterTopology();
    const before = structuredClone(topology);
    expect(
      proposeInventoryScopeBinding(summary, topology, root.id, []),
    ).toEqual({
      sourceKey: 'northwind-training-inventory',
      scopeKey: 'northwind-training',
      rootId: root.id,
    });
    expect(
      proposeInventoryScopeBinding(summary, topology, group.id, []).rootId,
    ).toBe(group.id);
    expect(topology).toEqual(before);
  });

  it('keeps a binding through label and snapshot changes', async () => {
    const { topology, root } = starterTopology();
    const binding = proposeInventoryScopeBinding(
      await read(northwind),
      topology,
      root.id,
      [],
    );
    const later = await read({
      ...northwind,
      snapshotKey: 'northwind-inventory-next',
      source: { ...northwind.source, label: 'Renamed training source' },
      scope: { ...northwind.scope, rootName: 'Renamed declared root' },
    });
    root.name = 'Renamed current-state root';
    expect(
      proposeInventoryScopeBinding(later, topology, root.id, [binding]),
    ).toEqual(binding);
  });

  it('treats a change to either source key or scope key as a separate binding', async () => {
    const { topology, root, group } = starterTopology();
    const binding = proposeInventoryScopeBinding(
      await read(northwind),
      topology,
      root.id,
      [],
    );
    const otherSource = await read({
      ...northwind,
      source: { ...northwind.source, key: 'other-training-source' },
    });
    const otherScope = await read({
      ...northwind,
      scope: { ...northwind.scope, key: 'other-training-scope' },
    });
    expect(
      proposeInventoryScopeBinding(otherSource, topology, group.id, [binding]),
    ).toEqual({
      ...binding,
      sourceKey: 'other-training-source',
      rootId: group.id,
    });
    expect(
      proposeInventoryScopeBinding(otherScope, topology, group.id, [binding]),
    ).toEqual({
      ...binding,
      scopeKey: 'other-training-scope',
      rootId: group.id,
    });
  });

  it('rejects a missing selection or a component that cannot be a scope root', async () => {
    const summary = await read(northwind);
    const { topology, subscription } = starterTopology();
    for (const selectedRootId of ['missing-root', subscription.id]) {
      expect(() =>
        proposeInventoryScopeBinding(summary, topology, selectedRootId, []),
      ).toThrow(
        expect.objectContaining({ code: 'invalid-root', path: '#/scope' }),
      );
    }
  });

  it('blocks a different, deleted or ambiguously bound root', async () => {
    const summary = await read(northwind);
    const { topology, root, group } = starterTopology();
    const binding = proposeInventoryScopeBinding(
      summary,
      topology,
      root.id,
      [],
    );
    expect(() =>
      proposeInventoryScopeBinding(summary, topology, group.id, [binding]),
    ).toThrow(
      expect.objectContaining({
        code: 'different-bound-root',
        path: '#/scope',
      }),
    );
    const withoutRoot = {
      ...topology,
      nodes: topology.nodes.filter((node) => node.id !== root.id),
    };
    expect(() =>
      proposeInventoryScopeBinding(summary, withoutRoot, group.id, [binding]),
    ).toThrow(
      expect.objectContaining({ code: 'missing-bound-root', path: '#/scope' }),
    );
    expect(() =>
      proposeInventoryScopeBinding(summary, topology, root.id, [
        binding,
        binding,
      ]),
    ).toThrow(
      expect.objectContaining({ code: 'duplicate-binding', path: '#/scope' }),
    );
  });
});
