# MVP scope

## Scope statement

Version 0.1 will support a manual, local-first Azure landing-zone engagement from current-state assessment through target-state design and remediation planning.

## Included capabilities

### Project lifecycle

- Create, rename, duplicate, archive, export, and import projects.
- Store projects locally in the browser.
- Record schema version, application version, ruleset version, and timestamps.
- Start blank or create an editable copy of a fictional greenfield design or brownfield assessment.

### Engagement context

- Customer alias and engagement metadata.
- Business outcomes and adoption intent.
- Regulatory, sovereignty, residency, availability, recovery, and operational constraints.
- Stakeholders, decision owners, and review status.
- Explicit assumptions, dependencies, and out-of-scope items.

### Current-state assessment

- Guided assessment across all defined design areas.
- Manual topology and configuration summaries rather than resource-level inventory.
- Status, evidence, confidence, notes, and source for each answer.
- `unknown`, `not assessed`, `not implemented`, `partial`, `implemented`, and `not applicable` response states.
- Coverage view showing unanswered questions and weak evidence.

### Target-state design

- Target decisions using the same domain areas as the current state.
- Management-group and subscription hierarchy model.
- Platform and workload landing-zone responsibilities.
- Connectivity pattern, shared platform capabilities, governance baseline, security posture, management baseline, and automation approach.
- Decision rationale, alternatives, trade-offs, owner, and review status.
- Justified exceptions with residual risk.

### Gap analysis and validation

- Structural schema validation.
- Completeness checks.
- Azure platform constraints supported by authoritative sources.
- Recommended-practice checks with an explicit advisory classification.
- Cross-domain consistency checks.
- Current-to-target gap derivation.
- Deterministic results tied to a ruleset version.

### Findings and remediation

- Findings with category, severity, confidence, evidence, impact, and recommendation.
- Finding acceptance, suppression, exception, and review workflow.
- Remediation actions with owner, priority, dependency, effort band, and status.
- Backlog sequencing without presenting speculative dates or costs as facts.

### Visualisation

- A structured management-group and subscription hierarchy.
- High-level relationships between platform services and workload landing zones.
- Separate current, target, and difference views.
- Visuals generated from the domain model rather than maintained as a second source of truth.

### Outputs

- Versioned JSON project export and import.
- Printable customer-facing assessment and target-design report.
- CSV remediation backlog.
- CSV or Markdown decision register.
- Clear disclaimers describing manual evidence and assessment limitations.

## Explicitly outside version 0.1

- Microsoft Entra or Azure authentication.
- Live Azure Resource Graph, Azure Policy, Defender for Cloud, Advisor, or Cost Management queries.
- Automated tenant discovery, evidence verification, drift detection, or continuous monitoring.
- Resource deployment, policy assignment, remediation, rollback, or deletion.
- Full Bicep, Terraform, Azure Verified Modules, or Deployment Stack generation.
- Import of ARM templates or Terraform state as authoritative discovery.
- Detailed resource-by-resource inventory.
- A free-form collaborative whiteboard.
- Multi-user accounts, cloud synchronisation, comments, or approvals.
- Formal regulatory certification or legal advice.
- Detailed Well-Architected workload reviews.
- Detailed FinOps analysis or delegated-access persona design.
- Mandatory AI-generated assessment content.

## MVP user journey

1. Create a project and describe the engagement.
2. Record requirements and constraints.
3. Complete or partially complete the current-state assessment.
4. Review coverage and create evidence-gathering actions for unknown areas.
5. Define target-state decisions using a guided designer.
6. Review constraints, recommendations, and cross-domain conflicts.
7. Compare current and target states.
8. Triage findings and document accepted exceptions.
9. Convert accepted gaps into remediation actions.
10. Export the project, report, decision register, and backlog.

## Release acceptance

Version 0.1 is not release-ready until:

- the complete user journey works without network access;
- exported projects round-trip without losing authored information;
- findings are deterministic for a fixed project and ruleset;
- unknown answers remain distinct from negative answers;
- current and target states cannot be confused in the interface or report;
- all platform-constraint rules include a source and review date;
- a fictional brownfield example produces a coherent report and backlog;
- automated quality gates pass; and
- security, accessibility, and public-data reviews are complete.

