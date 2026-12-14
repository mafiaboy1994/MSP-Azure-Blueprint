# Decision 0011. Derive implementation plans from saved projects

- **Status** Proposed
- **Date** 13 December 2026

## Context

The target design records decision status and scope. The remediation register records owners, acceptance criteria, and dependencies. WP12 adds a record of changes in accepted inventory evidence. A delivery engineer needs a reviewable handover that connects the selected actions to the saved design and makes blockers visible.

## Decision

Generate a draft plan from a single saved project revision and an explicit selection of actions, decisions, and target components. Keep the plan projection read-only. The [implementation plan contract](../implementation-plan.md) defines eligibility, ordering, provenance, and the Markdown handover. A [fictional Northwind input](../fixtures/northwind-implementation-plan.v1.json) and [expected handover](../fixtures/northwind-implementation-plan.expected.md) provide the first rehearsal.

The assessor explicitly selects a decision because a remediation action can reference several findings or requirements. The selection must be accepted, cover the target scope, and agree with any decision reference on a linked finding. A conflict blocks work and keeps the relevant decisions visible for review. The plan treats imported inventory and WP12 comparisons as evidence for review.

Order and propagate blockers through the saved action dependency IDs. Carry free-text prerequisites as delivery checks. Show the recorded current parent and target parent separately for matched components so a proposed move is clear in the handover.

The plan stays in the browser. Treat authored strings as untrusted when rendering the export. Preserve local references through handover, keep credentials outside the plan, and minimise copied project text. Use the existing project schema and pinned report-revision model. [Export provenance](0007-report-from-one-project-revision.md)

## Bicep preview

Use the same saved plan projection for a reviewable Bicep draft limited to explicitly selected new management groups. Require IDs and display names as parameters and tie each group to a parameter for an external parent or a reference to a generated parent. Keep authored strings in the Markdown handover. Withhold resources whose remaining prerequisites cannot be represented by generated groups. Compile the generated fictional previews locally in CI. [Microsoft Learn guidance](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-to-tenant#create-management-group)

Source reviewed 14 December 2026. Subscription moves and provisioning, policy assignments, and access assignments stay manual in the first WP13 handover. Tenant execution, approvals, and rollback are planned for WP14. [Connected-mode security requirements](../security.md#future-connected-capabilities)

## Consequences

A delivery engineer can review the order, scope, and source decision of each selected action. Blocked work remains visible without changing its saved status. Draft eligibility communicates scope for later generation. The app continues to store assessment, design, and remediation in their existing sections.
