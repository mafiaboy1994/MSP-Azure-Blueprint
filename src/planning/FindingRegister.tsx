import { useLayoutEffect, useRef, useState } from 'react';
import { severities } from '../analysis/analysis';
import type { analyseProject } from '../analysis/evaluate';
import { confidenceLevels } from '../assessment/assessment';
import { assessmentAreas } from '../assessment/catalogue';
import {
  ChoiceField,
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  TextField,
  fieldChoice,
  fieldText,
} from '../projects/project-controls';
import type { Project } from '../projects/project';
import { projectHref } from '../routes';
import { exceptionStatuses } from '../target/target';
import { LinkedRecords } from '../target/target-controls';
import {
  canSuppressFinding,
  createFinding,
  findingCandidates,
  findingClasses,
  findingDispositions,
} from './planning';
import type { Finding } from './planning';

const severityOptions = { unassigned: 'Unrated', ...severities };
const confidenceOptions = { unassigned: 'Unrated', ...confidenceLevels };

export function FindingRegister({
  project,
  evaluation,
  onSave,
}: {
  project: Project;
  evaluation: ReturnType<typeof analyseProject>;
  onSave: (findings: Finding[]) => Promise<void>;
}) {
  const findings = project.analysis.findings;
  const [editor, setEditor] = useState<{ finding: Finding; isNew: boolean }>();
  const [removing, setRemoving] = useState<Finding>();
  const [disposition, setDisposition] = useState('all');
  const [focusFindingId, setFocusFindingId] = useState<string>();
  const savedFindingButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (focusFindingId) savedFindingButton.current?.focus();
  }, [focusFindingId]);

  const candidates = findingCandidates(project, evaluation);
  const registered = new Set(findings.map(({ origin }) => origin.key));
  const active = new Set(candidates.map(({ origin }) => origin.key));
  const available = candidates
    .filter(({ origin }) => !registered.has(origin.key))
    .map((candidate) => {
      const { area, title, subject } = candidate.origin;
      const designArea = assessmentAreas.find(({ id }) => id === area)?.title;
      const sourceLabel = [title, designArea, subject]
        .filter(Boolean)
        .join(' · ');
      return { candidate, designArea, sourceLabel };
    });
  const labelCounts = new Map<string, number>();
  for (const { sourceLabel } of available) {
    labelCounts.set(sourceLabel, (labelCounts.get(sourceLabel) ?? 0) + 1);
  }
  const visible = findings.filter(
    (finding) => disposition === 'all' || finding.disposition === disposition,
  );
  const { targetState, currentState, remediation } = project;
  const evidence = new Map(
    currentState.evidenceReferences.map(({ id, title }) => [id, title]),
  );
  const scope = new Map(
    [...currentState.topology.nodes, ...targetState.topology.nodes].map(
      ({ id, name }) => [id, name],
    ),
  );
  const decisions = new Map(
    targetState.designDecisions.map(({ id, statement }) => [id, statement]),
  );
  const exceptions = new Map(
    targetState.exceptions.map((exception) => [exception.id, exception]),
  );

  return (
    <>
      <section
        className="panel analysis-panel"
        aria-labelledby="governed-findings"
      >
        <div className="section-heading">
          <div>
            <h2 id="governed-findings">Findings</h2>
            <p>
              Record impact, severity, confidence, and a disposition for each
              finding.
            </p>
          </div>
          <a
            className="project-button secondary"
            href={projectHref(project.metadata.id, 'remediation')}
          >
            Open remediation backlog
          </a>
        </div>
        {findings.length > 0 && (
          <label className="analysis-filter">
            Filter by disposition
            <select
              value={disposition}
              onChange={(event) => setDisposition(event.currentTarget.value)}
            >
              <option value="all">All dispositions</option>
              {Object.entries(findingDispositions).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {visible.length ? (
          <ul className="record-list analysis-records">
            {visible.map((finding) => {
              const { origin } = finding;
              const linked = remediation.actions.filter(({ findingIds }) =>
                findingIds.includes(finding.id),
              );
              const exception = finding.exceptionId
                ? exceptions.get(finding.exceptionId)
                : undefined;
              const designArea = assessmentAreas.find(
                ({ id }) => id === origin.area,
              );
              return (
                <li key={finding.id}>
                  <div>
                    <p className="record-title">{finding.title}</p>
                    <p className="project-muted">
                      {findingClasses[origin.classification]}
                      {designArea ? ' · ' + designArea.title : ''}
                    </p>
                    <p className="project-muted">
                      Severity ·{' '}
                      {finding.severity
                        ? severities[finding.severity]
                        : 'Unrated'}{' '}
                      · Confidence ·{' '}
                      {finding.confidence
                        ? confidenceLevels[finding.confidence]
                        : 'Unrated'}
                    </p>
                    <div className="project-actions">
                      <span className="project-status">
                        {findingDispositions[finding.disposition]}
                      </span>
                      {!active.has(origin.key) && (
                        <span className="project-status">
                          Source result inactive
                        </span>
                      )}
                    </div>
                    {finding.reason && (
                      <p className="project-description">{finding.reason}</p>
                    )}
                    <details className="analysis-details">
                      <summary>Source, evidence and impact</summary>
                      <p className="record-title">{origin.title}</p>
                      {origin.subject && (
                        <p className="project-muted">{origin.subject}</p>
                      )}
                      <p className="project-description">
                        {origin.explanation}
                      </p>
                      {origin.recommendation && (
                        <p className="project-description">
                          {origin.recommendation}
                        </p>
                      )}
                      {origin.comparison && (
                        <dl className="analysis-values">
                          <div>
                            <dt>Recorded current</dt>
                            <dd>
                              {origin.comparison.current || 'Unconfirmed'}
                            </dd>
                          </div>
                          <div>
                            <dt>Recorded target</dt>
                            <dd>{origin.comparison.target || 'Undecided'}</dd>
                          </div>
                          <div>
                            <dt>Comparison method</dt>
                            <dd>{origin.comparison.method}</dd>
                          </div>
                        </dl>
                      )}
                      {origin.rule && (
                        <>
                          <p className="project-muted">
                            {origin.rule.state === 'unknown'
                              ? 'Rule result undetermined'
                              : 'Rule triggered'}
                          </p>
                          <p className="project-muted">
                            {origin.rule.id} · Rule {origin.rule.version} ·
                            Ruleset {origin.rule.ruleset} ·{' '}
                            {origin.rule.evaluatedOn}
                          </p>
                          {origin.rule.sources.length > 0 && (
                            <ul className="analysis-sources">
                              {origin.rule.sources.map((source) => (
                                <li key={source.url}>
                                  <a
                                    href={source.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {source.label}
                                  </a>{' '}
                                  · Reviewed {source.reviewedOn}
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                      <dl className="analysis-values">
                        <div>
                          <dt>Impact</dt>
                          <dd>{finding.impact || 'Unrecorded'}</dd>
                        </div>
                        <div>
                          <dt>Assessor context</dt>
                          <dd>{finding.context || 'Unrecorded'}</dd>
                        </div>
                        <div>
                          <dt>Evidence</dt>
                          <dd>
                            {finding.evidenceIds
                              .map((id) => evidence.get(id))
                              .join(', ') || 'No linked evidence'}
                          </dd>
                        </div>
                        <div>
                          <dt>Affected scope</dt>
                          <dd>
                            {finding.scopeIds
                              .map((id) => scope.get(id))
                              .join(', ') || 'No linked components'}
                          </dd>
                        </div>
                        {finding.decisionId && (
                          <div>
                            <dt>Design decision</dt>
                            <dd>{decisions.get(finding.decisionId)}</dd>
                          </div>
                        )}
                        {exception && (
                          <div>
                            <dt>Related exception</dt>
                            <dd>
                              {exception.title} ·{' '}
                              {exceptionStatuses[exception.status]} · Review{' '}
                              {exception.reviewOn}
                            </dd>
                          </div>
                        )}
                        {linked.length > 0 && (
                          <div>
                            <dt>Remediation actions</dt>
                            <dd>
                              {linked.map(({ title }) => title).join(', ')}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </details>
                    {linked.length > 0 && (
                      <p className="project-muted">
                        Unlink the remediation actions before removing this
                        finding.
                      </p>
                    )}
                  </div>
                  <div className="project-actions">
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Edit finding ' + finding.title}
                      ref={
                        finding.id === focusFindingId
                          ? savedFindingButton
                          : undefined
                      }
                      onClick={() => setEditor({ finding, isNew: false })}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Remove finding ' + finding.title}
                      disabled={linked.length > 0}
                      onClick={() => setRemoving(finding)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="project-empty">
            {findings.length
              ? 'No findings match this disposition.'
              : 'No findings recorded. Review the candidate results below.'}
          </p>
        )}
      </section>
      <section
        className="panel analysis-panel"
        aria-labelledby="candidate-findings"
      >
        <h2 id="candidate-findings">Candidate results</h2>
        {available.length ? (
          <ul className="record-list analysis-records">
            {available.map(({ candidate, designArea, sourceLabel }, index) => {
              const { origin } = candidate;
              return (
                <li key={origin.key}>
                  <div>
                    <p className="record-title">{origin.title}</p>
                    <p className="project-muted">
                      {[
                        findingClasses[origin.classification],
                        designArea,
                        origin.explanation,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {origin.subject && (
                      <p className="project-muted">{origin.subject}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="record-action"
                    aria-label={
                      (labelCounts.get(sourceLabel) ?? 0) > 1
                        ? 'Create finding (candidate ' +
                          (index + 1) +
                          ') from ' +
                          sourceLabel
                        : 'Create finding from ' + sourceLabel
                    }
                    onClick={() =>
                      setEditor({
                        finding: createFinding(candidate),
                        isNew: true,
                      })
                    }
                  >
                    Create finding
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="project-empty">
            No candidate results are available for triage.
          </p>
        )}
      </section>
      {editor && (
        <FindingDialog
          project={project}
          finding={editor.finding}
          isNew={editor.isNew}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave(
              editor.isNew
                ? [...findings, record]
                : findings.map((finding) =>
                    finding.id === record.id ? record : finding,
                  ),
            );
            if (editor.isNew) {
              if (disposition !== 'all' && disposition !== record.disposition)
                setDisposition('all');
              setFocusFindingId(record.id);
            }
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove finding?"
          label="Remove finding"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave(findings.filter(({ id }) => id !== removing.id));
            setRemoving(undefined);
          }}
        >
          <p>
            Remove <strong>{removing.title}</strong> from the findings register.
          </p>
        </ConfirmProjectAction>
      )}
    </>
  );
}

function FindingDialog({
  project,
  finding,
  isNew,
  onSave,
  onCancel,
}: {
  project: Project;
  finding: Finding;
  isNew: boolean;
  onSave: (finding: Finding) => Promise<void>;
  onCancel: () => void;
}) {
  const [disposition, setDisposition] = useState(finding.disposition);
  const { currentState, targetState } = project;
  return (
    <ProjectDialog title={isNew ? 'Create finding' : 'Edit finding'}>
      <SaveRecordForm
        label="Save finding"
        onCancel={onCancel}
        onSave={async (data) => {
          const severity = fieldChoice(data, 'severity', severityOptions);
          const confidence = fieldChoice(data, 'confidence', confidenceOptions);
          await onSave({
            ...finding,
            title: fieldText(data, 'title'),
            severity: severity === 'unassigned' ? null : severity,
            confidence: confidence === 'unassigned' ? null : confidence,
            disposition,
            reason: fieldText(data, 'reason'),
            impact: fieldText(data, 'impact'),
            context: fieldText(data, 'context'),
            decisionId: fieldText(data, 'decision') || null,
            exceptionId: fieldText(data, 'exception') || null,
            scopeIds: data.getAll('scope').map(String),
            evidenceIds: data.getAll('evidence').map(String),
          });
        }}
      >
        <p className="project-muted">
          {findingClasses[finding.origin.classification]} ·{' '}
          {finding.origin.title}
        </p>
        <TextField
          label="Finding title"
          name="title"
          value={finding.title}
          required
        />
        <ChoiceField
          label="Severity"
          name="severity"
          choices={severityOptions}
          value={finding.severity ?? 'unassigned'}
        />
        <ChoiceField
          label="Confidence"
          name="confidence"
          choices={confidenceOptions}
          value={finding.confidence ?? 'unassigned'}
        />
        <label>
          Disposition
          <select
            value={disposition}
            onChange={(event) =>
              setDisposition(
                event.currentTarget.value as Finding['disposition'],
              )
            }
          >
            {Object.entries(findingDispositions)
              .filter(
                ([key]) =>
                  key !== 'suppressed' || canSuppressFinding(finding.origin),
              )
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        <NotesField
          label="Disposition rationale"
          name="reason"
          value={finding.reason}
          required={disposition === 'suppressed'}
        />
        <NotesField
          label="Impact (optional)"
          name="impact"
          value={finding.impact}
        />
        <NotesField
          label="Assessor context (optional)"
          name="context"
          value={finding.context}
        />
        <LinkedRecords
          label="Evidence references"
          name="evidence"
          selected={finding.evidenceIds}
          records={currentState.evidenceReferences.map(({ id, title }) => ({
            id,
            label: title,
          }))}
          empty="Record evidence in Current state to link it here."
        />
        <LinkedRecords
          label="Affected components"
          name="scope"
          selected={finding.scopeIds}
          records={[
            ...currentState.topology.nodes.map(({ id, name }) => ({
              id,
              label: 'Current · ' + name,
            })),
            ...targetState.topology.nodes.map(({ id, name }) => ({
              id,
              label: 'Target · ' + name,
            })),
          ]}
          empty="Record architecture components to link the affected scope."
        />
        <label>
          Related design decision
          <select name="decision" defaultValue={finding.decisionId ?? ''}>
            <option value="">None selected</option>
            {targetState.designDecisions.map(({ id, statement }) => (
              <option key={id} value={id}>
                {statement}
              </option>
            ))}
          </select>
        </label>
        <label>
          Related design exception
          <select name="exception" defaultValue={finding.exceptionId ?? ''}>
            <option value="">None selected</option>
            {targetState.exceptions.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </SaveRecordForm>
    </ProjectDialog>
  );
}
