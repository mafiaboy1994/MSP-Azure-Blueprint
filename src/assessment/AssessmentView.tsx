import { useRef, useState } from 'react';
import { ProjectFileError } from '../projects/project-file';
import {
  ChoiceField,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  TextField,
  fieldChoice,
  fieldText,
} from '../projects/project-controls';
import {
  assessmentStates,
  confidenceLevels,
  coverageFor,
  evidenceStrengths,
  reviewStates,
} from './assessment';
import type { AssessmentResponse, CurrentState } from './assessment';
import {
  assessmentAreas,
  CATALOGUE_VERSION,
  catalogueSource,
} from './catalogue';
import type { AssessmentArea, AssessmentItem } from './catalogue';
import { EvidenceRegister } from './EvidenceRegister';
import type { Finding } from '../planning/planning';

const confidenceChoices = { unrated: 'Not rated', ...confidenceLevels };

export function AssessmentView({
  value,
  findings,
  onSave,
}: {
  value: CurrentState;
  findings: Finding[];
  onSave: (state: CurrentState) => Promise<void>;
}) {
  const [areaId, setAreaId] = useState<AssessmentArea['id']>(
    assessmentAreas[0].id,
  );
  const [editing, setEditing] = useState<AssessmentItem>();
  const areaPicker = useRef<HTMLSelectElement>(null);
  const area =
    assessmentAreas.find((entry) => entry.id === areaId) ?? assessmentAreas[0];
  const byItem = new Map(
    value.assessmentResponses.map((response) => [response.itemId, response]),
  );

  return (
    <div className="authoring-stack">
      <Coverage
        responses={value.assessmentResponses}
        onSelect={(id) => {
          setAreaId(id);
          areaPicker.current?.focus();
        }}
      />
      <div className="assessment-grid">
        <section
          className="panel assessment-panel"
          aria-labelledby="assessment-questions"
        >
          <h2 id="assessment-questions">Assessment questions</h2>
          <label className="area-picker">
            Design area
            <select
              ref={areaPicker}
              value={areaId}
              onChange={(event) => {
                const selected = assessmentAreas.find(
                  (entry) => entry.id === event.currentTarget.value,
                );
                if (selected) setAreaId(selected.id);
              }}
            >
              {assessmentAreas.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
          <ol className="assessment-questions">
            {area.items.map((item) => {
              const response = byItem.get(item.id);
              return (
                <li key={item.id}>
                  <h3>{item.prompt}</h3>
                  <p className="project-muted">{item.guidance}</p>
                  <div className="assessment-answer">
                    <div>
                      <span className="project-status">
                        {assessmentStates[response?.state ?? 'notAssessed']}
                      </span>
                      {response && (
                        <p className="project-muted">
                          {evidenceStrengths[response.evidenceStrength]}{' '}
                          evidence
                          {response.confidence
                            ? ' · ' +
                              confidenceLevels[response.confidence] +
                              ' confidence'
                            : ''}
                          {' · ' + reviewStates[response.reviewStatus]}
                        </p>
                      )}
                    </div>
                    <button
                      className="project-button secondary"
                      type="button"
                      aria-label={
                        (response ? 'Edit answer' : 'Record answer') +
                        ' — ' +
                        item.prompt
                      }
                      onClick={() => setEditing(item)}
                    >
                      {response ? 'Edit answer' : 'Record answer'}
                    </button>
                  </div>
                  {response?.note && (
                    <p className="project-description">{response.note}</p>
                  )}
                  {response?.state === 'notApplicable' && (
                    <p className="project-description">
                      {response.applicabilityRationale}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="catalogue-note">
            Catalogue {CATALOGUE_VERSION} ·{' '}
            <a href={catalogueSource.url} target="_blank" rel="noreferrer">
              Microsoft landing-zone design areas
            </a>
            {' · Reviewed '}
            <time dateTime={catalogueSource.reviewedOn}>12 December 2026</time>
          </p>
        </section>
        <EvidenceRegister value={value} findings={findings} onSave={onSave} />
      </div>
      {editing && (
        <AnswerDialog
          item={editing}
          area={area}
          response={byItem.get(editing.id)}
          evidence={value.evidenceReferences}
          onCancel={() => setEditing(undefined)}
          onSave={async (answer) => {
            const previous = byItem.get(answer.itemId);
            await onSave({
              ...value,
              assessmentResponses: previous
                ? value.assessmentResponses.map((item) =>
                    item.id === previous.id ? answer : item,
                  )
                : [...value.assessmentResponses, answer],
            });
            setEditing(undefined);
          }}
        />
      )}
    </div>
  );
}

function Coverage({
  responses,
  onSelect,
}: {
  responses: AssessmentResponse[];
  onSelect: (area: AssessmentArea['id']) => void;
}) {
  const coverage = coverageFor(responses);
  return (
    <section className="panel coverage-panel" aria-labelledby="coverage-title">
      <div className="section-heading">
        <div>
          <h2 id="coverage-title">Assessment coverage</h2>
          <p>
            Recorded answers include unknowns. Evidence strength describes the
            material collected.
          </p>
        </div>
      </div>
      <dl className="coverage-numbers">
        <div>
          <dt>Assessed</dt>
          <dd>
            {coverage.assessed} of {coverage.applicable}
          </dd>
        </div>
        <div>
          <dt>Unknown</dt>
          <dd>{coverage.states.unknown}</dd>
        </div>
        <div>
          <dt>Not assessed</dt>
          <dd>{coverage.states.notAssessed}</dd>
        </div>
        <div>
          <dt>Not applicable</dt>
          <dd>{coverage.states.notApplicable}</dd>
        </div>
      </dl>
      <details className="coverage-breakdown">
        <summary>Coverage by design area</summary>
        <ul className="record-list">
          {assessmentAreas.map((area) => {
            const counts = coverageFor(responses, area.id);
            return (
              <li key={area.id}>
                <button
                  className="record-action"
                  type="button"
                  onClick={() => onSelect(area.id)}
                >
                  {area.title}
                </button>
                <div className="project-muted">
                  {counts.assessed} of {counts.applicable} assessed ·{' '}
                  {counts.states.unknown} unknown ·{' '}
                  {counts.states.notApplicable} excluded
                  {counts.assessed > 0 && (
                    <p>
                      Evidence: {counts.evidence.none} none,{' '}
                      {counts.evidence.reported} reported,{' '}
                      {counts.evidence.documented} documented,{' '}
                      {counts.evidence.observed} observed
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </details>
      <details className="coverage-breakdown">
        <summary>Evidence strength</summary>
        <dl className="project-facts">
          <div>
            <dt>None</dt>
            <dd>{coverage.evidence.none}</dd>
          </div>
          <div>
            <dt>Reported</dt>
            <dd>{coverage.evidence.reported}</dd>
          </div>
          <div>
            <dt>Documented</dt>
            <dd>{coverage.evidence.documented}</dd>
          </div>
          <div>
            <dt>Observed</dt>
            <dd>{coverage.evidence.observed}</dd>
          </div>
        </dl>
      </details>
    </section>
  );
}

function AnswerDialog({
  item,
  area,
  response,
  evidence,
  onCancel,
  onSave,
}: {
  item: AssessmentItem;
  area: AssessmentArea;
  response?: AssessmentResponse;
  evidence: CurrentState['evidenceReferences'];
  onCancel: () => void;
  onSave: (answer: AssessmentResponse) => Promise<void>;
}) {
  const [state, setState] = useState(response?.state ?? 'notAssessed');
  const [rationale, setRationale] = useState(
    response?.applicabilityRationale ?? '',
  );

  return (
    <ProjectDialog title={item.prompt}>
      <SaveRecordForm
        label="Save answer"
        onCancel={onCancel}
        onSave={async (data) => {
          const confidence = fieldChoice(data, 'confidence', confidenceChoices);
          if (state === 'notApplicable' && !rationale.trim()) {
            throw new ProjectFileError(
              'Explain why this question is not applicable to the assessed scope.',
            );
          }
          await onSave({
            id: response?.id ?? crypto.randomUUID(),
            itemId: item.id,
            itemVersion: CATALOGUE_VERSION,
            designArea: area.id,
            state,
            evidenceStrength: fieldChoice(data, 'strength', evidenceStrengths),
            confidence: confidence === 'unrated' ? null : confidence,
            scope: fieldText(data, 'scope'),
            note: fieldText(data, 'note'),
            evidenceIds: data.getAll('evidence').map(String),
            assessor: fieldText(data, 'assessor'),
            assessedOn: fieldText(data, 'assessedOn') || null,
            reviewStatus: fieldChoice(data, 'review', reviewStates),
            applicabilityRationale:
              state === 'notApplicable' ? rationale.trim() : '',
          });
        }}
      >
        <p className="project-muted">{item.guidance}</p>
        <label>
          Assessment state
          <select
            name="state"
            value={state}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(assessmentStates, next))
                setState(next as AssessmentResponse['state']);
            }}
          >
            {Object.entries(assessmentStates).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {state === 'notApplicable' && (
          <label>
            Why is this not applicable?
            <textarea
              name="rationale"
              value={rationale}
              onChange={(event) => setRationale(event.currentTarget.value)}
              required
              maxLength={2000}
              rows={3}
            />
          </label>
        )}
        {state === 'unknown' && (
          <p className="project-muted">
            Use the assessment note to record the evidence still needed.
          </p>
        )}
        <div className="form-pair">
          <ChoiceField
            label="Evidence strength"
            name="strength"
            choices={evidenceStrengths}
            value={response?.evidenceStrength ?? 'none'}
          />
          <ChoiceField
            label="Confidence"
            name="confidence"
            choices={confidenceChoices}
            value={response?.confidence ?? 'unrated'}
          />
        </div>
        <TextField
          label="Assessed scope (optional)"
          name="scope"
          value={response?.scope}
        />
        <NotesField
          label="Assessment note (optional)"
          name="note"
          value={response?.note}
        />
        {evidence.length > 0 ? (
          <fieldset className="evidence-options">
            <legend>Link evidence</legend>
            {evidence.map((record) => (
              <label key={record.id}>
                <input
                  type="checkbox"
                  name="evidence"
                  value={record.id}
                  defaultChecked={response?.evidenceIds.includes(record.id)}
                />
                {record.title}
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="project-muted">
            Add evidence to the evidence register to link it here.
          </p>
        )}
        <div className="form-pair">
          <TextField
            label="Assessor alias (optional)"
            name="assessor"
            value={response?.assessor}
          />
          <label>
            Assessment date (optional)
            <input
              type="date"
              name="assessedOn"
              defaultValue={response?.assessedOn ?? ''}
            />
          </label>
        </div>
        <ChoiceField
          label="Review status"
          name="review"
          choices={reviewStates}
          value={response?.reviewStatus ?? 'draft'}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
