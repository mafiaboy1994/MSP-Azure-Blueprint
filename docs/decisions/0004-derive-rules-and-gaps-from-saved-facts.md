# Decision 0004: Derive validation and gaps from saved facts

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The project has authored current-state evidence and target decisions. They may use different terminology, contain unknowns, or be incomplete. A gap assessment needs a reproducible way to compare the records and retain professional judgement across re-evaluation.

## Decision

Introduce `v1alpha4` and ruleset `1.0.0`. Migrate earlier project formats through their versioned schemas. Persist explicit links from catalogue questions to target decisions. Configuration comparisons carry assessor-entered current and target values. The engine evaluates structured facts and the supplied evaluation date.

Store manual gaps and reviews apart from generated results. Stable keys keep review notes associated with equivalent results on re-evaluation. Retain reviews when a result becomes inactive. Arithmetic limits, evidence checks, completeness, cross-domain consistency, and recommendations carry separate classifications.

An approved exception can cover advice when a reviewer explicitly links it, its scope matches, and it is current on the selected date. Retain the advisory, linked exception, and any reviewer rationale in the analysis view.

## Consequences

Projects contain the inputs needed to reproduce the evaluation, including its date and ruleset version when saved. Older projects open with empty comparison and review registers. Reports and governed remediation items can build on the same authored inputs and stable result keys.
