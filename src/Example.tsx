import { projectsRoute, routeHref, workflowRoutes } from './routes';
import type { WorkflowRoute } from './routes';

type Stage = WorkflowRoute['id'];

const stages = {
  'current-state': {
    summary:
      'Capture the estate as it exists today and record the evidence behind each observation.',
    example:
      'Both the live order system and its test environment run in one subscription.',
    label: 'Workshop observation',
    next: 'Confirm subscription placement with an Azure administrator. The logging configuration is still unknown.',
  },
  'target-state': {
    summary:
      'Record landing-zone decisions, the requirements they address, and the trade-offs behind them.',
    example:
      'Use separate subscriptions for production and non-production workloads.',
    label: 'Proposed design decision',
    next: 'Agree on the production policy baseline and identify who will manage the two subscriptions.',
  },
  architecture: {
    summary:
      'See the recorded hierarchy, proposed design, and planned changes together.',
    example:
      'Moving the shared subscription underneath the workload management group changes its parent in the target design.',
    label: 'Illustrative architecture change',
    next: 'Open a saved project to record the current hierarchy and match it to the target.',
  },
  'gap-analysis': {
    summary:
      'Compare current observations with proposed decisions and identify where more evidence is needed.',
    example:
      'Separating the subscriptions would change the current placement of the test environment.',
    label: 'Illustrative configuration gap',
    next: 'Verify workload dependencies before deciding how to move or recreate non-production resources.',
  },
  remediation: {
    summary:
      'Turn reviewed gaps into work with clear outcomes, owners, and prerequisites.',
    example:
      'Prepare a non-production subscription and confirm that it receives the agreed guardrails.',
    label: 'Illustrative backlog item',
    next: 'Assign an owner and confirm network and policy dependencies before scheduling the change.',
  },
  reports: {
    summary:
      'Review the assessment, target design, and delivery backlog together before handing them over.',
    example:
      'The architecture report will include confirmed observations, open questions, and agreed decisions.',
    label: 'Illustrative report content',
    next: 'Confirm the engagement scope and evidence limitations before sharing a customer report.',
  },
} satisfies Record<
  Stage,
  Record<'summary' | 'example' | 'label' | 'next', string>
>;

export function Overview() {
  return (
    <>
      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow">Azure landing zones</p>
        <h1 id="page-title">Blueprint workspace</h1>
        <p>
          Assess an Azure estate, design its target landing zone, and plan the
          work to get there.
        </p>
        <a
          className="project-button intro-action"
          href={routeHref(projectsRoute)}
        >
          Open projects
        </a>
      </section>

      <div className="overview-grid">
        <section className="panel workflow" aria-labelledby="workflow-title">
          <h2 id="workflow-title">Explore the workflow</h2>
          <ol className="workflow-list">
            {workflowRoutes.map((route) => (
              <li key={route.id}>
                <a className="workflow-link" href={routeHref(route)}>
                  <span>
                    <strong>{route.label}</strong>
                    <span className="workflow-summary">
                      {stages[route.id].summary}
                    </span>
                  </span>
                  <span className="arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>

        <aside className="panel scenario" aria-labelledby="scenario-title">
          <p className="eyebrow">Fictional engagement</p>
          <h2 id="scenario-title">Northwind Cycle Works</h2>
          <p>
            A growing distributor is reviewing its Azure estate before
            onboarding a second application team.
          </p>
          <dl className="scenario-details">
            <div>
              <dt>Engagement</dt>
              <dd>Existing estate review</dd>
            </div>
            <div>
              <dt>Current layout</dt>
              <dd>Shared workload subscription</dd>
            </div>
            <div>
              <dt>Design objective</dt>
              <dd>Separate production from test</dd>
            </div>
          </dl>
        </aside>
      </div>
    </>
  );
}

export function ExampleStage({ route }: { route: WorkflowRoute }) {
  const content = stages[route.id];
  const next = workflowRoutes[workflowRoutes.indexOf(route) + 1];

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Fictional engagement / Northwind Cycle Works</p>
        <h1 id="page-title">{route.label}</h1>
        <p>{content.summary}</p>
      </header>
      <section
        className={'panel stage stage--' + route.id}
        aria-labelledby="example-title"
      >
        <p className="eyebrow">{content.label}</p>
        <h2 id="example-title">{content.example}</h2>
        <p>{content.next}</p>
      </section>
      {next && (
        <a className="next-link" href={routeHref(next)}>
          Continue to {next.label.toLowerCase()}{' '}
          <span aria-hidden="true">→</span>
        </a>
      )}
      {route.id === 'reports' && (
        <a className="next-link" href={routeHref(projectsRoute)}>
          Open projects
        </a>
      )}
    </>
  );
}
