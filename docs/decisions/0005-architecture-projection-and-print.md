# Decision 0005. Render architecture with React, semantic HTML, and CSS

- **Status** Accepted
- **Date** 12 December 2026

## Context

WP06 shows management and subscription hierarchy, the placement of platform and workload components, and planned changes. The application needs keyboard controls, a structured alternative, and a printable view under static hosting.

## Decision

Use the existing React dependency with HTML lists, buttons, and tables. CSS shows parent-child placement and provides a print layout. Keep topology traversal and comparison in pure TypeScript functions. The interactive and printable views share those functions.

Add `v1alpha5` with evidence-linked current components and explicit one-to-one mappings. Planned additions and retirements require authored intent. A move requires known direct parents and a mapping that establishes a different placement. Use text to label the states and comparison outcomes.

## Consequences

Project files carry authored records and can regenerate the views. The browser can print the selected diagram or table with all its records. Branch controls and bounded indentation keep deep layouts readable. The rendering adds no diagram dependency and can be reused in the reporting work package.
