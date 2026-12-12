# Decision 0001: Build a local-first assess, design, and plan product

- **Status:** Accepted for MVP planning
- **Date:** 2026-12-12
- **Decision owners:** Project owner and maintainers

## Context

The broader MSP Blueprint portfolio identified a future Azure module covering landing zones, infrastructure design, and cloud governance.

Several narrower product interpretations were possible:

- a greenfield landing-zone generator;
- a brownfield assessment questionnaire;
- a free-form architecture diagrammer;
- an infrastructure-as-code generator; or
- a connected discovery and deployment platform.

Each narrow interpretation omits part of the real MSP engagement. Brownfield work requires a defensible current-state view, target design, explanation of the difference, and delivery plan. Starting with live discovery or deployment would also introduce permissions and operational risks before the core engagement model is proven.

## Decision

The MVP will support a complete but manually evidenced journey:

**current state → target state → gap → remediation backlog**

It will run locally in the browser as a static React and TypeScript application. It will not require Azure authentication, a backend, live discovery, or deployment permissions.

The product will guide architectural decisions using structured domain concepts. It will not make a free-form diagram the primary source of truth.

## Consequences

Positive consequences:

- Brownfield and greenfield engagements can use the same target model.
- Users can start without tenant permissions.
- Sensitive architecture remains local by default.
- Findings can remain traceable to evidence, requirements, decisions, and rules.
- Future discovery and IaC adapters can attach to stable concepts.

Trade-offs:

- Manual current-state entry requires more assessor effort.
- The MVP cannot prove that a reported configuration exists.
- Users seeking immediate deployment automation may see less initial value.
- The domain model and assessment catalogue require more design work before UI development.

## Rejected alternatives

### Greenfield generator only

Rejected because it does not address existing estates, evidence gaps, exceptions, or remediation sequencing.

### Assessment questionnaire only

Rejected because findings without an agreed target design do not provide a sufficient delivery handoff.

### Free-form diagrammer

Rejected because diagrams alone cannot enforce traceability, deterministic validation, or portable current-to-target comparison.

### Connected discovery in v0.1

Deferred because authentication, permissions, tenant boundaries, data processing, throttling, and evidence freshness need a separate security design.

### Automatic deployment in v0.1

Deferred because deployment requires previews, approvals, idempotency, rollback, auditing, and wrong-scope protections that are disproportionate before the design model is validated.

## Review trigger

Review this decision when either:

- real user testing shows that manual assessment prevents meaningful adoption; or
- the domain and ruleset are stable enough to define a safe read-only discovery contract.

