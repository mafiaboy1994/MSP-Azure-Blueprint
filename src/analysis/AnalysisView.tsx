import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { confidenceLevels } from '../assessment/assessment';
import { assessmentAreas } from '../assessment/catalogue';
import { projectHref } from '../routes';
import { FindingRegister } from '../planning/FindingRegister';
import {
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  fieldText,
  projectError,
} from '../projects/project-controls';
import type { Project } from '../projects/project';
import {
  gapTypes,
  reviewDispositions,
  ruleClasses,
  severities,
  suppressibleKey,
} from './analysis';
import type {
  DerivedGap,
  ProjectAnalysis,
  References,
  ResultReview,
  RuleResult,
} from './analysis';
import { ComparisonRegister } from './ComparisonRegister';
import { ManualGapRegister } from './ManualGapRegister';
import { analyseProject } from './evaluate';

const views = {
  gaps: 'Gaps',
  rules: 'Validation rules',
  comparisons: 'Comparisons',
  findings: 'Findings',
} as const;
const stateLabels = {
  triggered: 'Needs attention',
  unknown: 'Undetermined',
  clear: 'Clear',
};
const areaNames = new Map<string, string>(
  assessmentAreas.map(({ id, title }) => [id, title]),
);

function localDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((value, index) => String(value).padStart(index ? 2 : 4, '0'))
    .join('-');
}

export function AnalysisView({
  project,
  onSave,
}: {
  project: Project;
  onSave: (analysis: ProjectAnalysis) => Promise<void>;
}) {
  const value = project.analysis;
  const [view, setView] = useState<keyof typeof views>('gaps');
  const [initialDate] = useState(localDate);
  const [date, setDate] = useState(value.evaluatedOn ?? initialDate);
  const [showClear, setShowClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ key: string; title: string }>();
  const effectiveDate = date || value.evaluatedOn || initialDate;
  const evaluation = useMemo(
    () => analyseProject(project, effectiveDate),
    [project, effectiveDate],
  );
  const reviews = new Map(value.reviews.map((item) => [item.key, item]));
  const activeRules = evaluation.ruleResults.filter(
    (rule) => rule.state !== 'clear',
  );
  const attentionRules = activeRules.filter(
    (rule) =>
      rule.exceptionIds.length === 0 &&
      reviews.get(rule.key)?.disposition !== 'suppressed',
  );
  const activeKeys = new Set(
    [...evaluation.gaps, ...activeRules].map(({ key }) => key),
  );
  const pastReviews = value.reviews.filter(({ key }) => !activeKeys.has(key));
  const decisions = project.targetState.designDecisions;

  async function saveDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSave({ ...value, evaluatedOn: date });
    } catch (failure) {
      setError(
        projectError(failure, 'The evaluation date could not be saved.'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="authoring-stack">
      <section className="panel analysis-panel">
        <div className="section-heading">
          <div>
            <h2>Evaluation context</h2>
            <p>
              Ruleset {evaluation.rulesetVersion} · {evaluation.gaps.length}{' '}
              derived gaps · {attentionRules.length} checks with results to
              review
            </p>
          </div>
          <form
            className="analysis-date"
            onSubmit={(event) => void saveDate(event)}
          >
            <label>
              Evaluation date
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <button
              className="project-button secondary"
              type="submit"
              disabled={busy}
            >
              {busy ? 'Saving…' : 'Save evaluation date'}
            </button>
          </form>
        </div>
        {error && (
          <p role="alert" className="project-error">
            {error}
          </p>
        )}
        <p className="project-muted">
          Results recalculate from the saved project. The evaluation date
          determines which exceptions are current.
        </p>
      </section>
      <div
        className="project-actions target-views"
        role="group"
        aria-label="Analysis views"
      >
        {(Object.keys(views) as (keyof typeof views)[]).map((item) => (
          <button
            key={item}
            type="button"
            className="project-button secondary"
            aria-pressed={item === view}
            onClick={() => setView(item)}
          >
            {views[item]}
          </button>
        ))}
      </div>
      {view === 'comparisons' && (
        <ComparisonRegister
          comparisons={value.comparisons}
          decisions={decisions}
          onSave={(comparisons) => onSave({ ...value, comparisons })}
        />
      )}
      {view === 'findings' && (
        <FindingRegister
          project={project}
          evaluation={evaluation}
          onSave={(findings) => onSave({ ...value, findings })}
        />
      )}
      {view === 'gaps' && (
        <>
          <section className="panel analysis-panel">
            <h2>Derived gaps</h2>
            {evaluation.gaps.length === 0 ? (
              <p className="project-empty">
                No gaps were derived from the assessment and linked decisions.
              </p>
            ) : (
              <ul className="record-list analysis-records">
                {evaluation.gaps.map((gap) => (
                  <li key={gap.key}>
                    <GapRow
                      gap={gap}
                      projectId={project.metadata.id}
                      review={reviews.get(gap.key)}
                      onReview={() =>
                        setEditing({ key: gap.key, title: gap.title })
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <ManualGapRegister
            gaps={value.manualGaps}
            decisions={decisions}
            onSave={(manualGaps) => onSave({ ...value, manualGaps })}
          />
        </>
      )}
      {view === 'rules' && (
        <section className="panel analysis-panel">
          <div className="section-heading">
            <div>
              <h2>Validation results</h2>
              <p>
                Azure platform limits, completeness checks, and recommendations
                have separate labels.
              </p>
            </div>
            <label className="analysis-toggle">
              <input
                type="checkbox"
                checked={showClear}
                onChange={(event) => setShowClear(event.currentTarget.checked)}
              />
              Show clear checks
            </label>
          </div>
          {(showClear ? evaluation.ruleResults : activeRules).length === 0 ? (
            <p className="project-empty">No checks need attention.</p>
          ) : (
            <ul className="record-list analysis-records">
              {(showClear ? evaluation.ruleResults : activeRules).map(
                (rule) => (
                  <li key={rule.key}>
                    <RuleRow
                      result={rule}
                      projectId={project.metadata.id}
                      review={reviews.get(rule.key)}
                      onReview={() =>
                        setEditing({ key: rule.key, title: rule.title })
                      }
                    />
                  </li>
                ),
              )}
            </ul>
          )}
        </section>
      )}
      {view !== 'comparisons' && pastReviews.length > 0 && (
        <section className="panel analysis-panel">
          <details className="evidence-details">
            <summary>
              Reviews for inactive results ({pastReviews.length})
            </summary>
            <ul className="record-list analysis-records">
              {pastReviews.map((review) => (
                <li key={review.key}>
                  <div>
                    <p className="record-title">{review.title}</p>
                    <ReviewDetails review={review} />
                  </div>
                  <button
                    className="record-action"
                    type="button"
                    onClick={() => setEditing(review)}
                  >
                    Edit review
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
      {editing && (
        <ReviewDialog
          result={editing}
          current={reviews.get(editing.key)}
          exceptions={
            suppressibleKey(editing.key)
              ? project.targetState.exceptions.filter(
                  (exception) =>
                    exception.id === reviews.get(editing.key)?.exceptionId ||
                    exception.scopeNodeIds.includes(
                      editing.key.slice(editing.key.lastIndexOf(':') + 1),
                    ),
                )
              : []
          }
          onCancel={() => setEditing(undefined)}
          onSave={async (record) => {
            await onSave({
              ...value,
              reviews: [
                ...value.reviews.filter(({ key }) => key !== record.key),
                record,
              ],
            });
            setEditing(undefined);
          }}
        />
      )}
    </div>
  );
}

function GapRow({
  gap,
  projectId,
  review,
  onReview,
}: {
  gap: DerivedGap;
  projectId: string;
  review?: ResultReview;
  onReview: () => void;
}) {
  return (
    <>
      <div>
        <span className="project-status">{gapTypes[gap.type]}</span>
        <p className="record-title">{gap.title}</p>
        <p className="project-muted">
          {areaNames.get(gap.area)} · Confidence{' '}
          {gap.confidence ? confidenceLevels[gap.confidence] : 'unrated'}
        </p>
        <dl className="analysis-values">
          <div>
            <dt>Current</dt>
            <dd>{gap.currentValue}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd>{gap.targetValue}</dd>
          </div>
        </dl>
        <ResultDetails
          title="Comparison details"
          references={gap.references}
          projectId={projectId}
        >
          <p>{gap.explanation}</p>
          <p>
            <strong>Method.</strong> {gap.method}
          </p>
          <p>
            <strong>Next action.</strong> {gap.recommendation}
          </p>
        </ResultDetails>
        {review && <ReviewDetails review={review} />}
      </div>
      <button className="record-action" type="button" onClick={onReview}>
        Review result
      </button>
    </>
  );
}

function RuleRow({
  result,
  projectId,
  review,
  onReview,
}: {
  result: RuleResult;
  projectId: string;
  review?: ResultReview;
  onReview: () => void;
}) {
  const summary =
    review?.disposition === 'suppressed'
      ? 'Suppressed advisory'
      : result.exceptionIds.length
        ? 'Approved exception recorded'
        : stateLabels[result.state];
  const subject = result.references[0]?.label;
  return (
    <>
      <div>
        <span className="project-status">
          {ruleClasses[result.classification]}
        </span>
        <p className="record-title">{result.title}</p>
        <p className="project-muted">
          {summary}
          {result.state === 'triggered' && ' · ' + severities[result.severity]}
          {subject && ' · ' + subject}
        </p>
        <p className="project-description">{result.explanation}</p>
        <ResultDetails
          title="Rule details"
          references={result.references}
          projectId={projectId}
        >
          <p className="project-muted">
            {result.ruleId} · Rule {result.ruleVersion} · Ruleset{' '}
            {result.rulesetVersion} · {result.evaluatedOn}
          </p>
          <p>
            <strong>Applies to.</strong> {result.applicability}
          </p>
          <dl className="analysis-values">
            {result.facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p>
            <strong>Next action.</strong> {result.guidance}
          </p>
          {result.sources.length > 0 && (
            <ul className="analysis-sources">
              {result.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.label}
                  </a>
                  {' · Reviewed '}
                  <time dateTime={source.reviewedOn}>{source.reviewedOn}</time>
                </li>
              ))}
            </ul>
          )}
        </ResultDetails>
        {review && <ReviewDetails review={review} />}
      </div>
      {result.state !== 'clear' && (
        <button className="record-action" type="button" onClick={onReview}>
          Review result
        </button>
      )}
    </>
  );
}

function ResultDetails({
  title,
  references,
  projectId,
  children,
}: {
  title: string;
  references: References[];
  projectId: string;
  children: ReactNode;
}) {
  const links = {
    project: 'details',
    area: 'assessment',
    item: 'assessment',
    response: 'assessment',
    evidence: 'assessment',
    requirement: 'engagement',
    component: 'target',
    decision: 'target',
    exception: 'target',
  } as const;
  return (
    <details className="analysis-details">
      <summary>{title}</summary>
      {children}
      <ul className="analysis-sources" aria-label="Related project records">
        {references.map((reference) => (
          <li key={reference.kind + ':' + reference.entityId}>
            <a href={projectHref(projectId, links[reference.kind])}>
              {reference.label}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ReviewDetails({ review }: { review: ResultReview }) {
  return (
    <div className="analysis-review">
      <span className="project-status">
        Review · {reviewDispositions[review.disposition]}
      </span>
      {review.reason && <p>{review.reason}</p>}
      {review.note && <p className="project-description">{review.note}</p>}
    </div>
  );
}

function ReviewDialog({
  result,
  current,
  exceptions,
  onCancel,
  onSave,
}: {
  result: { key: string; title: string };
  current?: ResultReview;
  exceptions: Project['targetState']['exceptions'];
  onCancel: () => void;
  onSave: (review: ResultReview) => Promise<void>;
}) {
  const [disposition, setDisposition] = useState(
    current?.disposition ?? 'open',
  );
  return (
    <ProjectDialog title="Review analysis result">
      <SaveRecordForm
        label="Save review"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            ...result,
            disposition,
            reason: fieldText(data, 'reason'),
            note: fieldText(data, 'note'),
            exceptionId: fieldText(data, 'exception') || null,
          });
        }}
      >
        <p className="record-title">{result.title}</p>
        {exceptions.length > 0 && (
          <label>
            Related design exception
            <select name="exception" defaultValue={current?.exceptionId ?? ''}>
              <option value="">None selected</option>
              {exceptions.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Disposition
          <select
            value={disposition}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(reviewDispositions, next))
                setDisposition(next as ResultReview['disposition']);
            }}
          >
            {Object.entries(reviewDispositions)
              .filter(
                ([key]) => key !== 'suppressed' || suppressibleKey(result.key),
              )
              .map(([key, title]) => (
                <option value={key} key={key}>
                  {title}
                </option>
              ))}
          </select>
        </label>
        <NotesField
          label="Disposition rationale"
          name="reason"
          value={current?.reason}
          required={disposition === 'suppressed'}
        />
        <NotesField label="Assessor note" name="note" value={current?.note} />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
