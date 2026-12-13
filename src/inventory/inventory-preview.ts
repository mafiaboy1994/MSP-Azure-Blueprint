import type {
  CurrentComponent,
  CurrentTopology,
} from '../architecture/architecture';
import { hierarchyRows, type TreeRow } from '../architecture/projection';
import {
  proposeInventoryScopeBinding,
  type InventoryScopeBinding,
} from './inventory-scope';
import type {
  InventorySummary,
  InventorySummaryItem,
} from './inventory-summary';

export interface ConfirmedInventoryLink extends InventoryScopeBinding {
  readonly itemKey: string;
  readonly currentId: string;
}

export interface InventoryPreviewContext {
  readonly selectedRootId: string;
  readonly existingBindings: readonly InventoryScopeBinding[];
  readonly confirmedLinks: readonly ConfirmedInventoryLink[];
}

type ComponentReference = Readonly<
  Pick<CurrentComponent, 'id' | 'kind' | 'name'>
>;

type InventoryCandidate = ComponentReference & {
  readonly currentParent: ComponentReference | null;
};

export type InventoryMatch =
  | {
      readonly status: 'confirmed' | 'suggested';
      readonly component: ComponentReference;
    }
  | {
      readonly status: 'ambiguous';
      readonly candidates: readonly InventoryCandidate[];
      readonly conflictingItemKeys: readonly string[];
    }
  | { readonly status: 'unmatched' }
  | {
      readonly status: 'stale-link';
      readonly previousCurrentIds: readonly string[];
    };

interface InventoryPlacement {
  readonly status: 'same' | 'different' | 'unresolved';
  readonly inventoryParent: {
    readonly itemKey: string | null;
    readonly name: string;
    readonly matchedCurrentId: string | null;
  };
  readonly currentParent: ComponentReference | null;
}

export interface InventoryPreview {
  readonly binding: InventoryScopeBinding;
  readonly scopeRoot: ComponentReference;
  readonly provenance: Pick<
    InventorySummary,
    'schemaVersion' | 'snapshotKey' | 'scope' | 'source'
  >;
  readonly items: readonly {
    readonly item: InventorySummaryItem;
    readonly match: InventoryMatch;
    readonly placement: InventoryPlacement;
  }[];
}

function componentReference({
  id,
  kind,
  name,
}: CurrentComponent): ComponentReference {
  return { id, kind, name };
}

type MatchOptions =
  | {
      method: 'confirmed' | 'exact-name';
      candidates: readonly TreeRow<CurrentComponent>[];
    }
  | { method: 'stale-link'; previousCurrentIds: readonly string[] };

function addClaim(
  claims: Map<string, Set<string>>,
  currentId: string,
  itemKey: string,
): void {
  const itemKeys = claims.get(currentId) ?? new Set<string>();
  itemKeys.add(itemKey);
  claims.set(currentId, itemKeys);
}

function resolveMatch(
  itemKey: string,
  options: MatchOptions,
  confirmedClaims: ReadonlyMap<string, Set<string>>,
  nameClaims: ReadonlyMap<string, Set<string>>,
): InventoryMatch {
  if (options.method === 'stale-link') {
    return {
      status: 'stale-link',
      previousCurrentIds: options.previousCurrentIds,
    };
  }
  const { candidates } = options;
  const candidate = candidates[0];
  if (!candidate) return { status: 'unmatched' };

  const conflicts = new Set<string>();
  for (const { node } of candidates) {
    for (const key of confirmedClaims.get(node.id) ?? []) conflicts.add(key);
    if (options.method === 'exact-name') {
      for (const key of nameClaims.get(node.id) ?? []) conflicts.add(key);
    }
  }
  conflicts.delete(itemKey);
  if (candidates.length > 1 || conflicts.size > 0) {
    return {
      status: 'ambiguous',
      candidates: candidates.map(({ node, parent }) => ({
        ...componentReference(node),
        currentParent: parent ? componentReference(parent) : null,
      })),
      conflictingItemKeys: [...conflicts].sort(),
    };
  }
  return {
    status: options.method === 'confirmed' ? 'confirmed' : 'suggested',
    component: componentReference(candidate.node),
  };
}

export function matchedComponent(
  match: InventoryMatch,
): ComponentReference | undefined {
  return match.status === 'confirmed' || match.status === 'suggested'
    ? match.component
    : undefined;
}

export function inventoryPlacementStatus(
  current: TreeRow<CurrentComponent> | undefined,
  inventoryParent: CurrentComponent | undefined,
): InventoryPlacement['status'] {
  const parent = current?.parent;
  if (
    !current ||
    !parent ||
    !inventoryParent ||
    current.node.observation === 'unknown' ||
    parent.observation === 'unknown' ||
    inventoryParent.observation === 'unknown'
  ) {
    return 'unresolved';
  }
  return parent.id === inventoryParent.id ? 'same' : 'different';
}

export function buildInventoryPreview(
  summary: InventorySummary,
  topology: CurrentTopology,
  context: InventoryPreviewContext,
): InventoryPreview {
  const binding = proposeInventoryScopeBinding(
    summary,
    topology,
    context.selectedRootId,
    context.existingBindings,
  );
  const { rootId } = binding;
  const root = topology.nodes.find((node) => node.id === rootId)!;
  const scopedRows = hierarchyRows(topology).filter((row) =>
    row.ancestors.includes(rootId),
  );
  const rowsById = new Map(scopedRows.map((row) => [row.node.id, row]));

  const confirmedByItem = new Map<string, ConfirmedInventoryLink[]>();
  const confirmedClaims = new Map<string, Set<string>>();
  for (const link of context.confirmedLinks) {
    if (
      link.sourceKey !== binding.sourceKey ||
      link.scopeKey !== binding.scopeKey
    )
      continue;
    const links = confirmedByItem.get(link.itemKey) ?? [];
    links.push(link);
    confirmedByItem.set(link.itemKey, links);
    if (link.rootId === rootId && rowsById.has(link.currentId)) {
      // Retain the claim even when the linked observation is absent from this capture.
      addClaim(confirmedClaims, link.currentId, link.itemKey);
    }
  }

  const optionsByItem = new Map<string, MatchOptions>();
  const nameClaims = new Map<string, Set<string>>();
  for (const item of summary.items) {
    const previous = confirmedByItem.get(item.key);
    if (previous) {
      const currentIds = new Set(previous.map((link) => link.currentId));
      const candidates = scopedRows.filter(
        ({ node }) => currentIds.has(node.id) && node.kind === item.kind,
      );
      optionsByItem.set(
        item.key,
        candidates.length !== currentIds.size ||
          previous.some((link) => link.rootId !== rootId)
          ? { method: 'stale-link', previousCurrentIds: [...currentIds].sort() }
          : { method: 'confirmed', candidates },
      );
      continue;
    }

    const candidates = scopedRows.filter(
      ({ node }) => node.kind === item.kind && node.name === item.name,
    );
    optionsByItem.set(item.key, { method: 'exact-name', candidates });
    for (const { node } of candidates) addClaim(nameClaims, node.id, item.key);
  }

  const matches = new Map(
    [...optionsByItem].map(([key, options]) => [
      key,
      resolveMatch(key, options, confirmedClaims, nameClaims),
    ]),
  );
  const itemsByKey = new Map(summary.items.map((item) => [item.key, item]));
  const items = summary.items.map((item) => {
    const match = matches.get(item.key)!;
    const component = matchedComponent(match);
    const currentRow = component && rowsById.get(component.id);
    const recordedParent = currentRow?.parent;
    const parentKey = item.parentKey;
    const parentMatch =
      parentKey === null
        ? undefined
        : matchedComponent(matches.get(parentKey)!);
    const matchedParent =
      parentKey === null
        ? root
        : parentMatch && rowsById.get(parentMatch.id)?.node;
    const inventoryParent = {
      itemKey: parentKey,
      name:
        parentKey === null
          ? summary.scope.rootName
          : itemsByKey.get(parentKey)!.name,
      matchedCurrentId: matchedParent?.id ?? null,
    };
    const status = inventoryPlacementStatus(currentRow, matchedParent);
    const currentParent = recordedParent
      ? componentReference(recordedParent)
      : null;

    return {
      item: { ...item },
      match,
      placement: { status, inventoryParent, currentParent },
    } as const;
  });

  return {
    binding,
    scopeRoot: componentReference(root),
    provenance: {
      schemaVersion: summary.schemaVersion,
      snapshotKey: summary.snapshotKey,
      scope: { ...summary.scope },
      source: { ...summary.source },
    },
    items,
  };
}
