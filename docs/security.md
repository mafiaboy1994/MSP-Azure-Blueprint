# Security and privacy

## Security position

The MVP processes project data entirely in the browser and does not require Azure credentials or a backend. Local-first operation reduces exposure, but the application can still contain sensitive information about a customer's cloud architecture.

## Data classification

A project can reveal:

- tenant and subscription structure;
- security and governance weaknesses;
- network topology and connectivity;
- operational responsibilities;
- recovery and monitoring gaps;
- planned target architecture; and
- remediation priorities.

Users should treat exports as confidential customer architecture records even when names and identifiers are pseudonymised.

## Data the MVP must not request

- passwords;
- client secrets;
- access or refresh tokens;
- certificates or private keys;
- recovery codes;
- connection strings;
- full production configuration exports where a summary is sufficient; or
- unnecessary personal data.

The application cannot prevent users from pasting secrets into free-text fields. It must provide warnings, safe examples, and a pre-export reminder. Secret-pattern detection can be considered as a warning mechanism but must not claim completeness.

## Threat model

### Untrusted project import

Threats:

- malformed or excessively large JSON;
- prototype pollution or unsafe object merging;
- imported HTML or script injection;
- malicious URLs or remote asset references;
- unsupported or deceptive schema versions; and
- spreadsheet formula injection in later exports.

Controls:

- enforce file-size and nesting limits;
- parse JSON as data only;
- validate against a strict schema;
- reject unexpected executable content;
- render imported strings as text;
- never load remote project assets automatically;
- use safe object construction and dependency versions; and
- neutralise formula-leading CSV cells.

### Cross-site scripting

Threats:

- rendering user-authored notes, customer aliases, links, or report content as HTML;
- unsafe diagram labels; and
- vulnerable third-party rendering libraries.

Controls:

- rely on escaped text rendering;
- prohibit raw HTML in project content;
- sanitize only where rich text is explicitly introduced;
- apply a restrictive Content Security Policy where hosting permits;
- restrict external frames, scripts, connections, and images; and
- test report and diagram output with malicious fixtures.

### Local data disclosure

Threats:

- shared browser profiles;
- device compromise;
- browser storage clearing or backup;
- exports left in downloads; and
- project names visible in recent-project lists.

Controls:

- explain local-storage behaviour;
- allow pseudonymous project labels;
- provide explicit project deletion;
- avoid browser notifications containing customer data;
- warn before export; and
- avoid caching project exports through a service worker unless designed and reviewed.

The MVP does not promise encryption at rest beyond the security provided by the user's device, operating system, browser profile, and filesystem.

### Supply-chain compromise

Controls:

- minimise dependencies;
- use a lockfile;
- review dependency licences and maintenance;
- run vulnerability scanning in CI;
- pin GitHub Actions to reviewed versions or immutable references where practical;
- avoid install-time scripts unless justified; and
- review generated production assets before release.

### Misleading assurance

Threat:

Users or customers may treat a completed assessment as proof of live compliance or security.

Controls:

- label manual evidence and confidence;
- show unknowns and assessment date;
- separate coverage from risk;
- include report limitations;
- avoid certification language; and
- retain source and ruleset provenance.

## Privacy

- No telemetry or analytics by default.
- No project content leaves the browser during core workflows.
- External links open only after user action and must not append project data.
- Examples and tests use fictional information.
- **Privacy and security** in the workspace explains local storage, downloaded copies, archiving and deletion.

The production build includes a Content Security Policy in its HTML. It allows the site's scripts, styles and images and denies other resource loads by default. The app uses a no-referrer policy for outbound navigation and has no reporting endpoint. [MDN Content Security Policy guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), reviewed 13 December 2026.

See the [repository security policy](../SECURITY.md) for the private disclosure process. Verify the reporting channel on the public repository before release.

## Future connected capabilities

Read-only discovery is not a small extension to the MVP security model. Before adding it, the project must define:

- authentication and tenant-consent flows;
- minimum Microsoft Graph and Azure permissions;
- token storage and lifecycle;
- customer and MSP tenant boundaries;
- API data minimisation;
- error and throttling behaviour;
- audit logging;
- data retention and deletion;
- connected versus manually asserted evidence; and
- threat modelling for hosted or local execution.

Deployment or remediation requires a separate design with approvals, previews, rollback, idempotency, and protection against wrong-tenant or wrong-subscription changes.

## Security review gate

Before public release:

- review all import and rendering paths;
- test malicious project fixtures;
- verify no runtime secrets or tenant connections exist;
- review dependency and action provenance;
- review the Content Security Policy and static-host headers or meta policy;
- verify exports do not contain hidden browser metadata; and
- publish a vulnerability-reporting process.

