# WP13 implementation plan contract

- **Status** Proposed
- **Plan format** `v1alpha1`

The first WP13 output is a browser-local Markdown handover for a delivery engineer. It records selected remediation actions, accepted target decisions, dependencies, and work still awaiting review. The [decision record](decisions/0011-derive-implementation-plans-from-saved-projects.md) explains the boundary between the plan and later IaC generation.

## Inputs

Use one validated saved project and its revision, following the [saved revision decision](decisions/0007-report-from-one-project-revision.md). The assessor chooses the actions to include and supplies the selections below. Resolve identifiers within that saved project.

| Selection field | Meaning |
| --- | --- |
| `actionId` | The ID of one saved remediation action. Include an action at most once. |
| `decisionId` | The ID of the selected target decision, or null when none has been selected. An implementation action needs an accepted decision to enter the planned sequence. |
| `operation` | `createManagementGroup` for a new management group proposed for draft scaffolding, or `manual` for work the engineer will handle separately. |
| `targetNodeId` | The ID of the selected target component, or null when no component is named. A management-group creation needs a target component. |

An empty selection, duplicate action selection, unknown action or non-null decision or target ID, or invalid operation fails the request before rendering. A valid reference to a proposed, unresolved, rejected, or superseded decision is shown as a blocker for implementation. A selected target component must be in the selected decision's recorded scope for implementation work to proceed. Keep the selected decision visible when its status or scope blocks work. An evidence-gathering action can be planned without a target decision and stays manual.

Use the recorded action's findings and the union of its requirement references and those on the selected decision as trace links. Preserve each linked finding and its recorded status. A finding or a comparison observation cannot supply an accepted design decision. Read the target topology and architecture mapping for the named component. A target component alone supplies no evidence that it is a new resource.

## Dependencies and status

Use the saved remediation dependency graph. Order selected actions so a selected prerequisite precedes any action that depends on it, including blocked actions. Break ties by ascending action ID. Treat an invalid graph as an invalid source project.

| Plan status | Rule |
| --- | --- |
| **Completed** | The action is recorded as completed. Keep it visible as a reference, and use its saved status to satisfy dependencies. |
| **Blocked** | The action is blocked or deferred, a required owner or acceptance criterion is missing, the implementation decision is missing or fails the status or scope check, or a prerequisite is unavailable. |
| **Included** | The action has the required information and any unfinished prerequisites appear earlier as included actions. This marks its place in the handover sequence. |

A completed prerequisite counts even when it is outside the selection. An unfinished prerequisite outside the selection blocks the dependant and remains visible by title, reference, and saved status. A selected blocked prerequisite also blocks the dependant. Carry blockers through the graph. Keep the source action status distinct from the plan status. The sequence describes delivery order and preserves any prerequisites that still need to be met.

Show **Draft scaffold candidate** only for an included implementation action explicitly selected as `createManagementGroup` with these recorded facts:

- the selected target is a management group in the accepted decision's scope;
- the target has an explicit addition mapping with no current component; and
- the target has a recorded parent in the target hierarchy.

Show every other item as **Manual**. For an included request for creation that falls outside the supported shape, show the reason it stays manual. The candidate label identifies work that a later generator can consider. This plan produces Markdown.

## Markdown handover

Use the title **Draft implementation plan** and record the project name and reference, saved revision, project schema, and plan format. List the actions in dependency order. Show the stable action reference, recorded status, plan status, delivery path, owner, selected target and recorded parent where applicable, selected decision and status where applicable, requirements, findings, dependencies, prerequisites, outcome, and acceptance criteria. Show blockers as separate bullets under the affected action. Render absent facts explicitly when they affect review.

Use stable references alongside labels. List references in ascending ID order. Render the same saved revision and selections deterministically without taking a time from the machine clock. Preserve the frozen revision from preview through download. Reopen against the newly saved revision to pick up changes. The plan is derived from saved records and introduces no project schema change.

Render project labels and authored notes as literal Markdown text. Escape markup and control characters in rendered fields, keep project text out of link targets and document structure, and review the plain-text download before sharing it. Limit the output to the handover fields. Refuse generation when a known credential pattern is detected in a field being exported. The browser generates the download locally.

## Northwind rehearsal

The [fictional input fixture](fixtures/northwind-implementation-plan.v1.json) wraps a valid saved project in `savedProject` and supplies the selections in `selections`. The wrapper is for testing the plan and the nested project uses the existing `v1alpha7` schema. The [expected Markdown handover](fixtures/northwind-implementation-plan.expected.md) shows the following outcomes:

- The selected management-group creation appears first even though the selection lists the move first. Its accepted scoped decision and explicit addition mapping make it a draft scaffold candidate.
- The dependent subscription move stays manual and blocked. Its decision is proposed and its deferred move-window confirmation is outside the selection.
- The confirmation remains visible as a prerequisite reference. It has its own recorded status and no generated action.

When the generator is implemented, also test repeated output from the same revision, selection reordering, reopening against a new revision, a completed prerequisite outside the selection, a blocked prerequisite within the selection, invalid selections, and authored text that needs escaping or rejection.
