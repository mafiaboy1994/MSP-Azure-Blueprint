# Decision 0010. Compare accepted inventory observations across captures

- **Status** Proposed
- **Date** 13 December 2026

## Context

WP11 saves the observations an assessor explicitly accepts from each inventory summary. A saved capture can therefore omit an item that appeared in the input file. WP12 uses those saved captures for browser-local reassessment and preserves the evidence boundaries in [Decision 0009](0009-review-inventory-evidence-locally.md).

## Comparison contract

### Select a baseline and follow-up

- Select two distinct saved captures from one project and one stored binding. The binding consists of the source key, scope key, and project-local ID of the reviewed root. Match by these keys. Source and root labels are display text and may change between captures.
- The baseline must have an earlier declared UTC capture time than the follow-up. Refuse equal timestamps, the same capture twice, and pairs from different bindings or projects. Import order and the machine clock have no bearing on eligibility.
- Compare the saved evidence as it was captured. A later edit, move, or removal of the authored root or a linked current-state component leaves this historical comparison readable. The bound root ID records where the assessor originally reviewed the scope.

### Compare the accepted observations

Use only the saved observations associated with each selected capture by its snapshot key. Take the union of the two sets of item keys and order the results by ascending key. Pair observations by stable item key within the binding. Current-state links, display names, and parent placement play no part in establishing identity.

| Condition | Result |
| --- | --- |
| Same item key and kind on both sides, with equal names and parent keys | Unchanged across the two accepted observations. |
| Same item key and kind on both sides, with different names or parent keys | Show the observed rename, parent change, or both, with before and after values. |
| Same item key with different kinds | Flag an identity conflict for review. Leave rename and parent-change conclusions unset for that item. |
| Item key present on only one side | Identify the side with the accepted observation and show `No accepted observation` on the other side. Leave addition and removal conclusions unset. |

Compare names as stored and parents by stable parent key. A null parent key records direct placement under the bound scope root. Resolve a named parent from accepted observations in that same capture. If a non-null parent key has no accepted row there, show the recorded key with an unavailable parent name. A changed parent label at the same parent key does not establish a move.

### Preserve provenance and project state

When the assessor opens a comparison, pin it to one saved project revision. Read the binding, both selected captures, and their accepted observations from that revision. Use the same revision for the on-screen comparison and its printable handover, following [Decision 0007](0007-report-from-one-project-revision.md). Show the saved revision, the scope binding, and each capture's snapshot key, declared source, and capture time.

An assessor can reimport the same inventory file and accept more observations. This updates the project's accepted evidence while preserving the capture's key and digest. The open comparison and its printout continue to use the pinned revision. Reopening the pair against the newer saved revision uses the updated accepted evidence.

Exporting the pinned project revision and reimporting it must reproduce the comparison results and capture provenance from the exported evidence. Use the imported project's own revision and remapped local IDs. The current evidence model can supply the comparison inputs without a project schema change.

Treat the comparison as a read-only view of accepted evidence. Leave the current and target states, findings, remediation items, and evidence untouched. The assessor can use the differences to direct follow-up review. Live tenant access requires its own decision and security review.

## Northwind reassessment rehearsal

Import the [baseline capture](../fixtures/northwind-inventory.v1.json) and then the [follow-up capture](../fixtures/northwind-inventory-follow-up.v1.json) into a Northwind starter project. Use the same binding to **Northwind tenant root** for both. Accept all baseline observations. Accept all follow-up observations except `training-sandbox`, which is deliberately present in both input files. The two **Shared services** observations can be accepted without confirming a current-state link.

| Item key | Expected comparison |
| --- | --- |
| `existing-workloads` | Unchanged under the scope root. |
| `shared-orders-and-test` | Renamed from **Shared orders and test** to **Shared orders and staging**, with the same parent key. |
| `shared-services-a` | Moved from **Existing workloads** to the scope root and kept the same name. |
| `shared-services-b` | Unchanged under the scope root, even though it shares its name with `shared-services-a`. |
| `training-sandbox` | Accepted at baseline only. The follow-up records no accepted observation. |
| `training-validation` | Accepted at follow-up only. The baseline records no accepted observation. |

### Additional acceptance cases for the comparison slice

- **Cross-scope selection.** Save a copy of the follow-up with a different scope key. Keep the same source key, source and root labels, authored root, snapshot key, and capture time. In the same project, the original baseline and original follow-up form an eligible pair. Reject the original baseline paired with the copy, even though the follow-up snapshot key exists in both bindings.
- **Revision pinning.** Open the original pair with `training-sandbox` accepted at baseline only. Reimport the identical follow-up and accept `training-sandbox`. The open comparison and its printout still show `No accepted observation` on the follow-up side. Opening the pair against the newer revision shows `training-sandbox` on both sides as unchanged. Verify that both capture keys and digests are the same across the two project revisions.
- **Other cases.** Verify an unaccepted parent, a change of item kind, equal capture times, and a repeat import of the same selection. Round-trip the saved project with the original one-sided acceptance and verify that the same pair reproduces that result.
