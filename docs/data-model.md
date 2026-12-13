# Data model

## Design objectives

The project model must preserve the difference between authored evidence, authored decisions, and derived results. It must also support deterministic regeneration of findings and explicit migration between schema versions.

The current exported-project schema uses this identifier.

```text
urn:msp-azure-blueprint:project:v1alpha7
```

WP11 adds a separate inventory evidence register. External validators register all seven project schema versions and the [inventory summary schema](../src/inventory/inventory-summary.v1alpha1.schema.json). [WP11](../src/projects/project.v1alpha7.schema.json) · [WP07](../src/projects/project.v1alpha6.schema.json) · [WP06](../src/projects/project.v1alpha5.schema.json) · [WP05](../src/projects/project.v1alpha4.schema.json) · [WP04](../src/projects/project.v1alpha3.schema.json) · [WP03](../src/projects/project.v1alpha2.schema.json) · [WP02](../src/projects/project.v1alpha1.schema.json)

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
├── architecture
│   └── mappings
├── analysis
│   ├── comparisons
│   ├── manualGaps
│   ├── reviews
│   ├── evaluatedOn
│   └── findings
├── remediation
│   └── actions
├── inventoryEvidence
│   ├── scope binding
│   ├── snapshot provenance
│   └── accepted observations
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

### Accepted inventory evidence

Each entry in `inventoryEvidence` binds stable source and scope aliases to a current-state root ID. For each accepted capture it retains the snapshot alias, inventory schema version, source kind and label, declared root label, UTC capture time, and a SHA-256 digest of the validated summary. The digest ignores JSON formatting, property order, and item order.

Each accepted observation retains its item alias, observed kind and name, declared parent alias, and any explicitly confirmed current component ID. A parent alias can identify an observation omitted from the accepted selection. A capture and item alias identify one observation within a binding. Its captured fields stay fixed. A later review of the same capture can confirm an unlinked observation or replace a stale link with an eligible component. Later captures can also record new confirmations. Saving checks the project revision and leaves it unchanged when the selection adds nothing.

Exports include the accepted observations and their provenance. Copy and import keep the stable aliases and remap current component IDs. Deleted components remain stale through a copy so previous evidence remains readable.

### Architecture node

Represents a component in the current estate or proposed topology. Each component belongs to one state and has its own identifier.

Initial node types:

- tenant;
- management group;
- subscription;
- platform capability;
- workload landing zone; and
- external connectivity domain.

Current components record an observation status of `unknown`, `reported`, `documented`, or `observed`. Documented and manually observed components require at least one link to the project's evidence register. Target components record design intent.

### Architecture relationship

Both states model parent placement with a relationship that records a stable ID, parent node ID, and child node ID within one topology. A current component can have an unknown parent. A target component can remain unplaced while design is in progress.

A node has at most one parent. Tenant roots have no parent, and parent links cannot form cycles. Management groups and subscriptions can be placed under the tenant root or a management group. Shared capabilities, workload landing zones, and external connectivity use a subscription as their anchor in the design. The logical anchor shows where the component fits into the proposal. See [Microsoft management groups](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview) and [Azure landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/), reviewed 12 December 2026.

### Architecture mapping

An assessor uses `match` to link a current and target component of the same type, `add` to mark a target component as a planned addition, or `retire` to mark a current component as a planned retirement. Each component can appear in one mapping. Mappings can carry a note. The application derives change labels from these links, the recorded observations, and parent placement. An unmapped component needs a mapping. Unknown placement or missing parent correlation can leave a match pending confirmation.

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

An unresolved or proposed decision can be saved with missing design details. Acceptance requires an owner, rationale, and decision date. Superseding a decision retains the original statement, rationale, date, and previous status in a historical record linked to its replacement.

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

WP04 exceptions can link to a design decision and target components. A proposed exception requires affected scope, rationale, residual risk, and a review date. Approval adds the approver and approval date. Related rules and findings can be linked when those records are implemented.

### Rule result

A reproducible outcome computed from the saved project, a ruleset version, and an explicit evaluation date.

Fields include:

- rule identifier and version;
- classification;
- severity;
- status;
- affected entity identifiers;
- input facts;
- explanation;
- source references; and
- evaluation date.

Rule results and automatic gaps are regenerated from saved inputs. The exported project stores the comparison links, manual gaps, evaluation date, ruleset version, and assessor reviews. Reviews use stable result keys and remain accessible when the original result no longer triggers.

### Gap

Represents a difference between comparable current and target concepts or an explicit evidence gap.

Gap types:

- `implementation`: current capability does not meet agreed target.
- `configuration`: current and target values differ.
- `evidence`: current state cannot be established.
- `decision`: target state is unresolved.
- `manual`: assessor-authored professional judgement.

WP05 uses an explicit assessment-question-to-decision link. An implementation comparison expects the assessed capability to be implemented. A configuration comparison compares assessor-entered values after trimming surrounding whitespace. Confirmed differences require an accepted decision and a supported current answer. Unknown or disputed records can produce evidence gaps. Questions excluded with a rationale stay outside the comparison.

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

Each source result can produce one finding. The finding has its own ID and keeps a snapshot of the source subject, original comparison values, or rule provenance. The assessor records severity and confidence separately and can link current or target components, evidence, a decision, and a design exception. The register indicates when the source result is inactive. Suppressing a gap or an advisory finding requires a rationale.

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

An action can implement a change or gather evidence. Findings and actions have a many-to-many relationship. An action can depend on other actions in the same project. The app validates all links and rejects dependency cycles. An action's suggested priority follows its highest rated finding. An explicit override carries an assessor rationale.

## Authored and derived data

| Data | Ownership | Regeneration behaviour |
| --- | --- | --- |
| Requirements | User-authored | Never overwritten. |
| Assessment responses | User-authored | Never overwritten. |
| Evidence references | User-authored | Never overwritten. |
| Target decisions | User-authored | Never overwritten. |
| Current and target topology | User-authored | Never overwritten. |
| Architecture mappings | User-authored | Never overwritten. |
| Architecture views | Derived | Rebuilt from topology, evidence, and mappings. |
| Rule results | Derived | Replaced for the evaluated ruleset. |
| Candidate gaps | Derived or manual | Derived gaps replaced; manual gaps retained. |
| Finding context and disposition | User-authored | Retained when source result is regenerated. |
| Finding source snapshot | Captured when promoted | Retained when the source result changes or becomes inactive. |
| Actions | User-authored | Never deleted automatically. |
| Suggested action priority | Derived | Recomputed from ratings on linked findings. |

## Identity and time

- Use UUIDs for project-authored entities.
- Use stable namespaced identifiers for assessment items and rules.
- Store timestamps in UTC using ISO 8601.
- Store a separate local date when an engagement decision is date-based rather than time-based.
- Never derive audit claims from browser timestamps alone.
- A duplicate or imported copy receives new project and record identifiers and new project timestamps. The copy remaps live references and result keys anchored to copied records, including finding sources and action dependencies. `provenance.originProjectId` records the first known project in the copy chain.
- `provenance.rulesetVersion` is `null` when the project has never been evaluated.

## Minimal illustrative export

```json
{
  "schema": "urn:msp-azure-blueprint:project:v1alpha7",
  "schemaVersion": "v1alpha7",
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
  "architecture": { "mappings": [] },
  "analysis": {
    "comparisons": [],
    "manualGaps": [],
    "reviews": [],
    "evaluatedOn": null,
    "findings": []
  },
  "remediation": { "actions": [] },
  "inventoryEvidence": [],
  "provenance": {
    "applicationVersion": "0.1.0-alpha.3",
    "schemaVersion": "v1alpha7",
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
- WP05 reads all three earlier formats through their original validators. Migration preserves project IDs, engagement, assessment, and target data. It initialises the authored analysis registers. An assessor can then create explicit comparisons. The next save writes the current format.
- WP06 migrates `v1alpha4` projects to `v1alpha5` with empty current topology and mapping registers. The existing target design and analysis inputs carry forward. The next save writes `v1alpha5`.
- WP07 migrates `v1alpha5` projects to `v1alpha6`. The reserved finding and action collections start empty. Existing reviews and architecture mappings carry forward.
- WP11 migrates `v1alpha6` projects to `v1alpha7` with an empty inventory evidence register. All existing project data and authored records carry forward.
