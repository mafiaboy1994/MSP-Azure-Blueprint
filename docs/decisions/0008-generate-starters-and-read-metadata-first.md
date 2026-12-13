# Decision 0008. Create starter projects and read dashboard metadata first

- **Status** Accepted
- **Date** 13 December 2026

## Context

People starting a new landing zone and people assessing an existing one need different examples. As the browser stores more projects, listing them should use the records needed for navigation and recover gracefully from unreadable data.

## Decision

Create blank, fictional greenfield, and fictional brownfield projects through the current project constructor and save path. Generate fresh identifiers for each use. Seed only proposed target state in the Alderbank greenfield design. Reuse the Northwind evidence, target and comparisons in the brownfield walkthrough. Derive the suggested first step from saved project records.

Read validated metadata using an IndexedDB cursor for the dashboard. Validate an entire project when it is opened, imported, or saved. Keep unreadable records in local storage so one damaged project cannot hide the rest of the workspace.

Publish the production content policy as a meta element during the build. Keep private vulnerability reporting instructions in the repository and describe project storage and deletion in the workspace. [MDN Content Security Policy guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), reviewed 13 December 2026.

## Consequences

Profiles require no additional project schema or database migration. The dashboard retains metadata rather than full project bodies. The browser's per-origin quota and the 1 MiB portable format limit still apply. A release rehearsal can use the same fictional starting points to check the complete workflow.
