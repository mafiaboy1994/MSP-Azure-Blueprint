# Decision 0003: Version the target landing-zone design

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

WP03 projects have versioned engagement and assessment data and an empty target structure. WP04 needs durable target components, parent relationships, decisions, and exceptions. In-progress design work needs to survive save and export.

## Decision

Introduce `v1alpha3`. Validate WP03 data against its original schema and carry its authored data into the new version. Keep the migration from WP02 as the first step for WP02 projects.

Store target components and explicit parent relationships. Allow unplaced draft components. Every saved parent relationship must use compatible component types, and a child can have at most one parent. Reject cycles before persisting.

Link register records by project-scoped IDs. A superseded decision remains in the register and links to its replacement. A project copy remaps links along with their records. Coverage stays derived from current-state answers. WP05 will produce gap-analysis and validation results from the two authored states.

## Consequences

Users can continue from a partial design, reopen existing projects, and export the proposed architecture together with its rationale, requirement links, and risk exceptions.
