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
| `scope.key`, `scope.rootName` | A stable scope alias within the declared source and a display label for the root. |
| `source.key`, `source.kind`, `source.label`, `source.capturedAt` | A stable source alias, the declared source type and display label, and the UTC capture timestamp. This first contract accepts the `fictional` source type. |
| `items[].key`, `items[].kind`, `items[].name`, `items[].parentKey` | A stable item alias, a kind of `managementGroup` or `subscription`, a display name, and an in-file parent key. A null parent key means direct placement under the selected scope root. |

Use lower-case aliases of at most 64 characters made of letters, digits, and hyphens. Keep item aliases stable across captures from the same source and scope. Treat names and source labels as text and limit them to 100 characters. Allow duplicate display names. Require unique item keys within a snapshot. A non-null parent must reference a management group in the same summary. Reject cycles and self-parenting.

### Scope binding

The pair `(source.key, scope.key)` identifies a declared inventory scope within the current project. On first use, the assessor checks the declared scope and explicitly binds the pair to an existing current-state root. Store the selected root’s current-state component ID in the project. The source and root labels are display text. Renaming either label in a later capture preserves the binding.

Keep the proposed binding in memory until the assessor saves evidence. Before offering matches on a repeat import, require the stored root to exist and agree with the selected root. A different or deleted root blocks the import. Rebinding requires a separate, explicit review. These keys describe the supplied summary. The assessor confirms what scope it represents.

### Correlation and saving

- Within the binding, reuse a confirmed link for an item key only while its current component still exists under the bound root. Flag a stale link for explicit resolution. For an item without a confirmed link, use exact kind and display name to suggest candidates within that root.
- Flag multiple candidates, including when several observations suggest the same existing component. Let the assessor resolve the ambiguity. Once the item and parent candidates are known, show differing parent placements side by side.
- Keep unmatched items as observations for review. Missing entries supply no evidence that a recorded component was removed. Imported observations retain their declared provenance separately from manual assessment answers.
- Save the binding and selected evidence in one revision-checked project update. Retain the stable keys, source label, capture date, and any confirmed component ID with accepted evidence. Preserve authored topology, assessment answers, target decisions, and their existing links.
- Use the binding, snapshot key, and item key to identify one evidence entry. Digest the validated summary with fields in a fixed order and items sorted by key. If a recorded snapshot key is reused with changed content, including edited labels in that capture, require a new key. Formatting and item order have no effect on the digest.
- Retain stable source, scope, snapshot, and item keys through export and reimport. When importing or duplicating as a separate project, remap the bound root and any confirmed component ID using the same project-local ID remapping as other references.

### Import threat model

Treat every file as untrusted, including files labelled fictional. Apply these checks before offering a scope binding or building a preview.

1. Bound the file to 1 MiB. Parse JSON, validate against the bundled versioned schema, and limit the summary to 240 items. Reject unknown versions, extra or duplicate fields, invalid timestamps, and invalid relationships.
2. Reject control and formatting characters in aliases and labels. Scan every allowed string, including labels and names, for restricted values in both its original form and a Unicode-normalised validation copy. Look for GUID-shaped identifiers, raw provider resource paths, absolute URLs, and recognisable credential patterns such as bearer tokens, private-key blocks, and secret assignments. Match embedded values as well as a value that fills the field. These checks cover known patterns. Source preparation still requires sanitised aliases and labels.
3. Reject the entire file before preview on any failure. Report the field path and the category of the problem without echoing the field value. Discard the input from the review flow and keep it out of logs, saved projects, and exports.

Render accepted strings as plain text and keep parsing and review in the browser. File content cannot choose a project scope, trigger a network request, or write project state. Invalid input, a cancelled review, and a failed revision check preserve the prior project revision. Only accepted evidence and its binding enter the saved project and its export.

## Northwind rehearsal

Use the [fictional Northwind inventory fixture](../fixtures/northwind-inventory.v1.json) with a fresh Northwind Cycle Works starter. In **Architecture → Current**, add one reported subscription named **Shared services** under **Existing workloads** to exercise the duplicate-name case. During the planned import review, bind `northwind-training-inventory` and `northwind-training` to **Northwind tenant root**.

| Inventory observation | Expected review |
| --- | --- |
| `existing-workloads` | The single recorded **Existing workloads** group is a suggested match and agrees on root placement. |
| `shared-orders-and-test` | The recorded **Shared orders and test** subscription is a suggested match. The inventory places it under **Existing workloads** and the starter records it directly under the root. |
| `shared-services-a` and `shared-services-b` | Both observations suggest the one **Shared services** component. Present the ambiguity for the assessor to resolve. |
| `training-sandbox` | The **Training sandbox** subscription is an unmatched new observation. |

## Consequences

The app retains its static, local-first execution model. The agreed inventory contract can be reviewed and tested before implementing the import UI. A project schema change to persist provenance will require an explicit version bump, migration and round-trip tests for existing alpha files, as described in the [data model](../data-model.md#versioning-and-migrations).
