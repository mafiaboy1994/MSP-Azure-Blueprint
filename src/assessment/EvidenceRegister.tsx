import { useState } from 'react';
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
import { evidenceTypes, sensitivities } from './assessment';
import type { CurrentState, EvidenceReference } from './assessment';
import type { Finding } from '../planning/planning';

export function EvidenceRegister({
  value,
  findings,
  onSave,
}: {
  value: CurrentState;
  findings: Finding[];
  onSave: (state: CurrentState) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ record?: EvidenceReference }>();
  const [removing, setRemoving] = useState<EvidenceReference>();

  return (
    <section
      className="panel evidence-register"
      aria-labelledby="evidence-title"
    >
      <div className="section-heading">
        <h2 id="evidence-title">Evidence register</h2>
        <button
          className="project-button secondary"
          type="button"
          onClick={() => setEditor({})}
        >
          Add evidence
        </button>
      </div>
      <p className="project-muted">
        Keep references and sanitised summaries free of credentials, tenant
        exports and personal data.
      </p>
      {value.evidenceReferences.length === 0 ? (
        <p className="project-empty">No evidence recorded yet.</p>
      ) : (
        <ul className="record-list">
          {value.evidenceReferences.map((record) => {
            const linked = value.assessmentResponses.filter((answer) =>
              answer.evidenceIds.includes(record.id),
            ).length;
            const linkedComponents = value.topology.nodes.filter((node) =>
              node.evidenceIds.includes(record.id),
            ).length;
            const linkedFindings = findings.filter((finding) =>
              finding.evidenceIds.includes(record.id),
            ).length;
            const usage = [
              linked > 0
                ? linked + (linked === 1 ? ' answer' : ' answers')
                : '',
              linkedComponents > 0
                ? linkedComponents +
                  (linkedComponents === 1
                    ? ' current component'
                    : ' current components')
                : '',
              linkedFindings > 0
                ? linkedFindings +
                  (linkedFindings === 1 ? ' finding' : ' findings')
                : '',
            ]
              .filter(Boolean)
              .join(' and ');
            return (
              <li key={record.id}>
                <div>
                  <p className="record-title">{record.title}</p>
                  <p className="project-muted">
                    {evidenceTypes[record.type]} ·{' '}
                    {sensitivities[record.sensitivity]}
                  </p>
                  <p className="project-muted">{record.source}</p>
                  {(record.locator ||
                    record.owner ||
                    record.observedOn ||
                    record.reviewedOn ||
                    record.note) && (
                    <details className="evidence-details">
                      <summary>Evidence details</summary>
                      <dl className="project-facts">
                        {record.locator && (
                          <div>
                            <dt>Reference</dt>
                            <dd>{record.locator}</dd>
                          </div>
                        )}
                        {record.owner && (
                          <div>
                            <dt>Source owner</dt>
                            <dd>{record.owner}</dd>
                          </div>
                        )}
                        {record.observedOn && (
                          <div>
                            <dt>Source date</dt>
                            <dd>
                              <time dateTime={record.observedOn}>
                                {record.observedOn}
                              </time>
                            </dd>
                          </div>
                        )}
                        {record.reviewedOn && (
                          <div>
                            <dt>Review date</dt>
                            <dd>
                              <time dateTime={record.reviewedOn}>
                                {record.reviewedOn}
                              </time>
                            </dd>
                          </div>
                        )}
                      </dl>
                      {record.note && (
                        <p className="project-description">{record.note}</p>
                      )}
                    </details>
                  )}
                  {usage && (
                    <p className="project-muted">
                      Linked to {usage}. Unlink before removing.
                    </p>
                  )}
                </div>
                <div className="project-actions">
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Edit evidence ' + record.title}
                    onClick={() => setEditor({ record })}
                  >
                    Edit
                  </button>
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Remove evidence ' + record.title}
                    disabled={Boolean(usage)}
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
        <EvidenceDialog
          record={editor.record}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave({
              ...value,
              evidenceReferences: editor.record
                ? value.evidenceReferences.map((previous) =>
                    previous.id === record.id ? record : previous,
                  )
                : [...value.evidenceReferences, record],
            });
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove evidence?"
          label="Remove evidence"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave({
              ...value,
              evidenceReferences: value.evidenceReferences.filter(
                (record) => record.id !== removing.id,
              ),
            });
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

function EvidenceDialog({
  record,
  onCancel,
  onSave,
}: {
  record?: EvidenceReference;
  onCancel: () => void;
  onSave: (evidence: EvidenceReference) => Promise<void>;
}) {
  return (
    <ProjectDialog title={record ? 'Edit evidence' : 'Add evidence'}>
      <SaveRecordForm
        label="Save evidence"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: record?.id ?? crypto.randomUUID(),
            type: fieldChoice(data, 'type', evidenceTypes),
            title: fieldText(data, 'title'),
            source: fieldText(data, 'source'),
            locator: fieldText(data, 'locator').trim(),
            owner: fieldText(data, 'owner'),
            observedOn: fieldText(data, 'observedOn') || null,
            reviewedOn: fieldText(data, 'reviewedOn') || null,
            sensitivity: fieldChoice(data, 'sensitivity', sensitivities),
            note: fieldText(data, 'note'),
          });
        }}
      >
        <TextField
          label="Evidence title"
          name="title"
          value={record?.title}
          required
        />
        <ChoiceField
          label="Evidence type"
          name="type"
          choices={evidenceTypes}
          value={record?.type ?? 'note'}
        />
        <TextField
          label="Source"
          name="source"
          value={record?.source}
          required
        />
        <TextField
          label="Reference or URL"
          name="locator"
          value={record?.locator}
          limit={500}
        />
        <TextField
          label="Source owner (optional)"
          name="owner"
          value={record?.owner}
        />
        <div className="form-pair">
          <label>
            Source date (optional)
            <input
              type="date"
              name="observedOn"
              defaultValue={record?.observedOn ?? ''}
            />
          </label>
          <label>
            Review date (optional)
            <input
              type="date"
              name="reviewedOn"
              defaultValue={record?.reviewedOn ?? ''}
            />
          </label>
        </div>
        <ChoiceField
          label="Sensitivity"
          name="sensitivity"
          choices={sensitivities}
          value={record?.sensitivity ?? 'standard'}
        />
        <NotesField
          label="Sanitised notes (optional)"
          name="note"
          value={record?.note}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
