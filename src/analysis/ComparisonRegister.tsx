import { useState } from 'react';
import { assessmentAreas, assessmentItems } from '../assessment/catalogue';
import {
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  fieldText,
} from '../projects/project-controls';
import { decisionStatuses } from '../target/target';
import type { DesignDecision } from '../target/target';
import { comparisonMethods } from './analysis';
import type { Comparison } from './analysis';

export function ComparisonRegister({
  comparisons,
  decisions,
  onSave,
}: {
  comparisons: Comparison[];
  decisions: DesignDecision[];
  onSave: (comparisons: Comparison[]) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ record?: Comparison }>();
  const [removing, setRemoving] = useState<Comparison>();
  const itemById = new Map(assessmentItems.map((item) => [item.id, item]));
  const decisionById = new Map(
    decisions.map((decision) => [decision.id, decision]),
  );

  return (
    <section className="panel analysis-panel">
      <div className="section-heading">
        <div>
          <h2>Current-to-target comparisons</h2>
          <p>
            Link an assessment question to a target decision. Confirmed
            differences require an accepted decision and support for the current
            answer.
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          disabled={decisions.length === 0}
          onClick={() => setEditor({})}
        >
          Add comparison
        </button>
      </div>
      {decisions.length === 0 && (
        <p className="project-empty">
          Record a target decision to set up a comparison.
        </p>
      )}
      {decisions.length > 0 && comparisons.length === 0 && (
        <p className="project-empty">No comparisons recorded.</p>
      )}
      {comparisons.length > 0 && (
        <ul className="record-list analysis-records">
          {comparisons.map((record) => {
            const decision = decisionById.get(record.decisionId);
            const prompt = itemById.get(record.itemId)?.prompt;
            return (
              <li key={record.id}>
                <div>
                  <p className="record-title">{prompt}</p>
                  <p className="project-muted">{decision?.statement}</p>
                  <p className="project-muted">
                    {comparisonMethods[record.method]}
                    {decision && ' · ' + decisionStatuses[decision.status]}
                  </p>
                  {record.method === 'configuration' && (
                    <dl className="analysis-values">
                      <div>
                        <dt>Current value</dt>
                        <dd>{record.currentValue || 'Unknown'}</dd>
                      </div>
                      <div>
                        <dt>Target value</dt>
                        <dd>{record.targetValue || 'Undecided'}</dd>
                      </div>
                    </dl>
                  )}
                </div>
                <div className="project-actions">
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Edit comparison for ' + prompt}
                    onClick={() => setEditor({ record })}
                  >
                    Edit
                  </button>
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Remove comparison for ' + prompt}
                    onClick={() => setRemoving(record)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editor && (
        <ComparisonDialog
          record={editor.record}
          decisions={decisions}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave(
              editor.record
                ? comparisons.map((item) =>
                    item.id === record.id ? record : item,
                  )
                : [...comparisons, record],
            );
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove comparison?"
          label="Remove comparison"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave(comparisons.filter(({ id }) => id !== removing.id));
            setRemoving(undefined);
          }}
        >
          <p>
            The linked assessment answer and target decision will remain in the
            project.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function ComparisonDialog({
  record,
  decisions,
  onCancel,
  onSave,
}: {
  record?: Comparison;
  decisions: DesignDecision[];
  onCancel: () => void;
  onSave: (record: Comparison) => Promise<void>;
}) {
  const [method, setMethod] = useState(record?.method ?? 'implementation');
  return (
    <ProjectDialog title={record ? 'Edit comparison' : 'Add comparison'}>
      <SaveRecordForm
        label="Save comparison"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: record?.id ?? crypto.randomUUID(),
            itemId: fieldText(data, 'item') as Comparison['itemId'],
            decisionId: fieldText(data, 'decision'),
            method,
            currentValue:
              method === 'configuration' ? fieldText(data, 'currentValue') : '',
            targetValue:
              method === 'configuration' ? fieldText(data, 'targetValue') : '',
          });
        }}
      >
        <label>
          Current-state question
          <select name="item" required defaultValue={record?.itemId ?? ''}>
            <option value="">Choose a question</option>
            {assessmentAreas.map((area) => (
              <optgroup key={area.id} label={area.title}>
                {area.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.prompt}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Target decision
          <select
            name="decision"
            required
            defaultValue={record?.decisionId ?? ''}
          >
            <option value="">Choose a decision</option>
            {decisions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.statement} ({decisionStatuses[item.status]})
              </option>
            ))}
          </select>
        </label>
        <label>
          Comparison method
          <select
            value={method}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next === 'implementation' || next === 'configuration')
                setMethod(next);
            }}
          >
            {Object.entries(comparisonMethods).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {method === 'configuration' ? (
          <>
            <p className="project-muted">
              Use the same scope and units for both values. Leave an unconfirmed
              value blank.
            </p>
            <NotesField
              label="Current configuration value"
              name="currentValue"
              limit={500}
              value={record?.currentValue}
            />
            <NotesField
              label="Target configuration value"
              name="targetValue"
              limit={500}
              value={record?.targetValue}
            />
          </>
        ) : (
          <p className="project-muted">
            Checks whether the assessed capability is implemented where the
            linked decision calls for it.
          </p>
        )}
      </SaveRecordForm>
    </ProjectDialog>
  );
}
