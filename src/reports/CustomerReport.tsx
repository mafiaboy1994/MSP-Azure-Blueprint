import type { ReactNode } from 'react';
import {
  approvedOnDate,
  gapTypes,
  reviewDispositions,
  ruleClasses,
  severities,
} from '../analysis/analysis';
import {
  ChangesDiagram,
  ChangesTable,
  HierarchyDiagram,
  HierarchyTable,
} from '../architecture/ArchitectureViews';
import {
  assessmentStates,
  confidenceLevels,
  evidenceStrengths,
  evidenceTypes,
  reviewStates,
  sensitivities,
} from '../assessment/assessment';
import { assessmentAreas, catalogueSource } from '../assessment/catalogue';
import { scopeKinds } from '../engagement/engagement';
import {
  actionKinds,
  actionStatuses,
  effortBands,
  findingClasses,
  findingDispositions,
  priorities,
} from '../planning/planning';
import { statusName } from '../projects/project';
import { decisionStatuses, exceptionStatuses } from '../target/target';
import type { ReportSnapshot } from './report';

type Fact = [term: string, value: ReactNode];

function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="report-facts">
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ReportSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="report-section" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}

function EvidenceLabels({
  ids,
  names,
}: {
  ids: string[];
  names: ReadonlyMap<string, string>;
}) {
  return (
    <>
      {ids
        .map((id) => names.get(id))
        .filter(Boolean)
        .join('; ') || 'No linked evidence'}
    </>
  );
}

export function CustomerReport({
  report,
  table,
}: {
  report: ReportSnapshot;
  table: boolean;
}) {
  const { project, coverage, evaluation, findings, actions, assessmentPeriod } =
    report;
  const { metadata, engagement, currentState, targetState, provenance } =
    project;
  const evidence = currentState.evidenceReferences;
  const evidenceNames = new Map(evidence.map(({ id, title }) => [id, title]));
  const scopeNames = new Map(
    [...currentState.topology.nodes, ...targetState.topology.nodes].map(
      ({ id, name }) => [id, name],
    ),
  );
  const decisions = new Map(
    targetState.designDecisions.map((decision) => [decision.id, decision]),
  );
  const exceptions = new Map(
    targetState.exceptions.map((exception) => [exception.id, exception]),
  );
  const requirements = new Map(
    engagement.requirements.map(({ id, statement }) => [id, statement]),
  );
  const findingNames = new Map(findings.map(({ id, title }) => [id, title]));
  const actionNames = new Map(
    actions.map(({ action }) => [action.id, action.title]),
  );
  const reviews = new Map(
    project.analysis.reviews.map((review) => [review.key, review]),
  );
  const attention = evaluation.ruleResults.filter(
    ({ state }) => state !== 'clear',
  );
  const acceptedDecisions = targetState.designDecisions.filter(
    ({ status }) => status === 'accepted',
  );
  const openDecisions = targetState.designDecisions.filter(
    ({ status }) => status === 'unresolved' || status === 'proposed',
  );
  const evidenceGaps = evaluation.gaps.filter(
    ({ type }) => type === 'evidence',
  );
  const evidenceWork = actions.filter(
    ({ action }) => action.kind === 'evidence' && action.status !== 'completed',
  );
  const findingsNeedingEvidence = findings.filter(
    ({ disposition }) => disposition === 'evidence',
  );
  const sourceByReview = new Map(
    evaluation.ruleResults
      .flatMap(({ sources }) => sources)
      .map((source) => [source.url + source.reviewedOn, source]),
  );

  return (
    <article
      className="panel customer-report"
      aria-labelledby="customer-report-title"
    >
      <header className="report-cover">
        <p className="report-kicker">
          MSP Azure Blueprint · Landing-zone assessment
        </p>
        <h2 id="customer-report-title">{metadata.name}</h2>
        {metadata.customerAlias && metadata.customerAlias !== metadata.name && (
          <p>{metadata.customerAlias}</p>
        )}
        <p>
          {statusName[metadata.status]} · Project revision {report.revision} ·
          Evaluation {report.evaluatedOn}
        </p>
        <p className="report-muted">
          {report.evaluationDateSaved
            ? 'Uses the saved evaluation date.'
            : 'Evaluation uses the UTC date when this report was generated.'}
        </p>
      </header>

      <ReportSection
        id="report-engagement"
        title="Engagement purpose and scope"
      >
        <p>
          {engagement.purpose ||
            metadata.description ||
            'No engagement purpose recorded.'}
        </p>
        {engagement.scope.length > 0 ? (
          <ul>
            {engagement.scope.map(({ id, kind, statement }) => (
              <li key={id}>
                <strong>{scopeKinds[kind]}</strong> · {statement}
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">
            No in-scope items, exclusions, or dependencies recorded.
          </p>
        )}
      </ReportSection>

      <ReportSection id="report-summary" title="Executive summary">
        <Facts
          items={[
            [
              'Applicable assessment items with a recorded assessment state',
              coverage.assessed + ' of ' + coverage.applicable,
            ],
            ['Unknown current-state answers', coverage.states.unknown],
            ['Accepted target decisions', acceptedDecisions.length],
            [
              'Governed findings and planned actions',
              findings.length + ' findings · ' + actions.length + ' actions',
            ],
          ]}
        />
      </ReportSection>

      <ReportSection
        id="report-limitations"
        title="Limitations, assumptions and evidence coverage"
      >
        <p>
          Assessors manually recorded the information for this scope and
          assessment period. MSP Azure Blueprint did not connect to Azure or
          verify the estate automatically. Use the findings to support
          architectural decisions. They do not constitute regulatory
          certification, legal advice, or a guarantee of security or
          availability.
        </p>
        <Facts
          items={[
            [
              'Assessment period',
              assessmentPeriod
                ? assessmentPeriod.startsOn === assessmentPeriod.endsOn
                  ? assessmentPeriod.startsOn
                  : assessmentPeriod.startsOn + ' to ' + assessmentPeriod.endsOn
                : 'No assessment dates recorded',
            ],
            [
              'Evidence strength on assessed items',
              'Reported ' +
                coverage.evidence.reported +
                ' · Documented ' +
                coverage.evidence.documented +
                ' · Manually observed ' +
                coverage.evidence.observed +
                ' · None ' +
                coverage.evidence.none,
            ],
            [
              'Assessment coverage',
              'Unknown ' +
                coverage.states.unknown +
                ' · Not assessed ' +
                coverage.states.notAssessed +
                ' · Not applicable ' +
                coverage.states.notApplicable,
            ],
          ]}
        />
        <h4>Recorded assumptions</h4>
        {engagement.assumptions.length ? (
          <ul>
            {engagement.assumptions.map(({ id, statement }) => (
              <li key={id}>{statement}</li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">No assumptions recorded.</p>
        )}
      </ReportSection>

      <ReportSection
        id="report-current"
        title="Current-state assessment by design area"
      >
        {report.areas.map(
          ({ id, title, coverage: areaCoverage, observations }) => (
            <div className="report-block" key={id}>
              <h4>{title}</h4>
              <p className="report-muted">
                {areaCoverage.assessed} of {areaCoverage.applicable} applicable
                items assessed
              </p>
              <ul className="report-records">
                {observations.map(({ id: itemId, prompt, response }) => (
                  <li key={itemId} className="report-record">
                    <p className="report-record-title">{prompt}</p>
                    <p>
                      {assessmentStates[response?.state ?? 'notAssessed']}
                      {response &&
                        ' · Evidence strength ' +
                          evidenceStrengths[response.evidenceStrength] +
                          ' · ' +
                          reviewStates[response.reviewStatus]}
                      {response?.confidence &&
                        ' · Confidence ' +
                          confidenceLevels[response.confidence]}
                    </p>
                    {response?.scope && (
                      <p className="report-muted">Scope · {response.scope}</p>
                    )}
                    {response?.state === 'notApplicable' &&
                      response.applicabilityRationale && (
                        <p>{response.applicabilityRationale}</p>
                      )}
                    {response?.note && <p>{response.note}</p>}
                    {response && response.evidenceIds.length > 0 && (
                      <p className="report-muted">
                        Evidence ·{' '}
                        <EvidenceLabels
                          ids={response.evidenceIds}
                          names={evidenceNames}
                        />
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </ReportSection>

      <ReportSection id="report-architecture" title="Landing-zone architecture">
        <h4>Current-state hierarchy</h4>
        {table ? (
          <HierarchyTable
            rows={report.architecture.current}
            side="current"
            evidence={evidence}
          />
        ) : (
          <HierarchyDiagram
            rows={report.architecture.current}
            side="current"
            evidence={evidence}
            interactive={false}
            headingLevel={5}
          />
        )}
        <h4>Target-state hierarchy</h4>
        <p className="report-muted">
          The target hierarchy shows the proposed design.
        </p>
        {table ? (
          <HierarchyTable
            rows={report.architecture.target}
            side="target"
            evidence={evidence}
          />
        ) : (
          <HierarchyDiagram
            rows={report.architecture.target}
            side="target"
            evidence={evidence}
            interactive={false}
            headingLevel={5}
          />
        )}
        <h4>Current-to-target changes</h4>
        {table ? (
          <ChangesTable
            changes={report.architecture.changes}
            evidence={evidence}
          />
        ) : (
          <ChangesDiagram
            changes={report.architecture.changes}
            evidence={evidence}
          />
        )}
      </ReportSection>

      <ReportSection
        id="report-decisions"
        title="Target design decisions and trade-offs"
      >
        {targetState.designDecisions.length ? (
          <ul className="report-records">
            {targetState.designDecisions.map((decision) => (
              <li className="report-record" key={decision.id}>
                <p className="report-record-title">{decision.statement}</p>
                <p>
                  {decisionStatuses[decision.status]} ·{' '}
                  {
                    assessmentAreas.find(({ id }) => id === decision.designArea)
                      ?.title
                  }
                </p>
                <Facts
                  items={[
                    ['Rationale', decision.rationale || 'Unrecorded'],
                    ['Alternatives', decision.alternatives || 'Unrecorded'],
                    ['Trade-offs', decision.tradeOffs || 'Unrecorded'],
                    [
                      'Owner and date',
                      (decision.owner || 'Unassigned') +
                        ' · ' +
                        (decision.decidedOn ?? 'Undated'),
                    ],
                    [
                      'Affected scope',
                      [
                        decision.scopeNote,
                        ...decision.scopeNodeIds.map((id) =>
                          scopeNames.get(id),
                        ),
                      ]
                        .filter(Boolean)
                        .join('; ') || 'Unrecorded',
                    ],
                    ...(decision.requirementIds.length
                      ? [
                          [
                            'Related requirements',
                            decision.requirementIds
                              .map((id) => requirements.get(id))
                              .join('; '),
                          ] as Fact,
                        ]
                      : []),
                    ...(decision.supersededById
                      ? [
                          [
                            'Superseding decision',
                            decisions.get(decision.supersededById)?.statement,
                          ] as Fact,
                        ]
                      : []),
                  ]}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">No target design decisions recorded.</p>
        )}
      </ReportSection>

      <ReportSection
        id="report-readiness"
        title="Target-readiness and consistency checks"
      >
        <p>
          {
            evaluation.ruleResults.filter(({ state }) => state === 'clear')
              .length
          }{' '}
          clear ·{' '}
          {attention.filter(({ state }) => state === 'triggered').length}{' '}
          triggered ·{' '}
          {attention.filter(({ state }) => state === 'unknown').length}{' '}
          undetermined
        </p>
        {attention.length ? (
          <ul className="report-records">
            {attention.map((result) => {
              const review = reviews.get(result.key);
              const area = assessmentAreas.find(({ id }) => id === result.area);
              const subjects = [
                ...new Set(
                  result.references
                    .filter(
                      ({ kind }) =>
                        kind !== 'area' &&
                        kind !== 'response' &&
                        kind !== 'evidence',
                    )
                    .map(({ label }) => label),
                ),
              ];
              return (
                <li className="report-record" key={result.key}>
                  <p className="report-record-title">{result.title}</p>
                  <p>
                    {ruleClasses[result.classification]} ·{' '}
                    {result.state === 'triggered'
                      ? 'Triggered'
                      : 'Undetermined'}
                    {area && ' · ' + area.title}
                  </p>
                  <p>{result.explanation}</p>
                  {subjects.length > 0 && (
                    <p className="report-muted">
                      Affected records · {subjects.join('; ')}
                    </p>
                  )}
                  <p>Guidance · {result.guidance}</p>
                  {result.facts.map(({ label, value }, index) => (
                    <p className="report-muted" key={label + index}>
                      {label} · {value}
                    </p>
                  ))}
                  {review && (
                    <p>
                      Result review · {reviewDispositions[review.disposition]}
                      {review.reason && ' · ' + review.reason}
                    </p>
                  )}
                  {result.exceptionIds.length > 0 && (
                    <p>
                      Covered by a current exception ·{' '}
                      {result.exceptionIds
                        .map((id) => exceptions.get(id)?.title)
                        .join('; ')}
                    </p>
                  )}
                  <p className="report-muted">
                    {result.ruleId} · Rule {result.ruleVersion}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="report-muted">
            No triggered or undetermined checks for this evaluation.
          </p>
        )}
      </ReportSection>

      <ReportSection id="report-findings" title="Prioritised findings">
        {findings.length ? (
          <ul className="report-records">
            {findings.map((finding) => {
              const { origin } = finding;
              const linked = actions.filter(({ action }) =>
                action.findingIds.includes(finding.id),
              );
              return (
                <li className="report-record" key={finding.id}>
                  <p className="report-record-title">{finding.title}</p>
                  <p>
                    {findingClasses[origin.classification]} ·{' '}
                    {findingDispositions[finding.disposition]} · Severity{' '}
                    {finding.severity
                      ? severities[finding.severity]
                      : 'Unrated'}{' '}
                    · Confidence{' '}
                    {finding.confidence
                      ? confidenceLevels[finding.confidence]
                      : 'Unrated'}
                  </p>
                  {!report.activeResultKeys.has(origin.key) && (
                    <p className="report-muted">
                      Original result inactive in this evaluation
                    </p>
                  )}
                  <p>
                    {origin.subject && <strong>{origin.subject} </strong>}
                    {origin.explanation}
                  </p>
                  <Facts
                    items={[
                      ['Recorded impact', finding.impact || 'Unrecorded'],
                      [
                        'Affected scope',
                        finding.scopeIds
                          .map((id) => scopeNames.get(id))
                          .join('; ') || 'No linked components',
                      ],
                      [
                        'Supporting evidence',
                        <EvidenceLabels
                          ids={finding.evidenceIds}
                          names={evidenceNames}
                        />,
                      ],
                      ...(origin.comparison
                        ? ([
                            [
                              'Recorded current',
                              origin.comparison.current || 'Unconfirmed',
                            ],
                            [
                              'Recorded target',
                              origin.comparison.target || 'Undecided',
                            ],
                            ['Comparison method', origin.comparison.method],
                          ] as Fact[])
                        : []),
                      ...(origin.recommendation
                        ? [
                            [
                              'Source recommendation',
                              origin.recommendation,
                            ] as Fact,
                          ]
                        : []),
                      ...(finding.reason
                        ? [['Disposition rationale', finding.reason] as Fact]
                        : []),
                      ...(finding.context
                        ? [['Assessor context', finding.context] as Fact]
                        : []),
                      ...(finding.decisionId
                        ? [
                            [
                              'Related decision',
                              decisions.get(finding.decisionId)?.statement,
                            ] as Fact,
                          ]
                        : []),
                      ...(finding.exceptionId
                        ? [
                            [
                              'Related exception',
                              exceptions.get(finding.exceptionId)?.title,
                            ] as Fact,
                          ]
                        : []),
                      ...(linked.length
                        ? [
                            [
                              'Related actions',
                              linked
                                .map(({ action }) => action.title)
                                .join('; '),
                            ] as Fact,
                          ]
                        : []),
                    ]}
                  />
                  {origin.rule && (
                    <>
                      <p className="report-muted">
                        {origin.rule.id} · Rule {origin.rule.version} · Ruleset{' '}
                        {origin.rule.ruleset} · Evaluated{' '}
                        {origin.rule.evaluatedOn} ·{' '}
                        {origin.rule.state === 'unknown'
                          ? 'Undetermined'
                          : 'Triggered'}
                      </p>
                      {origin.rule.sources.length > 0 && (
                        <ul>
                          {origin.rule.sources.map((source) => (
                            <li key={source.url}>
                              <a href={source.url}>{source.label}</a> · Reviewed{' '}
                              {source.reviewedOn}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="report-muted">
            No governed findings recorded. Candidate checks and evidence gaps
            are shown in their respective sections.
          </p>
        )}
      </ReportSection>

      <ReportSection
        id="report-exceptions"
        title="Exceptions and recorded risks"
      >
        {targetState.exceptions.length ? (
          <ul className="report-records">
            {targetState.exceptions.map((exception) => (
              <li className="report-record" key={exception.id}>
                <p className="report-record-title">{exception.title}</p>
                <p>
                  {exceptionStatuses[exception.status]}
                  {exception.status === 'approved' &&
                    (approvedOnDate(exception, report.evaluatedOn)
                      ? ' · Current on evaluation date'
                      : ' · Outside the evaluation coverage window')}
                </p>
                <Facts
                  items={[
                    [
                      'Affected scope',
                      [
                        exception.scope,
                        ...exception.scopeNodeIds.map((id) =>
                          scopeNames.get(id),
                        ),
                      ]
                        .filter(Boolean)
                        .join('; ') || 'Unrecorded',
                    ],
                    ['Residual risk', exception.residualRisk || 'Unrecorded'],
                    ['Rationale', exception.rationale || 'Unrecorded'],
                    [
                      'Compensating controls',
                      exception.compensatingControls || 'Unrecorded',
                    ],
                    [
                      'Approval and review',
                      (exception.approver || 'Unassigned') +
                        ' · ' +
                        (exception.approvedOn ?? 'No approval date') +
                        ' · Review ' +
                        exception.reviewOn,
                    ],
                    ...(exception.decisionId
                      ? [
                          [
                            'Related decision',
                            decisions.get(exception.decisionId)?.statement,
                          ] as Fact,
                        ]
                      : []),
                  ]}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">No design exceptions recorded.</p>
        )}
      </ReportSection>

      <ReportSection id="report-roadmap" title="Remediation roadmap">
        {actions.length ? (
          <ul className="report-records">
            {actions.map(({ action, priority, suggested }) => (
              <li className="report-record" key={action.id}>
                <p className="report-record-title">{action.title}</p>
                <p>
                  {actionKinds[action.kind]} · {actionStatuses[action.status]} ·{' '}
                  {priority
                    ? priorities[priority] + ' priority'
                    : 'Unprioritised'}
                </p>
                <p>{action.outcome}</p>
                <Facts
                  items={[
                    ['Priority basis', suggested.reason],
                    ...(action.priorityOverride
                      ? [
                          [
                            'Override rationale',
                            action.priorityOverride.rationale,
                          ] as Fact,
                        ]
                      : []),
                    [
                      'Owner, effort and phase',
                      (action.owner || 'Unassigned') +
                        ' · ' +
                        effortBands[action.effort] +
                        ' · ' +
                        (action.phase || 'No phase recorded'),
                    ],
                    [
                      'Linked findings',
                      action.findingIds
                        .map((id) => findingNames.get(id))
                        .join('; ') || 'None recorded',
                    ],
                    ...(action.requirementIds.length
                      ? [
                          [
                            'Related requirements',
                            action.requirementIds
                              .map((id) => requirements.get(id))
                              .join('; '),
                          ] as Fact,
                        ]
                      : []),
                    ...(action.dependencyIds.length
                      ? [
                          [
                            'Depends on',
                            action.dependencyIds
                              .map((id) => actionNames.get(id))
                              .join('; '),
                          ] as Fact,
                        ]
                      : []),
                    ...(action.prerequisites
                      ? [['Prerequisites', action.prerequisites] as Fact]
                      : []),
                    ...(action.acceptanceCriteria
                      ? [
                          [
                            'Acceptance criteria',
                            action.acceptanceCriteria,
                          ] as Fact,
                        ]
                      : []),
                    ...(action.notes ? [['Notes', action.notes] as Fact] : []),
                  ]}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">No remediation actions recorded.</p>
        )}
      </ReportSection>

      <ReportSection
        id="report-open"
        title="Unresolved questions and evidence actions"
      >
        {openDecisions.length +
          evidenceGaps.length +
          evidenceWork.length +
          findingsNeedingEvidence.length >
        0 ? (
          <ul className="report-records">
            {openDecisions.map(({ id, statement, status }) => (
              <li key={id}>
                {decisionStatuses[status]} decision · {statement}
              </li>
            ))}
            {evidenceGaps.map((gap) => (
              <li key={gap.key}>
                {gapTypes[gap.type]} ·{' '}
                {gap.references.find(({ kind }) => kind === 'item')?.label ??
                  gap.title}{' '}
                {gap.recommendation}
              </li>
            ))}
            {findingsNeedingEvidence.map(({ id, title }) => (
              <li key={id}>Finding disposition · Gather evidence · {title}</li>
            ))}
            {evidenceWork.map(({ action }) => (
              <li key={action.id}>
                {actionKinds[action.kind]} · {action.title} ·{' '}
                {actionStatuses[action.status]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">
            No unresolved decisions, candidate evidence gaps, or outstanding
            evidence actions in this revision.
          </p>
        )}
      </ReportSection>

      <ReportSection id="report-provenance" title="Provenance and source notes">
        <Facts
          items={[
            ['Project ID and revision', metadata.id + ' · ' + report.revision],
            ['Saved project updated (UTC)', metadata.updatedAt],
            ['Generated at (UTC)', report.generatedAt],
            ['Reporting application version', report.applicationVersion],
            ...(provenance.applicationVersion !== report.applicationVersion
              ? [
                  [
                    'Project application version',
                    provenance.applicationVersion,
                  ] as Fact,
                ]
              : []),
            ['Project schema', project.schemaVersion],
            ['Assessment catalogue', provenance.catalogueVersion],
            ['Evaluated ruleset', evaluation.rulesetVersion],
            ['Evaluation date', report.evaluatedOn],
          ]}
        />
        <ul>
          <li>
            <a href={catalogueSource.url}>Azure Landing Zone design areas</a> ·
            Reviewed {catalogueSource.reviewedOn}
          </li>
          {[...sourceByReview.values()].map((source) => (
            <li key={source.url + source.reviewedOn}>
              <a href={source.url}>{source.label}</a> · Reviewed{' '}
              {source.reviewedOn}
            </li>
          ))}
        </ul>
        <h4>Recorded evidence references</h4>
        {evidence.length ? (
          <ul className="report-records">
            {evidence.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.title}</strong> · {evidenceTypes[entry.type]} ·{' '}
                {sensitivities[entry.sensitivity]}
                {entry.sensitivity === 'standard' &&
                  entry.source &&
                  ' · ' + entry.source}
                {entry.observedOn && ' · Source date ' + entry.observedOn}
                {entry.reviewedOn && ' · Reviewed ' + entry.reviewedOn}
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-muted">No evidence references recorded.</p>
        )}
      </ReportSection>
    </article>
  );
}
