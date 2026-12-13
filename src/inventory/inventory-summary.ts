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
const validator = new Validator(schema as Schema, '2020-12');
const knownPath =
  /^#(?:\/(?:format|schemaVersion|snapshotKey)|\/scope(?:\/(?:key|rootName))?|\/source(?:\/(?:key|kind|label|capturedAt))?|\/items(?:\/[0-9]{1,3}(?:\/(?:key|kind|name|parentKey))?)?)?$/;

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

function checkString(value: string, path: string): void {
  const normalized = value.normalize('NFKC');
  if (
    restrictedPatterns.some(
      (pattern) => pattern.test(value) || pattern.test(normalized),
    )
  ) {
    throw new InventoryValidationError('restricted-value', path);
  }
}

function checkStrings(summary: InventorySummary): void {
  checkString(summary.snapshotKey, '#/snapshotKey');
  checkString(summary.scope.key, '#/scope/key');
  checkString(summary.scope.rootName, '#/scope/rootName');
  checkString(summary.source.key, '#/source/key');
  checkString(summary.source.label, '#/source/label');

  summary.items.forEach((item, index) => {
    const path = '#/items/' + index;
    checkString(item.key, path + '/key');
    checkString(item.name, path + '/name');
    if (item.parentKey !== null) {
      checkString(item.parentKey, path + '/parentKey');
    }
  });
}

function checkRelationships(items: readonly InventorySummaryItem[]): void {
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
    if (
      item.parentKey !== null &&
      byKey.get(item.parentKey)?.kind !== 'managementGroup'
    ) {
      throw new InventoryValidationError(
        'invalid-parent',
        '#/items/' + index + '/parentKey',
      );
    }
  });

  const checked = new Set<string>();
  items.forEach((item, index) => {
    const chain = new Set<string>();
    let ancestor: InventorySummaryItem | undefined = item;
    while (ancestor && !checked.has(ancestor.key)) {
      if (chain.has(ancestor.key)) {
        throw new InventoryValidationError(
          'cyclic-parent',
          '#/items/' + index + '/parentKey',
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

  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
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

  const summary = input as InventorySummary;
  checkStrings(summary);
  checkRelationships(summary.items);
  return summary;
}
