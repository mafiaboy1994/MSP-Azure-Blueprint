# Reporting and exports

## Reporting objective

Outputs must help a customer understand what was assessed, what remains unknown, what target was agreed, and what work follows. Reports must not imply live discovery, certification, or automated verification.

## MVP outputs

### Portable project JSON

Purpose:

- backup and restore;
- transfer between browsers or users;
- version-control review; and
- future migration.

Requirements:

- include schema and provenance metadata;
- preserve all authored project data;
- include derived analysis only with its ruleset version;
- exclude browser-only UI preferences unless intentionally portable;
- use stable ordering where practical to make textual diffs useful; and
- warn that the file can contain sensitive architecture information.

### Customer-facing report

The MVP will render a print-optimised HTML report that a user can save as PDF through the browser.

Minimum sections:

1. engagement purpose and scope;
2. executive summary;
3. limitations, assumptions, and evidence coverage;
4. current-state summary by design area;
5. target landing-zone overview;
6. key decisions and trade-offs;
7. target-readiness and consistency results;
8. prioritised findings;
9. exceptions and accepted risks;
10. remediation roadmap;
11. unresolved questions and evidence actions; and
12. provenance and source notes.

Current observations, target decisions, and recommendations must use distinct headings and labels. Colour alone is insufficient.

### Remediation backlog CSV

Minimum columns:

- action ID;
- title;
- desired outcome;
- design area;
- priority;
- severity inherited from related findings;
- confidence;
- effort band;
- owner;
- status;
- dependencies;
- related finding IDs;
- acceptance criteria; and
- notes.

CSV output must defend against spreadsheet formula injection by escaping or neutralising cells that begin with executable formula characters.

### Decision register

The MVP will export decisions in CSV. A Markdown export remains a pending owner decision.

Minimum fields:

- decision ID;
- statement;
- design area;
- status;
- rationale;
- alternatives;
- trade-offs;
- owner;
- decision date;
- affected scope;
- related requirement IDs; and
- superseding decision ID.

## Executive summary behaviour

The application may assemble an executive summary from deterministic templates and user-authored text. It must not generate unsupported narrative such as:

- declaring an estate secure or compliant;
- asserting that a configuration was observed when it was only reported;
- assigning business impact not supplied by the assessor; or
- claiming that all Azure resources were assessed.

## Finding presentation

Every reported finding should answer:

- What condition was identified?
- Is it an observation, evidence gap, unresolved decision, platform constraint, or recommendation?
- What scope is affected?
- What evidence or facts support it?
- How confident is the assessment?
- Why does it matter in this engagement?
- What action or decision is recommended?
- Has it been accepted, deferred, suppressed, or covered by an exception?

## Architecture visuals

Reports may include model-generated diagrams for:

- management groups and subscriptions;
- platform and workload landing zones;
- high-level shared platform capabilities; and
- current-to-target differences.

Each diagram requires a text alternative or adjacent structured table. Visuals must identify whether they show current state, target state, or differences.

## Limitations statement

Every customer-facing report includes a statement equivalent to:

> This report is based on information and evidence manually recorded in MSP Azure Blueprint for the stated scope and assessment date. The application did not connect to or automatically verify the Azure environment. Findings are architectural decision support and do not constitute regulatory certification, legal advice, or a guarantee of security or availability.

The wording may be refined before release, but its meaning must remain.

## Reproducibility

Reports record:

- application version;
- schema version;
- assessment catalogue version;
- ruleset version;
- project revision or fingerprint;
- assessment period; and
- report generation timestamp.

## Future outputs

Potential later outputs include Markdown reports, native PDF generation, Word templates, architecture diagrams as SVG, implementation epics, Bicep or Terraform scaffolding, Azure Deployment Stack inputs, and integrations with work-management platforms.

They are not required for v0.1.

