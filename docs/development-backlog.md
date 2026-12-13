# Development backlog

## Delivery approach

The MVP is divided into work packages with independently testable outcomes. A work package is complete only when its acceptance criteria, tests, and documentation are satisfied.

No work package authorizes committing, pushing, publishing, or deploying changes without an explicit user request.

## WP00 — Product foundation

**Status:** Draft complete; awaiting owner review.

Deliverables:

- product vision and boundary;
- MVP scope;
- functional and non-functional requirements;
- assessment framework;
- initial data model;
- application architecture;
- validation classification and candidate rules;
- reporting and export requirements;
- security and privacy baseline;
- testing strategy;
- roadmap and product decision record; and
- repository instructions.

Acceptance criteria:

- Current state, target state, gap, and remediation are defined as distinct concepts.
- Unknown information is not treated as automatic non-compliance.
- The eight Azure Landing Zone design areas are represented.
- Workload Well-Architected reviews are explicitly bounded.
- The product is distinguished from Microsoft Azure Blueprints.
- MVP inclusions and exclusions are unambiguous.
- Open owner decisions are visible rather than silently assumed.

## WP01 — Application foundation

**Status:** Implemented and verified locally. The workflow is ready for its first GitHub Actions run.

Outcome: a deployable static application shell and automated quality baseline.

Scope:

- React, TypeScript, and Vite setup;
- accessible application shell and navigation;
- static-host-compatible routing and base path;
- lint, format, type-check, unit-test, and build scripts;
- CI quality workflow;
- error boundary and unavailable-storage handling;
- initial design tokens and responsive layout; and
- fictional placeholder content only.

Acceptance criteria:

- Production build works under a repository subpath.
- Core routes work with keyboard navigation and browser refresh.
- Quality scripts run locally and in CI.
- No backend, telemetry, Azure SDK, or runtime secret is present.

## WP02 — Project model and local persistence

**Status:** Implemented and verified locally.

Outcome: users can create, save, reopen, duplicate, archive, delete, import, and export versioned projects.

Scope:

- `v1alpha1` JSON Schema;
- domain entities and invariants;
- IndexedDB repository adapter;
- project dashboard;
- safe JSON import and export;
- size limits and validation errors;
- migration infrastructure; and
- round-trip tests.

Acceptance criteria:

- Authored data survives refresh and export/import.
- Invalid imports cannot modify stored projects.
- Unsupported future versions fail safely.
- Destructive actions require explicit confirmation.

## WP03 — Engagement context and current-state assessment

**Status:** Implemented and verified locally.

Outcome: an assessor can record requirements and complete a partial, evidence-aware assessment.

Scope:

- assessment catalogue for all design areas;
- engagement requirements and scope;
- response, evidence, confidence, and review controls;
- coverage and evidence-quality views;
- unknown and not-applicable workflows; and
- fictional brownfield fixture.

Acceptance criteria:

- Incomplete assessments save successfully.
- Unknown, absent, partial, and not-applicable remain distinct.
- Coverage and risk are not collapsed into one score.
- Evidence metadata is retained and reportable.

## WP04 — Target-state designer and decision register

**Status:** Implemented and verified locally.

Outcome: an architect can define and review a target landing zone.

Scope:

- guided target decisions by design area;
- management-group and subscription model;
- platform capability and workload landing-zone model;
- decision rationale, alternatives, and trade-offs;
- requirements traceability;
- unresolved-decision workflow; and
- exception register.

Acceptance criteria:

- Target state never appears as an observed current state.
- Topology invariants prevent multiple parents and cycles.
- Exceptions record residual risk and review date.
- The target can remain incomplete without corrupting the project.

## WP05 — Validation and gap engine

**Status:** Implemented and verified locally.

Outcome: the product produces deterministic, explainable results.

Scope:

- normalized fact model;
- versioned ruleset;
- schema, completeness, constraint, advisory, and cross-domain rules;
- three-valued evaluation;
- current-to-target correlation;
- evidence, decision, implementation, and configuration gaps;
- rule explanations and source metadata; and
- comprehensive rule fixtures.

Acceptance criteria:

- Fixed inputs and ruleset produce identical results.
- Unknown data normally produces evidence or coverage results.
- Platform constraints and recommendations are visibly distinct.
- Regeneration preserves authored dispositions and context.

## WP06 — Architecture visualisation

**Status:** Implemented and verified locally.

Outcome: users can understand the current, target, and changed topology.

Scope:

- [rendering technology decision](decisions/0005-architecture-projection-and-print.md);
- management-group and subscription tree;
- platform capability relationships;
- state selector and difference view;
- accessible structured alternative; and
- export-ready diagram rendering.

Acceptance criteria:

- Diagrams are generated from the same domain model as forms.
- State is always labelled and not conveyed only through colour.
- Keyboard and text alternatives cover core information.
- Large supported topologies remain usable.

## WP07 — Findings and remediation planning

**Status:** Implemented and verified locally.

Outcome: assessors can govern findings and create an implementation backlog.

Scope:

- finding triage and dispositions;
- severity and confidence;
- suppression and exception linkage;
- remediation actions;
- priorities, effort bands, dependencies, owners, and status;
- evidence-gathering actions; and
- backlog views and filters.

Acceptance criteria:

- Suppression requires a reason.
- Priority is explainable and overridable with rationale.
- The product does not invent owners, dates, cost, or effort.
- Dependencies and many-to-many finding/action links persist.

## WP08 — Reporting and exports

**Status:** Implemented and verified locally.

Outcome: users can hand off a portable project, customer-readable report, decision register, and delivery backlog.

Scope:

- print-optimised report;
- architecture visuals and alternatives;
- CSV backlog with formula-injection defence;
- decision-register export;
- provenance and limitations;
- stable JSON ordering where practical; and
- report and export tests.

Acceptance criteria:

- Reports distinguish observation, aspiration, recommendation, and unknown.
- Exports identify application, schema, catalogue, and ruleset versions.
- Report generation introduces no unsupported claims.
- CSV files open safely in common spreadsheet tools.

## WP09 — Templates, hardening, and usability

**Status:** Implemented with local verification. Public release gates are tracked in WP10.

Outcome: the complete MVP is understandable and safe for a first-time user.

Scope:

- empty, greenfield, and brownfield starting profiles;
- onboarding and contextual help;
- accessibility review;
- malicious-import testing;
- responsive and supported-browser review;
- performance and storage-limit handling;
- privacy notice and vulnerability reporting; and
- documentation alignment.

Acceptance criteria:

- A new user can complete the fictional brownfield journey.
- Templates contain fictional data only.
- Core workflows meet the agreed accessibility baseline.
- Security and privacy release gates pass.

## WP10 — Release readiness

**Status:** Candidate review in progress. [Release evidence and approval gates](release-readiness.md)

Outcome: evidence supports a decision on public v0.1 release.

Scope:

- independent functional and code review;
- full fictional engagement rehearsal;
- rules and source-link review;
- licence and attribution review;
- clean-room and sensitive-data review;
- release documentation;
- deployment rehearsal; and
- known-limitations register.

Acceptance criteria:

- All v0.1 requirements are implemented or explicitly deferred.
- Automated and manual release gates pass.
- No customer, employer, secret, or proprietary data is present.
- Licence and public-release approval are confirmed.
- Product limitations and preview status are clear.

## WP11 — Optional read-only Azure discovery and evidence correlation

**Status** Scope and architecture proposed.

Outcome: an assessor can review a small inventory summary against the current state and attach selected observations as evidence with traceable provenance.

### First slice

- Review the [proposed architecture decision and inventory contract](decisions/0009-review-inventory-evidence-locally.md).
- Review the [fictional Northwind inventory fixture](fixtures/northwind-inventory.v1.json) and its expected outcomes against the existing Northwind starter.
- Agree on the import validation, scope matching, and save boundaries before starting the import UI.

### Implementation scope

- Start with browser-local file review for management groups, subscriptions, and their parent relationships.
- Show suggested matches, ambiguous matches, new observations, and parent differences before any save.
- Allow the assessor to accept selected observations as current-state evidence. Carry the source, scope, and capture date through the evidence register, report, and portable project JSON.
- Gate live read-only discovery on a separate architecture and threat-model review. Reassessment history and drift comparison belong to WP12. [Connected-mode security requirements](security.md#future-connected-capabilities)

### Acceptance criteria

- The Northwind rehearsal shows an agreeing match, an ambiguous match, a parent conflict, and an unmatched observation. The assessor can explain each outcome and choose which evidence to save.
- Saving accepted evidence preserves authored assessment answers, topology, and target decisions. Reimporting the same summary creates no duplicate evidence.
- Stable source and scope aliases preserve the selected root when display labels change. A different or deleted bound root is rejected before matching.
- Inventory files containing a copied provider path, a GUID-shaped ID, a URL, or a credential pattern in an allowed text field are rejected before preview. Rejection, cancellation, and failed saves leave the stored project revision intact.
- Export and reimport preserve the binding, confirmed component links, and evidence provenance. Existing v0.1 project files remain readable with explicit migration tests if the project schema changes.

## WP12 — Drift comparison and reassessment lifecycle

**Status** Scope and comparison contract proposed.

Outcome: an assessor can compare accepted evidence from an earlier and later capture of the same inventory scope and identify changes that warrant review.

### First slice

- Review the [proposed comparison contract](decisions/0010-compare-accepted-inventory-observations.md) and its evidence and scope boundaries.
- Review the [fictional Northwind follow-up capture](fixtures/northwind-inventory-follow-up.v1.json) alongside the WP11 baseline. The rehearsal covers stable identity across renames and parent moves, duplicate display names, and observations accepted on only one side.

### Later slices

- Build a deterministic comparison of two saved captures on the same scope binding.
- Let assessors choose a baseline and follow-up in **Architecture → Current** and review the results. Carry the two captures and their provenance into the printable handover.
- Check the Northwind rehearsal, cross-scope rejection, unchanged authored state and findings, and reproducibility after project export and reimport.

## WP13 — IaC scaffolding and implementation-plan generation

**Status** Scope and handover contract proposed.

Outcome: a delivery engineer can review selected remediation work, its order and blockers, and the decisions that justify it.

### First slice

- Review the [implementation plan contract](implementation-plan.md) and [architecture decision](decisions/0011-derive-implementation-plans-from-saved-projects.md).
- Rehearse the [fictional Northwind input](fixtures/northwind-implementation-plan.v1.json) against the [expected Markdown handover](fixtures/northwind-implementation-plan.expected.md).

### Later slices

- Generate the dependency-ordered Markdown handover from one saved project revision.
- Add a draft Bicep scaffold for explicitly selected new management groups with required parameters and local compilation checks in CI.
- Rehearse determinism, blocked prerequisites, out-of-scope work, and safe export of authored text.

## Deferred work packages

- **WP14:** Controlled deployment, approvals, and audit.
- **WP15:** Shared MSP Blueprint portfolio integrations.

Each deferred package requires a new scope and security review before implementation.

