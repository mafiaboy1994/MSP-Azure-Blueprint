# Product vision

## Decision

MSP Azure Blueprint will help an MSP move from an incomplete understanding of a customer's Azure estate to an agreed target landing zone and an explainable implementation plan.

The first release will focus on the chain:

**current state → target state → gap → remediation backlog**

## Problem

Azure landing-zone engagements commonly distribute important decisions across workshop notes, spreadsheets, diagrams, assessment portals, and implementation backlogs. That makes it difficult to establish:

- what has actually been observed;
- what is merely assumed or unknown;
- what the target architecture is;
- why the target differs from the current estate;
- which changes should happen first; and
- which recommendations are platform constraints, recommended practices, or local preferences.

Generic diagramming tools describe topology but do not guide the design process. Deployment accelerators can create resources but do not, by themselves, capture the customer requirements, trade-offs, exceptions, and brownfield remediation work that justify the deployment.

## Product proposition

MSP Azure Blueprint provides a structured engagement workspace that:

1. captures organisational requirements and architectural constraints;
2. records the current estate with evidence and confidence;
3. guides target-state decisions across the Azure Landing Zone design areas;
4. evaluates completeness, platform constraints, and cross-domain consistency;
5. derives traceable findings from the difference between current and target states; and
6. turns accepted findings into a sequenced implementation backlog.

## Primary users

- **MSP or CSP cloud architect:** leads assessments and target-state design workshops.
- **Azure platform engineer:** validates feasibility and turns decisions into implementation work.
- **Security or governance specialist:** reviews risks, policies, exceptions, and evidence.
- **Customer technology owner:** agrees requirements, priorities, ownership, and accepted risks.
- **Delivery reviewer:** checks that recommendations and backlog items remain traceable to approved decisions.

## Jobs to be done

When starting a new Azure platform engagement, an assessor needs to create a consistent picture of the estate without pretending that incomplete answers are facts.

When agreeing a target landing zone, an architect needs to record the decision, rationale, alternatives, dependencies, and ownership—not only draw the result.

When handing the design to delivery, a platform engineer needs a prioritised, dependency-aware backlog linked to the gaps that created it.

When revisiting the engagement, a reviewer needs to reproduce the assessment using the project and ruleset versions that produced the report.

## Desired outcomes

- A customer and MSP can distinguish observed current state from intended target state.
- Missing information remains visible as an assessment coverage risk.
- Architectural decisions are explicit and reviewable.
- Findings explain their evidence, rule, source, impact, and recommended response.
- Remediation work is scoped well enough to estimate, assign, and sequence.
- Project exports can be reviewed in version control and reopened without data loss.

## Product principles

### Evidence before assertion

The application must not infer that a control exists merely because it appears in the target design. Observations, customer statements, uploaded references, and derived results retain their origin and confidence.

### Current state and target state are peers

Neither state is a loose collection of notes. Both use compatible domain concepts so the comparison is explicit rather than based on prose matching.

### Unknown is not failure

An unanswered question can create a coverage warning or evidence action. It does not automatically prove the environment is insecure or non-compliant.

### Guidance remains explainable

The product distinguishes hard Azure constraints from Microsoft recommendations, product completeness checks, and assessor-authored advice.

### Exceptions are first-class

A justified deviation from a common landing-zone pattern can be valid. Exceptions record rationale, approver, review date, and residual risk.

### Safe before connected

The MVP does not authenticate to Azure. Future discovery or deployment capabilities require their own permission model, threat model, consent flow, and audit design.

## Relationship to Microsoft guidance

The assessment taxonomy aligns to the [Azure Landing Zone design areas](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas). The product uses that public framework as guidance but remains independently authored and does not claim Microsoft endorsement.

The [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/) provides useful workload-level quality context. MSP Azure Blueprint should identify when a workload review is needed, rather than duplicate a full Well-Architected Review in v0.1.

## Non-goals

The MVP will not:

- authenticate to or inventory a tenant;
- deploy, remediate, or delete Azure resources;
- generate a claim of regulatory compliance;
- reproduce the retired Microsoft Azure Blueprints service;
- model every resource in a customer's Azure estate;
- perform detailed cost analysis owned by MSP FinOps Blueprint;
- design detailed MSP personas and delegated access owned by MSP Access Blueprint; or
- replace professional architectural judgement.

## Success criteria for the MVP

The MVP is successful when a new user can complete a fictional brownfield engagement and produce:

- a saved current-state assessment;
- a target landing-zone design;
- a visible list of unknowns and evidence gaps;
- deterministic, traceable findings;
- a prioritised remediation backlog; and
- a portable project plus a customer-readable report.

The product must accomplish this without a tenant connection or backend service.

