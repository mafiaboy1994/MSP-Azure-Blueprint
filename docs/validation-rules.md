# Validation rules

## Objective

Validation makes the project more reliable without presenting architectural judgement as absolute platform truth.

Every rule belongs to a declared classification and produces an explainable result.

## Rule classifications

### Schema constraint

Checks whether project data is structurally valid. Examples include missing identifiers, invalid enum values, and broken references.

### Platform constraint

Represents documented Azure behaviour or a service limit. It must include an authoritative source, source review date, and rule version.

### Completeness check

Identifies missing information or unresolved target decisions. It does not claim the Azure environment is misconfigured.

### Recommended practice

Represents architectural guidance that can have valid exceptions. It must be labelled advisory and support rationale or suppression.

### Cross-domain consistency

Checks whether two or more authored decisions conflict. These rules describe project consistency rather than live Azure truth.

### Engagement policy

An optional assessor- or MSP-defined standard. It must not be presented as a Microsoft requirement.

## Result levels

- `blocker`: the project or proposed design cannot be processed or implemented as represented.
- `high`: material risk requiring explicit review before design approval.
- `medium`: important weakness, conflict, or missing decision.
- `low`: improvement or localized concern.
- `information`: context, coverage, or follow-up without a risk conclusion.

Severity is separate from confidence. A high-severity result based on incomplete evidence can have low confidence.

## Rule definition

Each rule contains:

| Field | Purpose |
| --- | --- |
| `id` | Stable namespaced identifier. |
| `version` | Rule-content version. |
| `title` | Short result title. |
| `classification` | One of the defined rule classes. |
| `designAreas` | Relevant assessment areas. |
| `appliesWhen` | Explicit applicability conditions. |
| `evaluate` | Pure deterministic evaluation. |
| `severity` | Default result level. |
| `message` | Explanation of the detected condition. |
| `recommendation` | Suggested next action. |
| `sources` | Authoritative or advisory references. |
| `sourceReviewedAt` | Date the external guidance was checked. |
| `introducedIn` | Ruleset version. |

## Implemented in WP05

Ruleset `1.0.0` checks schema-safe parent references, Azure management-group depth, assessment coverage, agreed business outcomes, subscription ownership and purpose, traceability for must-have requirements, evidence for recorded observations, platform/workload placement consistency, shared capability ownership, and exception review dates. The hierarchy check excludes the tenant root and subscriptions from the six-level count. An unplaced branch within that count has undetermined final depth. [Microsoft management-group limits](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview)

Checks return clear, triggered, or undetermined. Each result identifies the input records, rule version, evaluation date, and guidance. The app derives its results from structured records and explicit comparisons. Additional checks can be added as the project model captures the facts they need.

Gap analysis requires an assessor to link a question to a target decision. An active decision can remain open while its current-state evidence is checked. An accepted decision, applicable question, and supported answer are required before the engine reports a confirmed implementation or configuration difference.

## Initial candidate rules

The following rules define the initial catalogue direction. Exact identifiers and tests will be created with the executable ruleset.

### Structural and platform constraints

- A current or target management-group hierarchy must be acyclic.
- A management group or subscription has only one direct parent within a hierarchy.
- The hierarchy must not exceed the documented management-group depth.
- Management groups and subscriptions in one hierarchy belong to one Microsoft Entra tenant.
- Every relationship references entities in the same project state unless it is an explicit current-to-target correlation.

Microsoft currently documents one parent per management group or subscription and a hierarchy depth of root plus six management-group levels in [Organize your resources with management groups](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview), reviewed 12 December 2026.

### Completeness checks

- The engagement has no agreed business outcome.
- A required design area remains not assessed.
- An assessment item is marked not applicable without rationale.
- The target hierarchy contains a subscription with no stated owner or purpose.
- A target decision has no owner or remains unresolved at design approval.
- A high-impact requirement is not linked to a target decision.
- A current-state claim marked implemented has no evidence reference or explanatory note.

### Cross-domain consistency checks

- Central logging is selected but no ownership, retention, or access decision exists.
- A private connectivity requirement exists but no DNS and routing decisions are recorded.
- Multi-region recovery is required but the target design names only one permitted region without an exception.
- Subscription vending is selected but no identity, approval, governance-baseline, or decommissioning process is defined.
- A policy-as-code target is selected but no repository, promotion, testing, or exemption lifecycle is defined.
- A workload landing zone depends on a shared platform capability absent from the target platform model.
- A target service is centralized without a recorded operating owner.

### Recommended-practice checks

- Production and non-production workloads share a subscription without recorded justification.
- The target hierarchy mirrors the organisational chart without a governance rationale.
- Platform and workload responsibilities are not separated.
- An exception has no expiry or review date.
- Manual production changes are expected but no change-control or reconciliation process exists.
- Recovery requirements exist without restore-testing expectations.

These are advisory until each rule has a documented rationale, applicability statement, source where appropriate, and tests.

## Unknown and absent data

Rules must use three-valued reasoning where necessary:

- `true`: sufficient facts support the condition;
- `false`: sufficient facts disprove the condition;
- `unknown`: facts are missing or too weak.

An `unknown` evaluation normally creates a completeness or evidence result, not a failed architecture finding. A rule may produce a risk result from missing evidence only when the absence of evidence is itself the defined risk, and the explanation must say so.

## Suppression and exceptions

- Schema and hard platform constraints cannot be silently suppressed.
- Advisory results can be suppressed with a rationale.
- A documented target exception can resolve a recommended-practice result while retaining residual risk.
- Expired exceptions return to review status.
- Suppression never deletes the underlying rule result from audit-oriented exports.

WP05 requires an explicit link from an advisory result review to an approved exception within scope. The exception applies from approval up to its review date. The underlying rule and review remain visible. Suppressed advice also remains visible with its recorded rationale.

## Ruleset lifecycle

- Rulesets use immutable version identifiers.
- Updating a source does not rewrite the meaning of an old ruleset.
- A project can be reevaluated with a newer ruleset after showing the expected changes.
- Reports record the evaluated ruleset version.
- Changed platform constraints require source review and regression tests.

