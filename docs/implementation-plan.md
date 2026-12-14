# WP13 implementation plan contract

- **Status** Proposed
- **Plan format** `v1alpha1`

WP13 produces a browser-local Markdown handover and a limited Bicep preview for a delivery engineer. The handover records selected remediation actions, accepted target decisions, dependencies, and work still awaiting review. The [decision record](decisions/0011-derive-implementation-plans-from-saved-projects.md) explains the scope of both outputs.

## Inputs

Use one validated saved project and its revision, following the [saved revision decision](decisions/0007-report-from-one-project-revision.md). The assessor chooses the actions to include and supplies the selections below. Resolve identifiers within that saved project.

| Selection field | Meaning |
| --- | --- |
| `actionId` | The ID of one saved remediation action. Include an action at most once. |
| `decisionId` | The ID of the selected target decision, or null when none has been selected. An implementation action needs an accepted decision for an Included plan status. |
| `operation` | `createManagementGroup` for a new management group proposed for draft scaffolding, or `manual` for work the engineer will handle separately. |
| `targetNodeId` | The ID of the selected target component, or null when no component is named. A management-group creation needs a target component. |

Fail the request before rendering if the selection is empty, an action is selected twice, an operation is invalid, or a required or supplied non-null ID cannot be resolved in the saved project. A valid reference to a proposed, unresolved, rejected, or superseded decision is shown as a blocker for implementation. A selected target component must be in the selected decision's recorded scope for implementation work to proceed. Keep the selected decision visible when its status or scope blocks work. An evidence-gathering action can be planned without a target decision and stays manual.

For unfinished implementation work, collect the distinct non-null decision references on the action's linked findings. The selected decision must agree with each of those references. Block the action if any reference differs, including where the findings refer to several decisions. Report the conflicting decisions by ID, statement, and saved status. If the findings supply no decision references, use the explicit selection and apply the status and scope checks above.

Use the recorded action's findings and the union of its requirement references and those on the selected decision as trace links. Preserve each linked finding and its recorded status. A finding or a comparison observation cannot supply an accepted design decision. Read the target topology and architecture mapping for the named component. A target component alone supplies no evidence that it is a new resource.

## Dependencies and status

Use the saved remediation `dependencyIds` graph. Order selected actions so every selected dependency precedes its dependants, including blocked actions. When several actions have no remaining selected dependencies to order, take the one with the lowest action ID. Treat an invalid graph as an invalid source project.

| Plan status | Rule |
| --- | --- |
| **Completed** | The action is recorded as completed. Keep it visible as a historical reference and use its saved status to satisfy dependencies. |
| **Blocked** | The action is blocked or deferred, a required owner or acceptance criterion is missing, the implementation decision is missing, fails the status or scope check, or conflicts with a linked finding's decision, or a structured dependency is unavailable. |
| **Included** | The action has the required information and any unfinished structured dependencies appear earlier as included actions. This marks its place in the handover sequence. |

A completed dependency counts even when it is outside the selection. An unfinished dependency outside the selection blocks the dependant and remains visible by title, reference, and saved status. A selected blocked dependency also blocks the dependant. Propagate these blockers through `dependencyIds`. Keep the source action status distinct from the plan status.

Render the action's free-text `prerequisites` field as **Delivery checks** for the engineer. This text carries no dependency edges and has no effect on blocker propagation or action order. An **Included** action can still have delivery checks to complete.

Show **Draft scaffold candidate** only for an included implementation action explicitly selected as `createManagementGroup` with these recorded facts:

- the selected target is a management group in the accepted decision's scope;
- the target has an explicit addition mapping with no current component; and
- the target has a recorded parent in the target hierarchy.

Show every other item as **Manual**. For an included request for creation that falls outside the supported shape, show the reason it stays manual. The candidate label identifies work that the Bicep preview can consider.

## Markdown handover

Use the title **Draft implementation plan** and record the project name and reference, saved revision, project schema, and plan format. List the actions in dependency order. Show the stable action reference, recorded status, plan status, delivery path, owner, selected target and **Target parent** where applicable, selected decision and status where applicable, requirements, findings, dependencies, delivery checks, outcome, and acceptance criteria. Show blockers as separate bullets under the affected action. Render absent facts explicitly when they affect review.

For a target component matched to a current component, show the current component's parent as **Recorded current parent**. Read it from the saved current topology. Show **No recorded parent** if the matched current component has no parent relationship. Use the saved target topology for **Target parent**. A proposed move can therefore show two different parents.

Use stable references alongside labels. List references in ascending ID order. Render the same saved revision and selections deterministically without taking a time from the machine clock. Preserve the frozen revision from preview through download. Reopen against the newly saved revision to pick up changes. The plan is derived from saved records and introduces no project schema change.

Render project labels and authored notes as literal Markdown text. Escape markup and control characters in rendered fields, keep project text out of link targets and document structure, and review the plain-text download before sharing it. Limit the output to the handover fields. Refuse generation when a known credential pattern is detected in a field being exported. The browser generates the download locally.

## Preview and download

Open **Reports and exports** and choose **Create implementation plan** in the **Implementation plan** section. The **Share this revision** section shows the revision used by the customer report and its exports. The implementation plan reads the latest saved revision when it opens. The selections, previews and downloads all use the plan's displayed revision. Close and reopen the plan to use a later save.

Select the actions and their target components, design decisions and delivery operations. You can link a design decision to a manual evidence action for traceability.

Review the Markdown source and the Bicep outcomes before downloading. The Bicep preview maps generated parameter names to the saved target and parent. Blocker descriptions show saved names alongside their references. When every action is excluded from Bicep, review the reasons and download the Markdown handover if needed. Both filenames include the saved revision.

## Northwind rehearsal

The [fictional input fixture](fixtures/northwind-implementation-plan.v1.json) wraps a valid saved project in `savedProject` and supplies the selections in `selections`. The wrapper is for testing the plan and the nested project uses the existing `v1alpha7` schema. The [expected Markdown handover](fixtures/northwind-implementation-plan.expected.md) shows the following outcomes:

- The production management-group creation appears before the subscription move even though the move is first in the selection and has the lower action ID. Its accepted decision and explicit addition mapping make it a draft scaffold candidate. The note to confirm the parent stays visible as a delivery check.
- The subscription move shows the Northwind recorded root as its current parent and the production group as its target parent. It stays manual and blocked because its decision is proposed and its deferred move-window confirmation is outside the selection.
- The confirmation remains visible as a dependency reference with its own recorded status. The additional shared operations group stays blocked because its selected ownership decision conflicts with the linked finding's proposed creation decision, even though the selected decision is accepted and covers the same target.

Also test repeated output from the same revision, selection reordering, reopening against a new revision, a completed prerequisite outside the selection, a blocked prerequisite within the selection, invalid selections, and authored text that needs escaping or rejection.

## Bicep preview

Generate the preview from the same validated saved revision and selections as the Markdown handover. Reuse the plan's eligibility, ordering and blockers. Return the project reference and revision, an outcome for each selected action, and Bicep source when at least one management group can be previewed. Keep blocked, manual and completed actions in the review results and leave their resources out of the source. The Markdown handover remains the place to review authored labels, delivery checks and acceptance criteria.

The preview supports new management groups with an explicit addition mapping and an accepted creation decision. Treat a recorded tenant boundary or a matched management group as an external parent and require its management-group ID as a parameter. A new management-group parent must be generated in the same preview. Withhold the child if that parent is unconfirmed, ambiguous, missing or blocked. Withhold groups beyond Azure's six management-group levels below the tenant root and block any action that depends on them. [Management group hierarchy limits](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview#important-facts-about-management-groups)

Require unfinished structured prerequisites to have their own generated resource. An unfinished manual prerequisite blocks the dependent resource until its completion is saved. Completed prerequisites satisfy dependencies without adding resources. Use parent references and Bicep dependencies to preserve these relationships. Omit a redundant dependency when another generated prerequisite already enforces it. Withhold duplicate creation requests for the same target and items whose hierarchy and action dependencies cannot be ordered together.

Use tenant scope and the stable management-groups API. Require parameters for each new group's ID and display name, and share the parameter for an external parent used by several groups. Refuse the template as a whole if it needs more than 256 parameters and ask for a smaller selection. Preserve the recorded reasons for items that were already blocked. Map generated symbols and parameters to local target references in the preview result. [Bicep parameter limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/parameters)

The group ID and external parent ID parameters enforce Azure's 1–90 character length. Check that supplied IDs start with a letter or digit, use only letters, digits, hyphens, underscores, periods or parentheses, and end with a character other than a period. The preview leaves character checks and identity verification to the delivery review. Keep authored labels, notes and Azure identifiers out of the source. Confirm the parent, prerequisites and that new group IDs are unused before any delivery work. [Management group naming rules](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/resource-name-rules#microsoftmanagement)

The preview and its compile check require no Azure connection or deployment. [Tenant-scope Bicep](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-to-tenant#create-management-group) · [Management groups API](https://learn.microsoft.com/en-us/azure/templates/microsoft.management/2020-05-01/managementgroups) · [Bicep dependencies](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/resource-dependencies)

Source reviewed 14 December 2026. The [expected Northwind Bicep](fixtures/northwind-implementation-plan.expected.bicep) contains only the production management group. The move and the shared operations group remain visible as blocked actions in the preview result. The Quality workflow compiles generated fictional previews using the pinned Bicep CLI. Set `BICEP_CLI_PATH` to the CLI executable to run the same compile check locally. [Bicep build command](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/bicep-cli#build)
