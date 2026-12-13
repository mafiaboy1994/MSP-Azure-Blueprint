import { containsMarkup } from '../plain-text';
import { Validator, type Schema } from '@cfworker/json-schema';
import schema from './inventory-summary.v1alpha1.schema.json' with { type: 'json' };

declare const validatedSummary: unique symbol;

export interface InventorySummaryItem {
  readonly key: string;
  readonly kind: 'managementGroup' | 'subscription';
  readonly name: string;
  readonly parentKey: string | null;
}

export interface InventorySummary {
  readonly [validatedSummary]: true;
  readonly format: 'msp-azure-blueprint.inventory-summary';
  readonly schemaVersion: 'v1alpha1';
  readonly snapshotKey: string;
  readonly scope: {
    readonly key: string;
    readonly rootName: string;
  };
  readonly source: {
    readonly key: string;
    readonly kind: 'fictional';
    readonly label: string;
    readonly capturedAt: string;
  };
  readonly items: readonly InventorySummaryItem[];
}

const errorMessages = {
  'file-too-large': 'The inventory summary exceeds the 1 MiB file limit.',
  'invalid-json': 'The inventory summary must be a readable UTF-8 JSON file.',
  'invalid-schema':
    'The file does not match the v1alpha1 inventory summary schema.',
  'restricted-value': 'This field contains a restricted value or character.',
  'duplicate-field': 'Each inventory object field may appear only once.',
  'duplicate-item': 'Each inventory item needs a unique key.',
  'invalid-parent':
    'The parent key must refer to a management group in this summary.',
  'cyclic-parent': 'The inventory hierarchy contains a parent cycle.',
  'invalid-root':
    'Select an existing tenant or management group from the current architecture.',
  'missing-bound-root':
    'The previously bound root is missing or no longer eligible.',
  'different-bound-root':
    'The selected root differs from the previously bound root.',
  'unknown-selection': 'Choose an observation from this inventory summary.',
  'duplicate-selection': 'An inventory observation can be selected only once.',
  'changed-snapshot':
    'This snapshot key already identifies different content. Give this capture a new key.',
  'inconsistent-snapshot':
    'Saved inventory evidence disagrees with this capture. Check the saved project before continuing.',
  'different-accepted-link':
    'A confirmed link can be replaced here when its previous component is stale.',
  'invalid-evidence-link':
    'Choose a current component of the same kind within the bound scope.',
  'duplicate-binding': 'This source and scope already have multiple bindings.',
} as const;

export class InventoryValidationError extends Error {
  constructor(
    readonly code: keyof typeof errorMessages,
    readonly path: string,
  ) {
    super(errorMessages[code]);
    this.name = 'InventoryValidationError';
  }
}

const maxFileBytes = 1024 * 1024;
export const MAX_INVENTORY_ITEMS = schema.properties.items.maxItems;
const validator = new Validator(schema as Schema, '2020-12');
const knownPath =
  /^#(?:\/(?:format|schemaVersion|snapshotKey)|\/scope(?:\/(?:key|rootName))?|\/source(?:\/(?:key|kind|label|capturedAt))?|\/items(?:\/[0-9]{1,3}(?:\/(?:key|kind|name|parentKey))?)?)?$/;

type JsonContainer =
  | { kind: 'object'; keys: Set<string>; currentKey: string }
  | { kind: 'array'; index: number };

function duplicateFieldPath(json: string): string | undefined {
  // JSON.parse has already checked syntax. Walk the original tokens because
  // duplicate fields no longer exist in the parsed object.
  const containers: JsonContainer[] = [];
  const markers = /["{},[\]]/g;

  for (let marker = markers.exec(json); marker; marker = markers.exec(json)) {
    const container = containers.at(-1);

    switch (marker[0]) {
      case '{':
        containers.push({ kind: 'object', keys: new Set(), currentKey: '' });
        break;
      case '[':
        containers.push({ kind: 'array', index: 0 });
        break;
      case '}':
      case ']':
        containers.pop();
        break;
      case ',':
        if (container?.kind === 'array') {
          container.index += 1;
        }
        break;
      case '"': {
        let end = markers.lastIndex;
        while (end < json.length && json[end] !== '"') {
          end += json[end] === '\\' ? 2 : 1;
        }
        markers.lastIndex = end + 1;

        if (container?.kind !== 'object') {
          break;
        }
        let next = end + 1;
        while (/\s/.test(json[next] ?? '')) {
          next += 1;
        }
        if (json[next] !== ':') {
          break;
        }

        const key = JSON.parse(json.slice(marker.index, end + 1)) as string;
        if (container.keys.has(key)) {
          // Only schema fields up to the item-object level can be reported.
          if (containers.length > 3) {
            return '#';
          }
          const segments = containers
            .slice(0, -1)
            .map((parent) =>
              parent.kind === 'array'
                ? String(parent.index)
                : parent.currentKey,
            );
          segments.push(key);
          const path =
            '#/' +
            segments
              .map((segment) =>
                segment.replaceAll('~', '~0').replaceAll('/', '~1'),
              )
              .join('/');
          return knownPath.test(path) ? path : '#';
        }
        container.keys.add(key);
        container.currentKey = key;
        break;
      }
    }
  }

  return undefined;
}

const restrictedPatterns = [
  /[\p{Cc}\p{Cf}]/u,
  /[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/i,
  /\b(?:tenants|subscriptions|managementgroups|resourcegroups|providers)[/\\]/i,
  /\b(?:[a-z][a-z0-9+.-]*:\/\/|(?:https?|ftps?|file|blob|data|javascript|mailto|tel|wss?):\S)/i,
  /\bbearer\s+\S/i,
  /-----BEGIN (?:[A-Z]+ )*(?:PRIVATE KEY|CERTIFICATE)-----/i,
  /\b(?:client[-_ ]?secret|account[-_ ]?key|shared[-_ ]?access[-_ ]?(?:key|signature)|(?:access|refresh|id|sas)[-_ ]?token|api[-_ ]?key|secret|password|token|sig)["']?\s*[:=]\s*\S/i,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
];

export function assertInventoryString(value: string, path: string): void {
  const normalized = value.normalize('NFKC');
  if (
    containsMarkup(value) ||
    restrictedPatterns.some(
      (pattern) => pattern.test(value) || pattern.test(normalized),
    )
  ) {
    throw new InventoryValidationError('restricted-value', path);
  }
}

function checkStrings(summary: InventorySummary): void {
  assertInventoryString(summary.snapshotKey, '#/snapshotKey');
  assertInventoryString(summary.scope.key, '#/scope/key');
  assertInventoryString(summary.scope.rootName, '#/scope/rootName');
  assertInventoryString(summary.source.key, '#/source/key');
  assertInventoryString(summary.source.label, '#/source/label');

  summary.items.forEach((item, index) => {
    const path = '#/items/' + index;
    assertInventoryString(item.key, path + '/key');
    assertInventoryString(item.name, path + '/name');
    if (item.parentKey !== null) {
      assertInventoryString(item.parentKey, path + '/parentKey');
    }
  });
}

export function checkInventoryRelationships(
  items: readonly InventorySummaryItem[],
  { allowUnselectedParents = false } = {},
): void {
  const byKey = new Map<string, InventorySummaryItem>();
  items.forEach((item, index) => {
    if (byKey.has(item.key)) {
      throw new InventoryValidationError(
        'duplicate-item',
        '#/items/' + index + '/key',
      );
    }
    byKey.set(item.key, item);
  });

  items.forEach((item, index) => {
    if (item.parentKey === null) return;
    const parent = byKey.get(item.parentKey);
    if (!parent && allowUnselectedParents) return;
    if (parent?.kind !== 'managementGroup') {
      throw new InventoryValidationError(
        'invalid-parent',
        '#/items/' + index + '/parentKey',
      );
    }
  });

  const checked = new Set<string>();
  items.forEach((item) => {
    const chain = new Set<string>();
    let ancestor: InventorySummaryItem | undefined = item;
    while (ancestor && !checked.has(ancestor.key)) {
      if (chain.has(ancestor.key)) {
        throw new InventoryValidationError(
          'cyclic-parent',
          '#/items/' + items.indexOf(ancestor) + '/parentKey',
        );
      }
      chain.add(ancestor.key);
      ancestor =
        ancestor.parentKey === null ? undefined : byKey.get(ancestor.parentKey);
    }
    chain.forEach((key) => checked.add(key));
  });
}

export async function readInventorySummary(
  file: Pick<Blob, 'size' | 'arrayBuffer'>,
): Promise<InventorySummary> {
  if (file.size > maxFileBytes) {
    throw new InventoryValidationError('file-too-large', '#');
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new InventoryValidationError('invalid-json', '#');
  }
  if (bytes.byteLength > maxFileBytes) {
    throw new InventoryValidationError('file-too-large', '#');
  }

  let json: string;
  let input: unknown;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    input = JSON.parse(json);
  } catch {
    throw new InventoryValidationError('invalid-json', '#');
  }

  const result = validator.validate(input);
  if (!result.valid) {
    // Schema diagnostics may contain untrusted field names and values.
    const path = result.errors
      .map((error) => error.instanceLocation)
      .reverse()
      .find((location) => knownPath.test(location));
    throw new InventoryValidationError('invalid-schema', path ?? '#');
  }

  const duplicatePath = duplicateFieldPath(json);
  if (duplicatePath !== undefined) {
    throw new InventoryValidationError('duplicate-field', duplicatePath);
  }

  const summary = input as InventorySummary;
  checkStrings(summary);
  checkInventoryRelationships(summary.items);
  return summary;
}
