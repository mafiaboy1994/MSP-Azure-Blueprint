# Data model

## Design objectives

The project model must preserve the difference between authored evidence, authored decisions, and derived results. It must also support deterministic regeneration of findings and explicit migration between schema versions.

The current exported-project schema identifier is:

```text
urn:msp-azure-blueprint:project:v1alpha2
```

The [WP03 JSON Schema](../src/projects/project.v1alpha2.schema.json) defines engagement and current-state records. Its references to the [WP02 schema](../src/projects/project.v1alpha1.schema.json) reuse compatible definitions. Tools validating outside the application must register both schemas. Target, analysis, remediation, and topology collections remain reserved for later work packages.

## Aggregate structure

```text
Project
├── metadata
├── engagement
│   ├── purpose
│   ├── requirements
│   ├── stakeholders
│   ├── assumptions
│   └── scope
├── currentState
│   ├── assessmentResponses
│   ├── topology
│   └── evidenceReferences
├── targetState
│   ├── designDecisions
│   ├── topology
│   └── exceptions
├── analysis
│   ├── ruleResults
│   ├── gaps
│   └── findings
├── remediation
│   └── actions
└── provenance
    ├── applicationVersion
    ├── schemaVersion
    ├── catalogueVersion
    └── rulesetVersion
```

## Core entities

### Project metadata

| Field | Purpose |
| --- | --- |
| `id` | Stable project identifier. |
| `name` | User-facing engagement name. |
| `customerAlias` | Optional pseudonymous customer label. |
| `description` | Engagement summary. |
| `createdAt` | ISO 8601 creation timestamp. |
| `updatedAt` | ISO 8601 last-authored-change timestamp. |
| `status` | `draft`, `inReview`, `agreed`, `archived`. |
| `archivedFrom` | Previous workflow status, when recorded during archiving. |
| `tags` | User-defined project labels. |

### Requirement

Represents a business, regulatory, technical, operational, or delivery requirement.

Required fields:

- stable identifier;
- category;
- statement;
- priority;
- source;
- status; and
- optional acceptance measure.

The engagement also stores a purpose, stakeholder aliases and responsibilities, assumptions, and scope records classified as in scope, exclusion, or dependency.

### Assessment response

Represents a current-state answer to a versioned assessment item.

Required fields:

- assessment item identifier and version;
- design area;
- assessment state;
- evidence strength;
- confidence;
- assessed scope;
- note;
- evidence links;
- assessed date; and
- review status.

Each response keeps its catalogue item ID and catalogue version. The project holds at most one response per catalogue item. An unanswered question is treated as not assessed. A response marked not applicable includes a rationale.

### Evidence reference

Represents metadata about supporting material without requiring the project to contain the source file.

Fields include:

- type;
- title;
- sanitized locator or URL;
- owner;
- observed or published date;
- reviewed date;
- sensitivity label; and
- note.

The schema must prohibit dedicated fields for credentials or secrets. Free-text fields cannot guarantee that users never paste sensitive data, so the interface and export flow must warn and guide users.

### Architecture node

Represents an element in current or target topology.

Initial node types:

- tenant;
- management group;
- subscription;
- platform capability;
- workload landing zone; and
- external connectivity domain.

Each node has exactly one state container. Current and target nodes may share a logical correlation identifier but must not share mutable instances.

### Architecture relationship

Represents a parent, containment, connectivity, dependency, or service-consumption relationship.

Parent relationships must form an acyclic tree within each tenant hierarchy. Connectivity and dependency relationships may form a graph.

### Design decision

Fields include:

- statement;
- design area;
- rationale;
- alternatives considered;
- trade-offs;
- related requirements;
- affected scope;
- owner;
- status;
- decision date; and
- superseding decision identifier.

### Exception

Fields include:

- related rule, decision, or finding;
- affected scope;
- rationale;
- compensating controls;
- residual risk;
- approver;
- approval date;
- expiry or review date; and
- status.

### Rule result

A derived, reproducible outcome from a specific ruleset version.

Fields include:

- rule identifier and version;
- classification;
- severity;
- status;
- affected entity identifiers;
- input facts;
- explanation;
- source references; and
- evaluation timestamp.

Rule results are replaceable derived data. Assessor dispositions and notes are stored separately so regeneration does not destroy authored work.

### Gap

Represents a difference between comparable current and target concepts or an explicit evidence gap.

Gap types:

- `implementation`: current capability does not meet agreed target.
- `configuration`: current and target values differ.
- `evidence`: current state cannot be established.
- `decision`: target state is unresolved.
- `manual`: assessor-authored professional judgement.

### Finding

Represents a governed assessment conclusion.

Fields include:

- title and statement;
- design area;
- classification;
- severity;
- confidence;
- affected scope;
- impact;
- evidence references;
- originating gaps or rules;
- recommendation;
- disposition; and
- assessor-authored context.

### Remediation action

Fields include:

- title and outcome;
- related findings and requirements;
- acceptance criteria;
- owner;
- priority;
- effort band;
- dependencies;
- target release or phase;
- status; and
- notes.

## Authored and derived data

| Data | Ownership | Regeneration behaviour |
| --- | --- | --- |
| Requirements | User-authored | Never overwritten. |
| Assessment responses | User-authored | Never overwritten. |
| Evidence references | User-authored | Never overwritten. |
| Target decisions | User-authored | Never overwritten. |
| Rule results | Derived | Replaced for the evaluated ruleset. |
| Candidate gaps | Derived or manual | Derived gaps replaced; manual gaps retained. |
| Finding context and disposition | User-authored | Retained when source result is regenerated. |
| Actions | User-authored | Never deleted automatically. |

## Identity and time

- Use UUIDs for project-authored entities.
- Use stable namespaced identifiers for assessment items and rules.
- Store timestamps in UTC using ISO 8601.
- Store a separate local date when an engagement decision is date-based rather than time-based.
- Never derive audit claims from browser timestamps alone.
- A duplicate or imported copy receives new project and record identifiers and new project timestamps. Linked evidence is remapped to the copied evidence records. `provenance.originProjectId` records the first known project in the copy chain.
- `provenance.rulesetVersion` is `null` when the project has never been evaluated.

## Minimal illustrative export

```json
{
  "schema": "urn:msp-azure-blueprint:project:v1alpha2",
  "schemaVersion": "v1alpha2",
  "metadata": {
    "id": "c0f2cf9a-7df5-41d6-940f-e4ab9229f7bd",
    "name": "Fictional Contoso landing-zone review",
    "customerAlias": "Contoso",
    "status": "draft",
    "createdAt": "2026-12-12T12:00:00Z",
    "updatedAt": "2026-12-12T12:00:00Z"
  },
  "engagement": {
    "purpose": "",
    "requirements": [],
    "stakeholders": [],
    "assumptions": [],
    "scope": []
  },
  "currentState": {
    "assessmentResponses": [],
    "topology": { "nodes": [], "relationships": [] },
    "evidenceReferences": []
  },
  "targetState": {
    "designDecisions": [],
    "topology": { "nodes": [], "relationships": [] },
    "exceptions": []
  },
  "analysis": {
    "ruleResults": [],
    "gaps": [],
    "findings": []
  },
  "remediation": { "actions": [] },
  "provenance": {
    "applicationVersion": "0.1.0-alpha.1",
    "schemaVersion": "v1alpha2",
    "catalogueVersion": "1.0.0",
    "rulesetVersion": null
  }
}
```

## Versioning and migrations

- Pre-release structural changes use an explicit version and a tested migration.
- Every saved project records the exact schema version.
- A migration transforms one known version into the next and has round-trip or fixture-based tests.
- Import of a newer unsupported version fails without persisting partial data.
- Migration warnings are shown and included in an optional migration log.
- Once a public stable schema is declared, breaking changes require a new schema version and documented support window.
- WP03 reads both `v1alpha1` and `v1alpha2`. It adds an empty engagement purpose and current catalogue version when it reads a WP02 project. The project ID and authored fields stay in place. The next save writes the current format.

