# Repository instructions

## Product boundary

This repository contains **MSP Azure Blueprint**, an independent, local-first application for assessing an existing Azure estate, defining a target landing zone, and producing a traceable gap-remediation plan.

It is not an implementation of the Microsoft Azure Blueprints service. Do not add dependencies on `Microsoft.Blueprint` APIs or describe the product as a replacement management plane for that service.

The MVP must remain distinct from the other MSP Blueprint products:

- MSP Access Blueprint owns detailed delegated-access and persona design.
- MSP FinOps Blueprint owns cost analysis and financial optimisation.
- MSP Azure Blueprint may reference those concerns, but owns landing-zone and platform architecture.

## Development constraints

- Use React, TypeScript, and Vite for the application.
- Keep the MVP compatible with static hosting on GitHub Pages.
- Keep all project processing in the browser. Do not add a mandatory backend, authentication flow, tenant connection, or telemetry service.
- Do not request, accept, persist, or export Azure credentials, access tokens, client secrets, or certificates.
- Treat imports as untrusted data. Validate them against the versioned project schema before use.
- Use `v1alpha1` as the initial project schema version and provide explicit migrations when the schema changes.
- Keep authored current state, authored target state, and derived findings separate in the domain model.
- Make rule evaluation deterministic. The same project and ruleset versions must produce the same findings.
- Preserve source and ruleset metadata so reports remain explainable.
- Use only fictional examples and fixtures. Never add employer-owned material, customer information, tenant identifiers, production exports, or proprietary templates.
- Do not commit, push, merge, publish, or create a release unless the user explicitly requests it.

## Documentation and guidance

- Treat the files under `docs/` as the product requirements baseline.
- Record material product or architecture changes as decision records under `docs/decisions/`.
- Link rules based on Microsoft platform behaviour to the authoritative Microsoft Learn page.
- Record a source review date for externally sourced constraints. Do not silently present time-sensitive guidance as permanent fact.
- Distinguish platform constraints, recommended practices, project completeness checks, and assessor-authored observations.
- Never represent the product as providing certification, regulatory compliance, or a live Azure audit.

## Quality gates

When application code exists, changes should pass:

1. formatting and linting;
2. TypeScript type checking;
3. unit and schema tests;
4. deterministic rule-engine tests;
5. import/export round-trip tests;
6. production build;
7. relevant accessibility and end-to-end checks.

Add regression tests for every corrected validation or migration defect.

## User experience

- Make the current-state, target-state, and gap views visibly distinct.
- Allow `unknown`, `not assessed`, and `not applicable` without turning them into false non-compliance findings.
- Require a rationale for `not applicable` where a control or design decision would normally apply.
- Show why each finding exists, what evidence supports it, and whether it is a constraint, recommendation, or completeness warning.
- Prefer guided architectural decisions over an unconstrained diagramming canvas.

