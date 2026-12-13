# Decision 0007. Use one saved project revision for the handover

- **Status** Accepted
- **Date** 12 December 2026

## Context

A customer handover combines narrative, architecture, decisions, and delivery work. The preview and downloads need to reproduce the same saved project and evaluation.

## Decision

Capture the saved project and its revision when the report opens. Use its saved evaluation date or the UTC generation date if there is none. Reuse the assessment, rule, architecture, and priority projections. Calculate counts from the saved records and label the distinction between recorded current state, design intent, and future work.

Use semantic HTML and browser print styles for the customer report. Reuse the existing diagrams and structured tables in the selected format. Keep report rendering and CSV creation local to the browser.

Include snapshot provenance in both CSVs. Quote all fields and encode embedded quotes. Prefix formula-like values with the visible text `Text: ` so the spreadsheet cell starts with ordinary text. Use compatibility normalisation only for detection. Keep the original values in project JSON. The CSV is a handover format. [OWASP CSV Injection guidance](https://community.owasp.org/attacks/CSV_Injection), reviewed 12 December 2026.

## Consequences

The preview, printout, and CSVs share the same source revision, generation timestamp, and evaluation date. The portable JSON download can be reimported with the existing schema. Report generation requires no persisted report state or schema migration.
