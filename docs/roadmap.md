# Product roadmap

## Roadmap principle

The product should earn the right to connect to or modify Azure. The first release establishes a trustworthy model for requirements, evidence, decisions, gaps, and remediation before adding tenant permissions.

## v0.1 — Manual landing-zone engagement

Objective: prove that a local-first guided workflow is useful without Azure access.

Capabilities:

- engagement requirements;
- manual current-state assessment;
- evidence and confidence;
- guided target-state design;
- management-group and subscription topology;
- explainable validation and gap analysis;
- findings, exceptions, and remediation backlog;
- project JSON, report, and tabular exports; and
- fictional starting profiles.

Exit signal:

An MSP architect can complete a realistic fictional brownfield engagement and hand the outputs to a delivery engineer without reconstructing the rationale from separate notes and diagrams.

## v0.2 — Reassessment and optional discovery

Objective: reduce manual evidence gathering while preserving the distinction between observed, reported, and discovered facts.

Candidate capabilities:

- project snapshots and reassessment history;
- current-versus-previous comparison;
- optional read-only Azure discovery;
- Resource Graph and policy-state adapters;
- discovered-evidence provenance and freshness;
- drift indicators; and
- connector permission and consent guidance.

Entry condition:

A separate connected-mode architecture and threat model has been approved. The manual workflow remains fully supported.

## v0.3 — Implementation acceleration

Objective: translate agreed target decisions into reviewable implementation inputs.

Candidate capabilities:

- Bicep, Terraform, or Azure Verified Modules scaffolding;
- policy-as-code mapping;
- deployment-stack or template-spec planning where appropriate;
- subscription-vending workflow definition;
- implementation dependency graph; and
- pull-request-oriented change packages.

Generated code must be treated as a draft requiring review and must not imply that every customer design maps to one universal landing-zone implementation.

## v1.0 — Governed platform lifecycle

Objective: support controlled assessment, design, implementation, and reassessment with production-grade safeguards.

Candidate capabilities:

- stable public schema and migration policy;
- signed or integrity-checked project packages;
- team review and approval workflows;
- controlled deployment previews;
- audit records and change reconciliation;
- rollback and failure planning; and
- supported integration contracts.

v1.0 is not defined solely by feature count. It requires stable schemas, documented support boundaries, mature security controls, and evidence of real-world use.

## Portfolio relationship

MSP Azure Blueprint remains independently deployable while sharing conventions with:

- **MSP Access Blueprint:** detailed MSP personas, PIM, GDAP, CIPP, and Azure Lighthouse access.
- **MSP FinOps Blueprint:** cost, allocation, optimisation, forecasting, and reporting.
- **MSP AI Readiness Blueprint:** AI and Copilot readiness, governance, and adoption.

Potential shared components should be extracted only after repeated use demonstrates a stable common contract. Visual similarity alone is not enough reason to couple release cycles or data models.

## Naming and Microsoft Azure Blueprints

The product will not depend on the Microsoft Azure Blueprints service. Microsoft's [retirement guidance](https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement) recommends Azure Deployment Stacks for lifecycle management and deny settings, with template specs or Git for template storage and versioning.

When implementation acceleration is introduced, the project should evaluate those current mechanisms rather than generating new Azure Blueprint definitions.

