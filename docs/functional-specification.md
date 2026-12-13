# Functional specification

## Purpose

This specification defines the behaviour required for the MSP Azure Blueprint MVP. Requirement identifiers are stable references for implementation, tests, and release review.

## Actors

The MVP has no authenticated roles. The following labels describe responsibilities within an engagement:

- **Assessor:** records requirements, current-state evidence, and observations.
- **Architect:** defines and explains target-state decisions.
- **Reviewer:** challenges evidence, decisions, findings, and exceptions.
- **Delivery planner:** converts accepted gaps into implementation actions.

One person may perform several responsibilities.

## Functional requirements

### FR-001 Project lifecycle

The user can create, open, rename, duplicate, archive, delete, import, and export a project.

Acceptance conditions:

- Projects persist across browser restarts unless browser storage is cleared.
- Deletion requires explicit confirmation and identifies what will be removed.
- Import never overwrites an existing project silently.
- A duplicate receives new project and entity identifiers while preserving traceability to its origin.

### FR-002 Engagement context

The user can record the engagement purpose, customer alias, scope, business outcomes, constraints, stakeholders, assumptions, dependencies, and exclusions.

Acceptance conditions:

- A real customer name is optional.
- The application warns that exported files may contain sensitive architecture information.
- Requirements can be linked to decisions, findings, and actions.

### FR-003 Current-state assessment

The user can answer a guided set of questions for each assessment area.

Each answer supports:

- state;
- evidence strength;
- confidence;
- note;
- evidence reference;
- assessor and assessment date; and
- review status.

Acceptance conditions:

- `unknown` and `not assessed` remain distinct from `not implemented`.
- `not applicable` requires a rationale when the item is normally applicable.
- A user can save an incomplete assessment.
- Coverage reporting does not describe unanswered questions as failed controls.

### FR-004 Evidence register

The user can reference evidence without embedding production secrets or credentials.

Acceptance conditions:

- Evidence may be a note, sanitized attachment reference, URL, workshop statement, diagram reference, or observed configuration summary.
- The MVP records references and metadata; it does not need to store uploaded binary evidence.
- Evidence records include provenance and an optional review date.
- The interface warns against including access tokens, secrets, tenant exports, or personal data.

### FR-005 Target-state designer

The user can define a target landing-zone design across the assessment areas.

Acceptance conditions:

- Target decisions include rationale, alternatives, trade-offs, owner, and status.
- The target can be incomplete or contain unresolved decisions.
- The designer distinguishes platform landing-zone decisions from workload landing-zone requirements.
- The user can model management groups, subscriptions, their parent relationships, and high-level platform capabilities.

### FR-006 Decision and exception register

The user can record proposed, accepted, superseded, and rejected decisions, plus time-bound exceptions.

Acceptance conditions:

- A decision retains its history when superseded.
- An exception records its rationale, affected scope, residual risk, approver, and next review date.
- A suppressed recommendation remains visible in the decision history and report when requested.

### FR-007 Assessment coverage

The application shows how much of each design area has been assessed and how strong the supporting evidence is.

Acceptance conditions:

- Coverage is reported independently from risk severity.
- Evidence strength is not converted into a claim that a control is effective.
- Items excluded as not applicable are reported separately.

### FR-008 Validation engine

The application evaluates schema rules, completeness checks, platform constraints, advisory recommendations, and cross-domain consistency rules.

Acceptance conditions:

- Every result identifies the rule, ruleset version, affected entity, explanation, and remediation guidance.
- Platform-constraint rules include an authoritative source and source review date.
- Advisory recommendations are never presented as mandatory Azure limitations.
- Rule evaluation is deterministic.

### FR-009 Gap analysis

The application compares compatible current-state and target-state concepts and derives candidate gaps.

Acceptance conditions:

- A gap identifies its current value, target value, and comparison method.
- Missing current-state evidence creates an evidence gap, not an implementation failure.
- The user can add a manual gap where professional judgement is required.
- Derived gaps are regenerated without overwriting assessor-authored notes or dispositions.

### FR-010 Finding management

The user can review, edit permitted fields, accept, suppress, defer, or convert a candidate result into a governed finding.

Acceptance conditions:

- Derived facts remain separate from assessor-authored impact and context.
- Suppression requires a reason.
- Severity and confidence are separate fields.
- A finding links to evidence, affected scope, related decision, source rule, and remediation actions where available.

### FR-011 Remediation backlog

The user can convert findings and evidence gaps into actionable work items.

Acceptance conditions:

- Actions support priority, owner, status, effort band, prerequisites, dependencies, acceptance criteria, and notes.
- Priority is explainable and can be overridden with a rationale.
- A finding can require several actions, and one action can address several findings.
- The product does not invent delivery dates, monetary estimates, or owners.

### FR-012 Architecture visualisation

The application generates current, target, and difference views from the structured model.

Acceptance conditions:

- The view labels the state being displayed.
- A management group or subscription cannot appear under two parents in one state.
- The visualisation is navigable without relying only on colour.
- Visual edits, if supported, update the same domain model used by forms and reports.

### FR-013 Reporting

The user can generate a customer-readable report from the project.

Acceptance conditions:

- The report identifies assessment date, scope, evidence limitations, application version, schema version, and ruleset version.
- Current observations and target recommendations are visually and semantically distinct.
- The report includes unknowns, assumptions, exceptions, and accepted risks.
- A report can be printed or saved as PDF using standard browser capability.

### FR-014 Import and export

The application supports versioned project JSON, remediation CSV, and a decision-register export.

Acceptance conditions:

- Import validates structure and size before persisting data.
- Unsupported future schema versions are rejected safely with a useful message.
- Supported older versions migrate through tested, explicit transformations.
- Exported JSON can be reimported without losing authored data.

### FR-015 Templates and examples

The application provides fictional examples and starting profiles.

Acceptance conditions:

- Examples contain no real tenant, customer, employer, or subscription information.
- A template is copied into a new project and cannot be mutated globally.
- Templates state their intended scenario and limitations.

### FR-016 Guidance traceability

The user can see why a question or rule exists and where externally sourced guidance was reviewed.

Acceptance conditions:

- Source links open explicitly and do not transmit project content.
- Time-sensitive rules show a last-reviewed date.
- Source text is paraphrased unless a short quotation is necessary and permitted.

## Non-functional requirements

### NFR-001 Local-first operation

All core workflows function after the application has loaded without sending project data to a server.

### NFR-002 Static hosting

The production build is deployable to GitHub Pages without server-side routing or secrets.

### NFR-003 Accessibility

Core workflows target WCAG 2.2 AA. Keyboard access, focus visibility, semantic form labels, error association, and non-colour status cues are release requirements.

### NFR-004 Performance

Assessment and rule evaluation remain responsive for the supported MVP project limits. Long operations must expose progress or run outside the main interaction path.

### NFR-005 Resilience

Interrupted edits must not corrupt the last valid saved project. Failed imports must not modify existing projects.

### NFR-006 Explainability

No score, finding, or priority may appear without a discoverable explanation of its inputs and method.

### NFR-007 Portability

The project format is documented, versioned, and independent of browser storage implementation.

### NFR-008 Privacy

No telemetry, analytics, crash upload, or external AI processing is enabled by default in the MVP.

## Product decisions still requiring owner confirmation

- Final public product and repository name.
- Open-source licence.
- Whether v0.1 exports a separate Markdown decision register in addition to CSV.
- Public browser support claims beyond the automated browser coverage in the [testing strategy](testing-strategy.md).
- Whether project deletion uses a recoverable in-app archive before permanent removal.

