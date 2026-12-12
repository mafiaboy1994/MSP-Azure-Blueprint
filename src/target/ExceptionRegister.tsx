import { useState } from 'react';
import {
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  TextField,
  fieldText,
} from '../projects/project-controls';
import { DateField, ScopeLinks } from './target-controls';
import { decisionStatuses, exceptionStatuses } from './target';
import type { DesignException, TargetState } from './target';

export function ExceptionRegister({
  target,
  onSave,
}: {
  target: TargetState;
  onSave: (exceptions: DesignException[]) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ record?: DesignException }>();
  const [removing, setRemoving] = useState<DesignException>();
  const nodes = new Map(
    target.topology.nodes.map(({ id, name }) => [id, name]),
  );
  const decisions = new Map(
    target.designDecisions.map(({ id, statement }) => [id, statement]),
  );

  return (
    <section className="panel target-panel">
      <div className="section-heading">
        <div>
          <h2>Exception register</h2>
          <p>
            Record design deviations, their remaining risk, and when they will
            be reviewed.
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          onClick={() => setEditor({})}
        >
          Add exception
        </button>
      </div>
      {target.exceptions.length === 0 ? (
        <p className="project-empty">No exceptions recorded.</p>
      ) : (
        <ul className="record-list target-records">
          {target.exceptions.map((record) => (
            <li key={record.id}>
              <div>
                <p className="record-title">{record.title}</p>
                <p className="project-muted">
                  Review on{' '}
                  <time dateTime={record.reviewOn}>{record.reviewOn}</time>
                  {record.approver ? ' · ' + record.approver : ''}
                </p>
                <details className="evidence-details">
                  <summary>Exception details</summary>
                  <dl className="target-facts">
                    {record.decisionId && (
                      <div>
                        <dt>Related decision</dt>
                        <dd>{decisions.get(record.decisionId)}</dd>
                      </div>
                    )}
                    {record.scope && (
                      <div>
                        <dt>Affected scope</dt>
                        <dd>{record.scope}</dd>
                      </div>
                    )}
                    {record.scopeNodeIds.length > 0 && (
                      <div>
                        <dt>Affected target components</dt>
                        <dd>
                          {record.scopeNodeIds
                            .map((id) => nodes.get(id))
                            .join(', ')}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>Rationale</dt>
                      <dd>{record.rationale}</dd>
                    </div>
                    {record.compensatingControls && (
                      <div>
                        <dt>Compensating controls</dt>
                        <dd>{record.compensatingControls}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Residual risk</dt>
                      <dd>{record.residualRisk}</dd>
                    </div>
                    {record.approvedOn && (
                      <div>
                        <dt>Approval date</dt>
                        <dd>
                          <time dateTime={record.approvedOn}>
                            {record.approvedOn}
                          </time>
                        </dd>
                      </div>
                    )}
                  </dl>
                </details>
              </div>
              <div className="target-record-actions">
                <span className="project-status">
                  {exceptionStatuses[record.status]}
                </span>
                <div className="project-actions">
                  <button
                    type="button"
                    className="record-action"
                    aria-label={'Edit exception ' + record.title}
                    onClick={() => setEditor({ record })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="record-action"
                    aria-label={'Remove exception ' + record.title}
                    onClick={() => setRemoving(record)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <ExceptionDialog
          record={editor.record}
          target={target}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave(
              editor.record
                ? target.exceptions.map((item) =>
                    item.id === record.id ? record : item,
                  )
                : [...target.exceptions, record],
            );
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove design exception?"
          label="Remove exception"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave(
              target.exceptions.filter(({ id }) => id !== removing.id),
            );
            setRemoving(undefined);
          }}
        >
          <p>
            <strong>{removing.title}</strong> will be removed from the exception
            register.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function ExceptionDialog({
  record,
  target,
  onCancel,
  onSave,
}: {
  record?: DesignException;
  target: TargetState;
  onCancel: () => void;
  onSave: (record: DesignException) => Promise<void>;
}) {
  const [status, setStatus] = useState(record?.status ?? 'proposed');
  const approved = status === 'approved';

  return (
    <ProjectDialog
      title={record ? 'Edit design exception' : 'Add design exception'}
    >
      <SaveRecordForm
        label="Save exception"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: record?.id ?? crypto.randomUUID(),
            title: fieldText(data, 'title'),
            decisionId: fieldText(data, 'decision') || null,
            scopeNodeIds: data.getAll('scopeNodes').map(String),
            scope: fieldText(data, 'scope'),
            rationale: fieldText(data, 'rationale'),
            compensatingControls: fieldText(data, 'controls'),
            residualRisk: fieldText(data, 'risk'),
            approver: fieldText(data, 'approver'),
            approvedOn: fieldText(data, 'approvedOn') || null,
            reviewOn: fieldText(data, 'reviewOn'),
            status,
          });
        }}
      >
        <TextField
          label="Exception title"
          name="title"
          value={record?.title}
          required
        />
        <label>
          Status
          <select
            name="status"
            value={status}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(exceptionStatuses, next))
                setStatus(next as DesignException['status']);
            }}
          >
            {Object.entries(exceptionStatuses).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Related decision
          <select name="decision" defaultValue={record?.decisionId ?? ''}>
            <option value="">None selected</option>
            {target.designDecisions.map((decision) => (
              <option key={decision.id} value={decision.id}>
                {decision.statement} ({decisionStatuses[decision.status]})
              </option>
            ))}
          </select>
        </label>
        <ScopeLinks
          nodes={target.topology.nodes}
          selected={record?.scopeNodeIds}
        />
        <NotesField
          label="Affected scope description"
          name="scope"
          value={record?.scope}
        />
        <NotesField
          label="Exception rationale"
          name="rationale"
          value={record?.rationale}
          required
        />
        <NotesField
          label="Compensating controls"
          name="controls"
          value={record?.compensatingControls}
        />
        <NotesField
          label="Residual risk"
          name="risk"
          value={record?.residualRisk}
          required
        />
        <TextField
          label="Approver"
          name="approver"
          value={record?.approver}
          required={approved}
        />
        <div className="form-pair">
          <DateField
            label="Approval date"
            name="approvedOn"
            value={record?.approvedOn}
            required={approved}
          />
          <DateField
            label="Review date"
            name="reviewOn"
            value={record?.reviewOn}
            required
          />
        </div>
      </SaveRecordForm>
    </ProjectDialog>
  );
}
