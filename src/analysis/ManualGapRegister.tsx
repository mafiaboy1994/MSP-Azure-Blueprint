import { useState } from 'react';
import {
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  TextField,
  fieldText,
} from '../projects/project-controls';
import type { DesignDecision } from '../target/target';
import type { ManualGap } from './analysis';

export function ManualGapRegister({
  gaps,
  decisions,
  onSave,
}: {
  gaps: ManualGap[];
  decisions: DesignDecision[];
  onSave: (gaps: ManualGap[]) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ record?: ManualGap }>();
  const [removing, setRemoving] = useState<ManualGap>();
  const decisionById = new Map(
    decisions.map((item) => [item.id, item.statement]),
  );

  return (
    <section className="panel analysis-panel">
      <div className="section-heading">
        <div>
          <h2>Manual gaps</h2>
          <p>Record differences that need assessor judgement.</p>
        </div>
        <button
          className="project-button secondary"
          type="button"
          onClick={() => setEditor({})}
        >
          Add manual gap
        </button>
      </div>
      {gaps.length === 0 ? (
        <p className="project-empty">No manual gaps recorded.</p>
      ) : (
        <ul className="record-list analysis-records">
          {gaps.map((item) => (
            <li key={item.id}>
              <div>
                <p className="record-title">{item.title}</p>
                <dl className="analysis-values">
                  <div>
                    <dt>Current</dt>
                    <dd>{item.currentValue || 'Unconfirmed'}</dd>
                  </div>
                  <div>
                    <dt>Target</dt>
                    <dd>{item.targetValue || 'Undecided'}</dd>
                  </div>
                </dl>
                <p className="project-description">{item.rationale}</p>
                {item.decisionId && (
                  <p className="project-muted">
                    Related decision · {decisionById.get(item.decisionId)}
                  </p>
                )}
              </div>
              <div className="project-actions">
                <button
                  className="record-action"
                  type="button"
                  aria-label={'Edit manual gap ' + item.title}
                  onClick={() => setEditor({ record: item })}
                >
                  Edit
                </button>
                <button
                  className="record-action"
                  type="button"
                  aria-label={'Remove manual gap ' + item.title}
                  onClick={() => setRemoving(item)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <ProjectDialog
          title={editor.record ? 'Edit manual gap' : 'Add manual gap'}
        >
          <SaveRecordForm
            label="Save manual gap"
            onCancel={() => setEditor(undefined)}
            onSave={async (data) => {
              const record = {
                id: editor.record?.id ?? crypto.randomUUID(),
                title: fieldText(data, 'title'),
                currentValue: fieldText(data, 'currentValue'),
                targetValue: fieldText(data, 'targetValue'),
                rationale: fieldText(data, 'rationale'),
                decisionId: fieldText(data, 'decision') || null,
              };
              await onSave(
                editor.record
                  ? gaps.map((gap) => (gap.id === record.id ? record : gap))
                  : [...gaps, record],
              );
              setEditor(undefined);
            }}
          >
            <TextField
              label="Gap title"
              name="title"
              value={editor.record?.title}
              required
            />
            <NotesField
              label="Current value"
              name="currentValue"
              limit={500}
              value={editor.record?.currentValue}
            />
            <NotesField
              label="Target value"
              name="targetValue"
              limit={500}
              value={editor.record?.targetValue}
            />
            <NotesField
              label="Assessor rationale"
              name="rationale"
              value={editor.record?.rationale}
              required
            />
            <label>
              Related decision
              <select
                name="decision"
                defaultValue={editor.record?.decisionId ?? ''}
              >
                <option value="">None selected</option>
                {decisions.map((decision) => (
                  <option key={decision.id} value={decision.id}>
                    {decision.statement}
                  </option>
                ))}
              </select>
            </label>
          </SaveRecordForm>
        </ProjectDialog>
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove manual gap?"
          label="Remove gap"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave(gaps.filter(({ id }) => id !== removing.id));
            setRemoving(undefined);
          }}
        >
          <p>
            <strong>{removing.title}</strong> will be removed from this project.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}
