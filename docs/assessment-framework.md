# Assessment framework

## Framework objective

The framework structures an Azure landing-zone engagement without turning a guided assessment into an unsupported compliance score.

It is aligned to the [Azure Landing Zone design areas](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas), last reviewed for this baseline on 12 December 2026.

## Assessment layers

### Engagement requirements

Requirements precede platform design. Capture:

- business outcomes and adoption roadmap;
- operating model and responsibility boundaries;
- regulatory, contractual, sovereignty, and data-residency needs;
- availability, recovery, performance, and support expectations;
- scale, regional, connectivity, and hybrid-estate constraints;
- skills, delivery, lifecycle, and automation expectations; and
- explicit exclusions and assumptions.

### Platform landing zone

Assess the central foundation used to govern, secure, connect, and operate workload landing zones. Microsoft distinguishes the platform landing zone from the workload landing zones it supports; see [What is an Azure landing zone?](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/).

### Workload landing-zone enablement

Assess how workload teams receive subscriptions, inherit guardrails, connect to shared services, and operate within platform boundaries. The MVP does not conduct a detailed review of each workload architecture.

## Design areas

### 1. Azure billing and tenant

**Objective:** Establish the commercial and tenant context in which the landing zone operates.

Capture current state:

- Microsoft Entra tenant boundaries and ownership;
- billing agreement and subscription creation path;
- subscription ownership and transfer constraints;
- region, sovereignty, and residency constraints; and
- separation requirements between organisations or environments.

Target decisions:

- intended tenant and billing boundaries;
- subscription vending and ownership model;
- approved regions and exception process; and
- lifecycle for new, transferred, suspended, and closed subscriptions.

### 2. Identity and access management

**Objective:** Define identity dependencies and the access-governance boundary for the platform.

Capture current state:

- identity sources and tenant administration model;
- privileged access approach and emergency access;
- workload identity patterns;
- responsibility split between customer, MSP, and workload teams; and
- high-level RBAC assignment practices.

Target decisions:

- platform and workload responsibility boundaries;
- privileged-access principles;
- group-based and workload-identity patterns;
- break-glass and access-review expectations; and
- handoff to MSP Access Blueprint where detailed persona or delegated-access design is required.

### 3. Resource organisation

**Objective:** Organise management groups, subscriptions, and workloads so governance can be applied consistently without unnecessary hierarchy.

Capture current state:

- management-group tree and subscription placement;
- platform, production, non-production, sandbox, and decommissioned scopes;
- resource-group and subscription ownership conventions; and
- known scale or quota constraints.

Target decisions:

- management-group hierarchy;
- platform and workload subscription topology;
- environment separation;
- subscription vending and decommissioning; and
- naming, tagging, and ownership boundaries.

### 4. Network topology and connectivity

**Objective:** Define connectivity, traffic control, name resolution, ingress, egress, and hybrid integration.

Capture current state:

- topology pattern and regional deployment;
- address-space ownership and overlap;
- on-premises, partner, internet, and cross-cloud connectivity;
- DNS, ingress, egress, inspection, and DDoS approach; and
- operational ownership and monitoring.

Target decisions:

- hub-and-spoke, Virtual WAN, isolated, or justified alternative pattern;
- regional and failure-domain design;
- IP address management and DNS architecture;
- traffic routing, segmentation, inspection, ingress, and egress; and
- connectivity service ownership and onboarding process.

### 5. Security

**Objective:** Define preventative, detective, and responsive security capabilities for the platform.

Capture current state:

- security ownership and monitoring coverage;
- Defender for Cloud or equivalent posture-management use;
- vulnerability, threat, key, secret, and certificate practices;
- data-protection and encryption requirements; and
- incident escalation and response integration.

Target decisions:

- platform security baseline and responsibility model;
- central security tooling and data flows;
- preventive guardrails and exception workflow;
- incident response integration; and
- evidence and assurance expectations.

### 6. Management

**Objective:** Establish visibility, operations, protection, recovery, and service-management baselines.

Capture current state:

- logging, monitoring, alerting, and retention;
- inventory, patching, change, configuration, and update practices;
- backup and recovery controls;
- service ownership, support, and escalation; and
- operational health and continuity testing.

Target decisions:

- central and workload-specific observability;
- log routing, retention, access, and cost ownership;
- backup, restore, resilience, and recovery-testing expectations;
- platform operations model and service catalogue; and
- minimum workload onboarding requirements.

### 7. Governance

**Objective:** Define how required guardrails are approved, assigned, monitored, exempted, and improved.

Capture current state:

- Azure Policy hierarchy and assignment ownership;
- initiative, exemption, and remediation practices;
- tagging, allowed-region, resource-type, and diagnostic controls;
- compliance reporting and evidence ownership; and
- policy change and testing process.

Target decisions:

- governance baseline by management-group scope;
- audit, deny, deploy, and remediation approach;
- exemption approval and expiry;
- policy-as-code lifecycle; and
- reporting, ownership, and continuous-improvement process.

### 8. Platform automation and DevOps

**Objective:** Make the platform and workload landing-zone lifecycle repeatable, reviewable, and supportable.

Capture current state:

- infrastructure-as-code coverage and source control;
- pipeline, identity, approval, and environment practices;
- manual configuration dependencies;
- testing, release, rollback, and drift handling; and
- subscription or workload onboarding automation.

Target decisions:

- repository and module strategy;
- pipeline identities and approval boundaries;
- validation, deployment, and rollback process;
- subscription vending and platform-change workflow; and
- future use of deployment stacks, template specs, Bicep, Terraform, or other approved tooling.

## Answer model

### Assessment state

- `notAssessed`: no assessment attempt has been recorded.
- `unknown`: the question was considered, but available evidence is insufficient.
- `notImplemented`: evidence indicates the capability is absent.
- `partial`: some scope or requirements are covered.
- `implemented`: evidence indicates the stated capability exists for the assessed scope.
- `notApplicable`: the item does not apply, with rationale.

These states describe implementation or knowledge, not effectiveness or compliance.

### Evidence strength

- `none`: no supporting evidence.
- `reported`: stated by a stakeholder but not independently supported.
- `documented`: supported by a current document or approved design.
- `observed`: manually verified against a configuration or operational artefact.

The MVP does not provide automated verification. `Observed` means the assessor states that they performed the observation.

### Confidence

- `low`: conflicting, old, or weak evidence.
- `medium`: credible but incomplete evidence.
- `high`: current, relevant evidence with clear scope.

Confidence is independent of implementation state. A high-confidence negative observation is possible.

### Review status

- `draft`
- `reviewed`
- `agreed`
- `disputed`

## Results model

The product reports four separate result types:

1. **Coverage:** what has and has not been assessed.
2. **Evidence quality:** strength and freshness of supporting material.
3. **Risk and findings:** observed or derived concerns requiring decisions.
4. **Target readiness:** completeness and internal consistency of the proposed design.

The MVP must not collapse these into one opaque percentage.

## WP03 catalogue and coverage

Catalogue `1.0.0` includes 16 questions across the eight design areas. Questions carry stable IDs. Each response stores the catalogue version, assessor-supplied state and evidence strength, review status, and any linked references.

Coverage counts a question as assessed once the assessor records a state other than not assessed or not applicable. Unknown responses remain visible as a separate count. Not-applicable responses are excluded from the applicable total and require a rationale. Evidence counts use the assessor's recorded strength and are available overall and by design area. Evidence records retain their source and any recorded dates for review.

The fictional Northwind Cycle Works project demonstrates an unknown logging configuration, partial scope documentation, shared production and test subscriptions, and an explicitly excluded workload identity question.

## Well-Architected boundary

The [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/) covers Reliability, Security, Cost Optimization, Operational Excellence, and Performance Efficiency for workloads.

MSP Azure Blueprint may:

- capture workload requirements that affect the platform;
- flag when a detailed workload review is needed; and
- link platform decisions to relevant workload concerns.

It will not duplicate a full workload assessment or claim a workload is Well-Architected.

