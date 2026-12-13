# Decision 0006. Preserve finding provenance and derive remediation priority

- **Status** Accepted
- **Date** 12 December 2026

## Context

The gap engine may stop producing a result when the assessor updates an answer or target decision. An assessor needs the original context and a durable record of the follow-up work.

## Decision

Use `v1alpha6` to store one finding per source result. Capture the original comparison or rule result when the assessor creates the finding. Keep impact, disposition, severity, and confidence editable. An existing result review supplies initial triage context when available. A finding's exception link records its context in the plan. The rule engine applies the existing rules for exception coverage.

Allow suppression of candidate gaps and advisory findings with a recorded rationale. Keep other validation findings available for triage, including those with an undetermined result.

Store actions under remediation. An action can address multiple findings and requirements and depend on other actions. Validate references and reject dependency cycles before saving. Suggest priority from the highest linked severity. Blocker maps to urgent, high to high, medium to medium, and low or information to low. Leave the suggestion unprioritised when no linked finding is rated. An assessor can override the suggestion with a rationale.

## Consequences

Existing reviews and architecture data carry forward during migration. Findings stay available when their source result becomes inactive. Project copies remap planning references. Backlog priority can be explained from the current severity ratings and the recorded override.
