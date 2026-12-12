# Decision 0002: Version engagement and assessment records

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

WP02 projects use `v1alpha1` with closed, empty collections for engagement and assessment. WP03 introduces authored records and references between assessment responses and their evidence.

## Decision

Introduce `v1alpha2` and catalogue `1.0.0`. Validate old projects against their original schema before converting them. Migration retains existing metadata and provenance, adds an empty engagement purpose, and associates the project with the initial catalogue. The IndexedDB key and revision remain compatible, so the browser can convert on read and write the new format when the user next saves.

Store one response per catalogue question, with a separate evidence register. Copies receive new record identifiers and preserve the response-to-evidence relationships. Derive coverage from recorded states and the versioned catalogue.

## Consequences

Existing WP02 projects can open and continue under their existing project IDs. Old JSON exports can be imported as separate copies. Assessment data and coverage are available before the target-state and gap-analysis work packages.
