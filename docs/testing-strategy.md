# Testing strategy

## Objective

Testing must establish that projects remain portable, rule results remain deterministic, reports remain honest, and unsafe imports cannot corrupt existing data.

## Test layers

### Domain unit tests

Cover:

- entity invariants and state transitions;
- assessment states, coverage, and evidence-strength calculation;
- current-to-target correlation;
- management-group tree constraints;
- exception expiry behaviour;
- finding dispositions; and
- remediation dependency handling.

Domain tests must not require React, IndexedDB, or a browser.

### Rule tests

Every executable rule requires fixtures for:

- applicable and triggered;
- applicable and not triggered;
- unknown inputs;
- not-applicable scope where permitted;
- documented exception or suppression; and
- boundary values.

Platform-constraint tests record the source and the ruleset version that introduced the behaviour.

### Schema and migration tests

Cover:

- valid minimal and representative projects;
- missing required properties;
- invalid enums, identifiers, and references;
- oversized and deeply nested input;
- unsupported future versions;
- every supported migration path; and
- preservation of authored data after migration.

### Persistence tests

Cover:

- save and reopen;
- interrupted or failed writes;
- duplicate and delete;
- browser storage unavailable or full;
- schema upgrade; and
- recovery of the last valid project where implemented.

### Import/export round-trip tests

For each reference fixture:

1. import the source;
2. validate and migrate;
3. export it;
4. reimport it; and
5. compare all authored semantic content.

Generated timestamps, ordering, or derived results may use explicit normalization rules.

### Component tests

Cover:

- form labels, help, validation, and errors;
- state and evidence controls;
- decision and exception workflows;
- finding explanations;
- keyboard operation;
- unsaved-change and destructive-action prompts; and
- non-colour status cues.

### End-to-end tests

Minimum release journeys:

- create and reopen a project;
- complete a partial current-state assessment;
- record an unknown with an evidence action;
- create a target topology and decision;
- detect and resolve a target-state conflict;
- generate gaps and triage findings;
- create and sequence remediation actions;
- export and reimport the project; and
- generate the report and CSV backlog.

### Security tests

Use malicious fixtures for:

- script and HTML strings;
- unsafe links and data URLs;
- prototype keys;
- formula-leading CSV cells;
- huge arrays, strings, and nesting;
- broken identifiers and reference cycles; and
- deceptive schema versions.

### Accessibility tests

Combine automated checking with manual review of:

- keyboard-only completion of core workflows;
- visible focus;
- headings and landmarks;
- form instructions and error association;
- dialog focus management;
- diagram alternatives;
- zoom and reflow;
- contrast; and
- screen-reader announcements for validation and save status.

## Reference fixtures

All fixtures are fictional and sanitized.

Initial fixture set:

- `empty-project`: valid minimum project.
- `small-greenfield`: target design with no claimed current estate.
- `brownfield-incomplete`: several unknown and reported-only areas.
- `brownfield-conflicted`: target decisions that trigger cross-domain rules.
- `mature-platform`: high coverage with documented exceptions.
- `malicious-imports`: one file per security edge case.
- `legacy-schema`: one fixture for every supported migration source version.

## Determinism

Rule evaluation must not depend on:

- locale;
- iteration order;
- random identifiers;
- current time, except when an explicit evaluation date is supplied;
- network responses; or
- UI state.

Snapshot tests do not replace semantic assertions for rules, reports, or migrations.

## Quality gates

The release pipeline should fail on:

- formatting or lint errors;
- TypeScript errors;
- failed unit, schema, rule, or round-trip tests;
- failed production build;
- known high-severity dependency vulnerabilities without a documented decision;
- critical automated accessibility failures in core routes; or
- accidental inclusion of real customer or secret-like fixture data.

## WP09 browser and hardening coverage

| Playwright engine | Automated checks |
| --- | --- |
| Chromium | Full production suite, keyboard navigation, mobile reflow, automated accessibility checks, PDF generation, downloads and local storage recovery |
| Firefox | Blank and greenfield setup, and the brownfield journey from project creation through findings, reports, JSON export and reimport |
| WebKit | The same starter and handover checks as Firefox |

The Firefox and WebKit runs provide browser-engine coverage. Device-specific Safari behaviour and a manual assistive technology review are part of the release rehearsal.

The local storage tests exercise a rejected write and an unreadable stored entry. The import tests exercise unsafe input and the UTF-8 file limit. A generated fictional project exercises the supported maximum of 240 components in one hierarchy and verifies that a larger valid project is rejected when it exceeds 1 MiB. CI checks dependency advisories through `npm audit --audit-level=high`.

## Manual release review

Before v0.1:

- complete the fictional brownfield engagement without developer assistance;
- inspect every report section and export;
- verify current, target, and difference views cannot be confused;
- check guidance links and source review dates;
- test supported browsers and offline core workflows;
- inspect keyboard and responsive behaviour; and
- confirm documentation matches implemented behaviour.

