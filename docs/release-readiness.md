# v0.1.0-alpha.1 release readiness

The release candidate is a private preview of a browser-based Azure landing-zone assessment and planning tool. The WP10 candidate is tracked in the release repository. Review date 13 December 2026. [WP10 pull request](https://github.com/mafiaboy1994/MSP-Azure-Blueprint/pull/1)

## Preview notes

- Start with a blank project, the fictional Alderbank greenfield design, or the fictional Northwind brownfield assessment.
- Record current observations and proposed architecture, review findings, and link them to implementation or evidence-gathering actions.
- Print a customer report and download the remediation backlog, decision register, and portable project JSON. Back up local projects before clearing site data or switching browser profiles.
- The assessment relies on manually recorded evidence. The report labels unknowns and limitations and supports architecture decisions.

## Requirements and evidence

| Requirement | Candidate coverage |
| --- | --- |
| FR-001 to FR-004 · Projects, engagement, assessment and evidence | Project lifecycle tests cover create, import, duplicate, archive, delete, and storage failures. Assessment tests cover scope, evidence, unknown answers, and not-applicable rationale. |
| FR-005 and FR-006 · Target design, decisions and exceptions | Target tests cover hierarchy editing, scoped exceptions and decision history. The report retains disposition and exception context. |
| FR-007 to FR-009 · Coverage, rules and gaps | Coverage is separate from risk. Fixed-input tests cover rule determinism, explicit comparisons and evidence gaps. |
| FR-010 and FR-011 · Findings and remediation | Findings retain source provenance and action links. Tests cover suppression rationale, priority, dependencies and round-tripping. |
| FR-012 · Architecture | Current, Target and Changes have labelled diagrams and tables. Tests cover keyboard interaction, large hierarchies and print. |
| FR-013 and FR-014 · Reporting and exports | Report and CSVs share a project revision. Tests cover printable output, formula-like CSV values, JSON reimport and lineage. |
| FR-015 and FR-016 · Starters and traceability | Starters use fictional data and new IDs. Guidance and rule results expose reviewed source links. |
| NFR-001, NFR-002 and NFR-008 · Local-first, hosting and privacy | The brownfield rehearsal works offline after the shell loads. The production build uses relative assets, fragment routes and a Content Security Policy. |
| NFR-003 and NFR-004 · Accessibility and performance | Automated accessibility and reflow checks, keyboard interaction and a 240-component hierarchy are covered. See the [release gates](#public-release-gates) for the manual screen-reader result. |
| NFR-005 to NFR-007 · Resilience, explainability and portability | Rejected writes retain the last saved revision. Priorities, classifications and provenance are visible. Imports validate and migrate the versioned project. |

[Functional specification](functional-specification.md) · [Testing strategy](testing-strategy.md) · [Security and privacy](security.md)

## Rule and source review

The management-group rule still matches Microsoft's published six-level limit below the root, excluding subscriptions. The review also checked the landing-zone guidance, design areas, and Azure Blueprints retirement link. The original source review dates inside rule and catalogue versions are part of their provenance. [Management group limits](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview) · [Landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/) · [Design areas](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas) · [Azure Blueprints retirement](https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement)

## Licence and clean-room review

The existing MIT project licence is included in the static build. `THIRD-PARTY-NOTICES.md` contains generated notices for the bundled packages, the Vite module-preload runtime notice, and the upstream cfworker licence missing from the npm package. [Project licence](../LICENSE) · [Vite licence output](https://vite.dev/config/build-options.html#build-license) · [cfworker licence at the published package revision](https://github.com/cfworker/cfworker/blob/3c661d813ada092c83a8df278e1c07132fd91e95/LICENSE.md)

The review checked the tracked examples and found only fictional project data. A signature scan of 233 unique Git blobs reachable from local refs found no matches for the private-key, token and storage-signature patterns checked. No tracked paths matched the sensitive file-name and extension patterns checked. The cleaned history used to seed the release repository's `main` and `dev` branches was separately verified across 13 commits and 328 reachable Git objects. That review found only GitHub noreply author and committer addresses, and the prior personal address was absent from the reachable objects.

## Deployment rehearsal

The reviewed snapshot at `2d33906` passed a clean install, production build, 75 unit tests, and 41 browser tests. The expanded Northwind rehearsal ran offline after the application loaded in Chromium, Firefox, and WebKit. It covered the engagement, assessment, target, changes, findings, remediation and report, then downloaded both CSVs and reimported the project JSON. The dependency audit reported zero advisories. [Quality run for the reviewed snapshot](https://github.com/mafiaboy1994/MSP-Azure-Blueprint/actions/runs/49062064950) · [Current WP10 checks](https://github.com/mafiaboy1994/MSP-Azure-Blueprint/pull/1/checks)

The deployment rehearsal verified the static build at the site root and a repository subpath, including the licence files and a saved report route refresh. The first-use review used the release repository's `/MSP-Azure-Blueprint/` subpath and walked through a fictional project, linked finding and action, report exports and JSON reimport. Both tagged A4 report formats were rendered and visually inspected. The printed readiness checks now name the design area and affected records.

Build the candidate from the lockfile with Node.js 24. Use the output directory as the web root or place it under the repository path on a plain static server. Verify the entry point, assets, licence files, a project route refresh and a report export. Keep the release candidate and its known limitations together during approval.

```sh
npm ci --ignore-scripts
npm run check
npm audit --audit-level=high
npx playwright install chromium firefox webkit
npm run test:e2e
```

GitHub Pages publishing requires an owner-approved destination and publishing source. Treat the current private repository and local rehearsal as release review inputs. [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Known limitations and deferrals

| Item | Preview boundary |
| --- | --- |
| Azure discovery and deployment | Evidence and architecture are entered manually. Connected capabilities are deferred to later work packages. |
| Offline entry | Core work is available after the shell loads. An offline reload depends on the browser's existing cache. |
| Local storage | Projects stay in the current site and profile. Portable project files are limited to 1 MiB. |
| Direct requirements on findings | Requirements trace through the linked target decision or remediation action. A separate finding-to-requirement field is deferred. |
| Decision export formats | CSV is the preview format. A separate Markdown register is deferred. |
| Rule coverage | Ruleset `1.0.0` covers the implemented starter catalogue. Additional candidate and configurable engagement-policy rules remain future work. |
| Browser support | Playwright engine coverage is documented. Device-specific Safari, native browser zoom and spreadsheet-application checks are pending. |
| Portable schema | The preview writes `v1alpha6` and reads earlier supported versions. Stable-schema guarantees belong to a later release. |

## Public-release gates

- Obtain an independent functional and code review of the final candidate, including a first-use rehearsal and manual accessibility inspection.
- **Pre-merge screen-reader check passed.** In the fictional Northwind project at `7a1a1b4`, Windows Narrator read the Azure billing and tenant and Identity and access management candidate buttons as distinct actions. After saving, focus moved to the new finding’s **Edit** button. Narrator announced that button and “Analysis saved” without another keypress. [Recorded Narrator check](https://github.com/mafiaboy1994/MSP-Azure-Blueprint/pull/1#issuecomment-7665478080)
- Confirm the public product and repository name, rights and provenance, Git history exposure, and approval to publish.
- Confirm a working private vulnerability reporting channel for the intended public repository.
- Review the checks for the final commit and verify the approved Pages destination during publication.

The maintainer records the release decision after these gates have evidence. [Vulnerability reporting policy](../SECURITY.md) · [Release backlog](development-backlog.md#wp10--release-readiness)
