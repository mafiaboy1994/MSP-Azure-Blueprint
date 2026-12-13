# Application architecture

## Architecture decision

The MVP will be a local-first static single-page application built with React, TypeScript, and Vite. It will not require a backend or Azure authentication.

This decision supports a low-friction public MVP while reducing the risk of processing customer architecture data or cloud credentials on a hosted service.

## Logical architecture

```text
User interface
├── Project workspace
├── Current-state assessment
├── Target-state designer
├── Architecture visualisation
├── Gap and findings review
├── Remediation backlog
└── Reports and exports
          │
Application services
├── Commands and workflows
├── Project lifecycle
└── Import/export orchestration
          │
Domain core
├── Versioned project model
├── Assessment catalogue
├── Validation and gap engine
├── Finding dispositions
└── Backlog prioritisation
          │
Adapters
├── IndexedDB persistence
├── JSON schema validation
├── Report rendering
└── File import/export
```

Dependencies point inward. The domain core must not depend on React, IndexedDB, or browser rendering APIs.

## Proposed technology baseline

| Concern | Proposed choice |
| --- | --- |
| Language | TypeScript with strict checking |
| UI | React |
| Build | Vite |
| Routing | Fragment routes with relative build assets |
| Local persistence | IndexedDB behind a repository interface |
| Schema validation | JSON Schema plus a standards-based validator |
| Unit tests | Vitest or an equivalent Vite-compatible runner |
| Component tests | React Testing Library |
| End-to-end tests | Playwright |
| Accessibility | Automated checks plus keyboard and screen-reader-oriented review |
| Diagrams | React and semantic HTML with CSS layout and print styles |

Package selections beyond React, TypeScript, and Vite remain implementation decisions and should be justified against bundle size, maintenance, accessibility, licence, and static-host compatibility.

## Module boundaries

### `domain/project`

Versioned entities, invariants, identifiers, and state transitions.

### `domain/assessment`

Assessment catalogue, answer states, evidence metadata, and coverage calculation.

### `domain/design`

Target decisions, topology, exceptions, and current-to-target correlation.

### `domain/rules`

Pure rules, classifications, sources, deterministic evaluation, and result types.

### `domain/remediation`

Finding disposition, action planning, dependencies, and explainable priority.

### `application`

Use cases such as create project, import project, evaluate rules, generate report, and export backlog.

### `infrastructure`

IndexedDB, file handling, schema adapter, and printable report adapter.

### `ui`

React routes, layouts, forms, visualisations, error boundaries, and accessibility behaviour.

## Data flow

### Authored change

1. UI validates immediate input constraints.
2. An application command updates the domain model.
3. Domain invariants run.
4. The new project revision is persisted locally.
5. Derived analysis is marked stale or regenerated.

### Import

1. Read the file as untrusted data with size and type limits.
2. Parse without executing embedded content.
3. Validate the outer envelope and schema version.
4. Run explicit migrations when supported.
5. Validate the complete migrated project.
6. Show warnings and a preview.
7. Persist as a new project only after confirmation.

### Analysis

1. Select the exact assessment catalogue and ruleset version.
2. Derive normalized facts from authored state.
3. Evaluate pure rules.
4. Correlate compatible current and target concepts.
5. Store replaceable results separately from authored dispositions.

### Report

1. Create an immutable report view model from a project revision.
2. Include scope, provenance, limitations, and generation time.
3. Render safe text and model-generated diagrams.
4. Print through the browser or export supported tabular files.

## Persistence

- IndexedDB is the primary MVP store.
- Repository interfaces isolate storage from the domain.
- Each saved project includes its schema version.
- A valid previous revision should remain recoverable after a failed save where practical.
- The application must explain that browser data can be cleared and prompt users to export important projects.
- Portable JSON—not IndexedDB—is the long-term interchange format.

WP02 stores a revision alongside each IndexedDB project. Edits and deletion compare that revision in a write transaction so a stale tab cannot act on a newer copy. The exported JSON contains the portable project and its provenance. Revisions are browser-only.

The import validator interprets the bundled JSON Schemas without evaluating code or fetching external references. The file flow caps a project at 1 MiB and checks its structure before constructing the preview. Saves check the same limit so that exported projects remain importable. Confirmation inserts a new record under a new identifier.

WP03 migrates WP02 projects as they are read. The IndexedDB key and revision scheme are unchanged. Saving an edited engagement or current state writes the migrated project using the usual revision check. Coverage is derived from the saved answers and catalogue rather than persisted as a separate result.

WP04 adds a second migration from `v1alpha2` to `v1alpha3`. The target designer saves through the same revision-checked update path. Project validation checks target hierarchy and register references before committing an IndexedDB write or saving an imported copy.

WP05 migrates to `v1alpha4` and saves authored analysis inputs through the same revision-checked path. The app normalises project facts and derives rules and gaps in the browser. It saves the chosen evaluation date and ruleset version with comparisons, manual gaps, and reviews. Exports carry the inputs needed to reproduce the result. Dedicated reporting remains a later work package.

WP06 migrates to `v1alpha5` and saves observed topology and component mappings through the same revision check. A pure projection builds Current, Target, and Changes from the saved records. The diagrams and tables share that projection. The print view renders all branches of the selected view, including those collapsed on screen. [Architecture rendering decision](decisions/0005-architecture-projection-and-print.md)

WP07 migrates to `v1alpha6` and saves findings and remediation through the revision-checked project update. Finding provenance captures the source result when it is promoted. The planning module validates the links and dependency graph and derives priority from saved finding ratings. [Findings and remediation decision](decisions/0006-govern-findings-and-plan-remediation.md)

WP08 builds an in-memory report from one loaded project revision. The printable HTML report and both CSVs share its evaluation and provenance. Portable JSON retains the versioned project model and preserves authored array order. [Reporting and export decision](decisions/0007-report-from-one-project-revision.md)

WP09 creates starter profiles using the existing project model. The dashboard reads validated metadata through an IndexedDB cursor and validates the full project when it is opened. Unreadable entries with invalid metadata or a missing revision are counted in the dashboard while other projects stay available. [Starter and storage decision](decisions/0008-generate-starters-and-read-metadata-first.md)

## Static-hosting constraints

- No server-rendered route is required.
- No runtime secret is embedded in the client bundle.
- Base paths work under a GitHub Pages repository subpath.
- A refresh on a nested route must recover through the selected routing strategy.
- Core workflows do not depend on cross-origin APIs.

WP01 sets the Vite base to `./` and uses routes such as `#/target-state`. On a refresh, the browser requests the same `index.html` and the client reads the fragment. This lets the production assets work under a repository subpath without a host-specific rewrite rule.

## Security boundaries

The browser and imported project file are the primary trust boundary. The application treats all imported strings, URLs, identifiers, and report content as untrusted.

The MVP must not:

- render imported HTML;
- evaluate scripts or expressions from a project;
- follow project-provided URLs automatically;
- store credentials;
- transmit project contents; or
- load remote assets referenced by a project without explicit user action.

See [Security and privacy](security.md) for the threat model.

## Provenance and reproducibility

Every analysis and report records:

- project revision or content fingerprint;
- schema version;
- assessment catalogue version;
- ruleset version;
- application version; and
- generation timestamp.

The same normalized inputs and ruleset must produce the same rule results. User-authored timestamps and volatile environment data must not alter severity or rule outcomes.

## Future extension points

Future capabilities may include read-only discovery, drift comparison, IaC generation, and controlled deployment. They should use adapters around the stable domain concepts rather than placing SDK objects or provider responses directly into the core project model.

Connected capabilities require a new architecture decision covering authentication, permissions, consent, data flow, storage, audit, and failure handling.

