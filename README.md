# MSP Azure Blueprint

MSP Azure Blueprint is a local-first design and assessment tool for managed service providers, cloud solution providers, and Azure platform teams.

It helps an assessor describe an existing Azure estate, design its target landing zone, compare the two states, and generate a prioritised remediation plan.

> **Public alpha · v0.1.0-alpha.4** · [GitHub Pages](https://mafiaboy1994.github.io/MSP-Azure-Blueprint/) · [Release notes and known limitations](https://github.com/mafiaboy1994/MSP-Azure-Blueprint/releases/tag/v0.1.0-alpha.4)

## Run locally

Use Node.js 24 and npm.

```sh
npm ci --ignore-scripts
npm run dev
```

`npm run check` checks source formatting, linting, types, unit tests, and the production build. Install the Playwright browsers with `npx playwright install chromium firefox webkit`, build with `npm run check`, and run `npm run test:e2e`. The full browser suite runs in Chromium. Firefox and WebKit run the starter and handover journeys. For Chromium alone, run `npm run test:e2e -- --project=chromium`. [Browser test coverage](docs/testing-strategy.md)

`npm run build` writes the static site to `dist/`. Relative assets and fragment routes let the same output run at a site root or a GitHub Pages repository subpath. The GitHub Actions workflow runs quality checks on pushes and pull requests.

## Work with local projects

Open **Projects** to create, reopen, edit, duplicate, archive, restore, or delete a project. The browser stores projects in IndexedDB. Use **Export JSON** to back up your work or move it to a different browser. **Review import** validates the file and lets you confirm it as a separate copy.

Choose **New project** to start blank, open the fictional Alderbank greenfield design, or rehearse an existing estate assessment with fictional Northwind data. **Suggested next step** on the project details page points to the next task based on the saved records.

Open a saved project and use **Engagement** to record its purpose, requirements, scope, stakeholders, and assumptions. Use **Current state** to assess the eight design areas and link answers to evidence. In **Target state**, model the proposed hierarchy, link decisions to requirements, and record exceptions with review dates. **Open fictional example** creates a sample brownfield engagement and target design that you can explore and export.

Open **Gap analysis** to review the results, link questions to target decisions under **Comparisons**, and record manual gaps or review notes. Save the evaluation date to reuse it when you reopen the project. The fictional example comes with linked comparisons.

Open **Architecture** to record the current hierarchy and link components to evidence. Switch to **Target** to review the proposed hierarchy or **Changes** to map components and see planned moves, additions, and retirements. Each view has a table and a printable layout.

Under **Architecture → Current**, choose **Import inventory** to review a fictional summary, confirm its scope, and save selected observations. Use the [Northwind inventory fixture](docs/fixtures/northwind-inventory.v1.json) with the fictional starter. The [Northwind rehearsal](docs/decisions/0009-review-inventory-evidence-locally.md#northwind-rehearsal) explains how to exercise competing matches and parent differences.

Use **Gap analysis → Findings** to triage a candidate gap or validation result and record its impact, severity, confidence, and disposition. Open **Remediation** to plan and prioritise implementation or evidence-gathering actions linked to findings and requirements.

Open **Reports and exports** from a saved project to preview the customer report and choose architecture diagrams or tables. Use **Print or save PDF** for the report and download the remediation backlog, decision register, or portable project from the same revision.

The current project format is [`v1alpha7`](src/projects/project.v1alpha7.schema.json). The app upgrades saved projects and JSON imports from `v1alpha1` through `v1alpha6`.

## Product journey

1. **Assess the current state** using structured questions and manually supplied evidence.
2. **Design the target state** across the Azure Landing Zone design areas.
3. **Validate the design** using explainable platform constraints and architectural recommendations.
4. **Compare the states** without treating unknown information as a failed control.
5. **Plan remediation** through findings, dependencies, priorities, and actionable work items.
6. **Export the engagement** as a portable project, printable architecture report, and implementation backlog.

## MVP boundary

The first release will be a static React and TypeScript application that runs entirely in the browser. It will not connect to Azure, deploy resources, modify tenants, or claim to have discovered the environment.

The MVP is a landing-zone design and decision-support product. It is not:

- a free-form architecture diagrammer;
- a one-click landing-zone deployment engine;
- a detailed workload Well-Architected Review;
- a compliance certification product;
- a replacement for MSP Access Blueprint or MSP FinOps Blueprint.

## Assessment foundation

The assessment structure follows the current [Azure Landing Zone design areas](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas):

- Azure billing and tenant
- Identity and access management
- Resource organisation
- Network topology and connectivity
- Security
- Management
- Governance
- Platform automation and DevOps

The [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/) informs workload-quality context, but detailed workload reviews are outside the MVP.

## Naming clarification

MSP Azure Blueprint is an independent community product name. It does not use the Microsoft Azure Blueprints service or its APIs. Microsoft has announced a phased retirement of that service, ending on 31 January 2027; see the [Azure Blueprints retirement guidance](https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement).

## Documentation

- [Product vision](docs/product-vision.md)
- [MVP scope](docs/mvp-scope.md)
- [Functional specification](docs/functional-specification.md)
- [Assessment framework](docs/assessment-framework.md)
- [Data model](docs/data-model.md)
- [Application architecture](docs/architecture.md)
- [Validation rules](docs/validation-rules.md)
- [Reporting and exports](docs/reporting-and-exports.md)
- [Security and privacy](docs/security.md)
- [Report a vulnerability](SECURITY.md)
- [Testing strategy](docs/testing-strategy.md)
- [Development backlog](docs/development-backlog.md)
- [Roadmap](docs/roadmap.md)

## Guiding principles

- **Evidence before assertion:** recommendations must be traceable to an answer, decision, rule, or source.
- **Current and target remain separate:** an aspiration must never be presented as an observed control.
- **Unknown is honest:** missing information is a coverage gap, not automatic non-compliance.
- **Guided, not prescriptive:** the product explains trade-offs and allows justified exceptions.
- **Local-first:** customer architecture remains on the user's device unless they deliberately export it.
- **Portable by design:** projects use a documented, versioned schema.
- **Safe before connected:** live discovery and deployment require separate security designs and are outside v0.1.

## Licensing

MSP Azure Blueprint is licensed under the [MIT License](LICENSE). The static build includes the project licence and `THIRD-PARTY-NOTICES.md` for bundled dependencies.

