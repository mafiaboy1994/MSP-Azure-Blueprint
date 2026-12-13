# Decision 0009. Review inventory evidence locally

- **Status** Proposed
- **Date** 13 December 2026

## Context

The first public alpha records current state and supporting evidence by hand. WP11 tests whether a small inventory summary can reduce that work while preserving the assessor’s judgement and the existing browser-local project model. The [local-first decision](0001-local-first-assess-design-plan.md) and [connected-mode security requirements](../security.md#future-connected-capabilities) set the conditions for any later tenant connection.

## Decision

Start with a file-based inventory summary and a fictional rehearsal. The summary is a separate, versioned input to an existing project. The app previews it in memory, then saves only the evidence the assessor explicitly accepts. Keep approval of live Azure access in a separate architecture and threat-model decision covering authentication, consent, tenant boundaries, permissions, data minimisation, retention, and errors.

### Inventory summary contract

| Field | Meaning |
| --- | --- |
| `format`, `schemaVersion` | Identify the inventory summary as `msp-azure-blueprint.inventory-summary` with version `v1alpha1`. This version belongs to the inventory contract and is independent of the project schema. |
| `snapshotKey` | A stable alias for one capture within the declared scope. A changed capture receives a new key. |
| `scope.key`, `scope.rootName` | A scope alias and display label for the root. The assessor selects the corresponding root in the current project. |
| `source.kind`, `source.label`, `source.capturedAt` | The declared source type and label and the UTC capture timestamp. This first contract accepts the `fictional` source type. |
| `items[].key`, `items[].kind`, `items[].name`, `items[].parentKey` | A stable item alias, a kind of `managementGroup` or `subscription`, a display name, and an in-file parent key. A null parent key means direct placement under the selected scope root. |

Use lower-case aliases of at most 64 characters made of letters, digits, and hyphens. Keep item aliases stable across captures from the same declared source. Treat names and source labels as text and limit them to 100 characters. Allow duplicate display names. Require unique item keys within a snapshot. A non-null parent must reference a management group in the same summary. Reject cycles and self-parenting.

### Correlation and saving

- Confirm the scope against the selected current-state root before offering matches. Reuse an explicitly confirmed item link from the same mapped scope and declared source where available. Otherwise, use exact kind and display name to suggest candidates within the scope.
- Flag multiple candidates, including when several observations suggest the same existing component. Let the assessor resolve the ambiguity. Once the item and parent candidates are known, show differing parent placements side by side.
- Keep unmatched inventory items as observations for review. Missing entries supply no evidence that a recorded component was removed. Imported observations retain their declared provenance separately from manual assessment answers.
- Save selected evidence through a single revision-checked project update. Retain the scope, snapshot and item aliases, source label, and capture date with the evidence. Preserve authored topology, assessment answers, target decisions, and their existing links.
- Use the mapped scope, declared source, snapshot key, and item key to identify one evidence entry. Retain a digest of the validated summary alongside accepted evidence. Build it from the allowed fields in a fixed order and sort items by key so formatting and row order have no effect. Compare the digest when a recorded snapshot key is reused. A different summary requires a new snapshot key before any new evidence can be saved.

### Import threat model

Use a bundled schema and explicit field validation before showing a preview. Limit input to 1 MiB and 240 items, bound the lengths of keys and labels, and reject unknown versions, extra fields, invalid timestamps, invalid relationships, and source keys that carry resource identifiers. The format carries aliases and summary metadata. Credentials, raw provider payloads, and external resource URLs are outside the contract.

Treat every file as untrusted, including files labelled fictional. Render strings as plain text and keep parsing and review in the browser. File content cannot choose a project scope, trigger a network request, or write project state. Invalid input, a cancelled review, and a failed revision check preserve the prior project revision. Only accepted evidence enters the saved project and its export.

## Northwind rehearsal

Use the [fictional Northwind inventory fixture](../fixtures/northwind-inventory.v1.json) with a fresh Northwind Cycle Works starter. Select **Northwind tenant root** in Current state. Before reviewing the fixture, add one reported current-state subscription named **Shared services** under **Existing workloads** to exercise the duplicate-name case.

| Inventory observation | Expected review |
| --- | --- |
| `existing-workloads` | The single recorded **Existing workloads** group is a suggested match and agrees on root placement. |
| `shared-orders-and-test` | The recorded **Shared orders and test** subscription is a suggested match. The inventory places it under **Existing workloads** and the starter records it directly under the root. |
| `shared-services-a` and `shared-services-b` | Both observations suggest the one **Shared services** component. Present the ambiguity for the assessor to resolve. |
| `training-sandbox` | The **Training sandbox** subscription is an unmatched new observation. |

## Consequences

The app retains its static, local-first execution model. The agreed inventory contract can be reviewed and tested before implementing the import UI. A project schema change to persist provenance will require an explicit version bump, migration and round-trip tests for existing alpha files, as described in the [data model](../data-model.md#versioning-and-migrations).
