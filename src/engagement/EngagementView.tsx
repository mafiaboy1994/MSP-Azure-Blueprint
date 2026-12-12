import { useState } from 'react';
import type { ReactNode } from 'react';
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
import {
  requirementCategories,
  requirementPriorities,
  requirementStatuses,
  scopeKinds,
} from './engagement';
import type { Engagement } from './engagement';

export function EngagementView({
  value,
  onSave,
}: {
  value: Engagement;
  onSave: (value: Engagement) => Promise<void>;
}) {
  const [editingPurpose, setEditingPurpose] = useState(false);

  return (
    <div className="authoring-stack">
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Engagement purpose</h2>
            <p>
              Use aliases and summarise the context without including
              credentials or personal data.
            </p>
          </div>
          <button
            className="project-button secondary"
            type="button"
            onClick={() => setEditingPurpose(true)}
          >
            Edit purpose
          </button>
        </div>
        {value.purpose && (
          <p className="project-description">{value.purpose}</p>
        )}
      </section>

      <div className="authoring-grid">
        <EngagementRegister
          title="Requirements"
          noun="requirement"
          records={value.requirements}
          onChange={(requirements) => onSave({ ...value, requirements })}
          summary={(item) => [
            item.statement,
            requirementCategories[item.category] +
              ' · ' +
              requirementPriorities[item.priority] +
              ' · ' +
              requirementStatuses[item.status],
          ]}
          fields={(item) => (
            <>
              <ChoiceField
                label="Category"
                name="category"
                choices={requirementCategories}
                value={item?.category ?? 'business'}
              />
              <NotesField
                label="Requirement statement"
                name="statement"
                value={item?.statement}
                limit={1600}
                required
              />
              <ChoiceField
                label="Priority"
                name="priority"
                choices={requirementPriorities}
                value={item?.priority ?? 'must'}
              />
              <ChoiceField
                label="Status"
                name="status"
                choices={requirementStatuses}
                value={item?.status ?? 'proposed'}
              />
              <TextField
                label="Source"
                name="source"
                value={item?.source}
                required
              />
              <NotesField
                label="Acceptance measure (optional)"
                name="acceptanceMeasure"
                value={item?.acceptanceMeasure}
              />
            </>
          )}
          read={(data, id) => ({
            id,
            category: fieldChoice(data, 'category', requirementCategories),
            statement: fieldText(data, 'statement'),
            priority: fieldChoice(data, 'priority', requirementPriorities),
            status: fieldChoice(data, 'status', requirementStatuses),
            source: fieldText(data, 'source'),
            acceptanceMeasure: fieldText(data, 'acceptanceMeasure'),
          })}
        />
        <EngagementRegister
          title="Scope and dependencies"
          noun="scope item"
          records={value.scope}
          onChange={(scope) => onSave({ ...value, scope })}
          summary={(item) => [item.statement, scopeKinds[item.kind]]}
          fields={(item) => (
            <>
              <ChoiceField
                label="Scope category"
                name="kind"
                choices={scopeKinds}
                value={item?.kind ?? 'inScope'}
              />
              <NotesField
                label="Scope statement"
                name="statement"
                value={item?.statement}
                limit={1600}
                required
              />
            </>
          )}
          read={(data, id) => ({
            id,
            kind: fieldChoice(data, 'kind', scopeKinds),
            statement: fieldText(data, 'statement'),
          })}
        />
        <EngagementRegister
          title="Stakeholders"
          noun="stakeholder"
          records={value.stakeholders}
          onChange={(stakeholders) => onSave({ ...value, stakeholders })}
          summary={(item) => [item.label, item.role]}
          fields={(item) => (
            <>
              <TextField
                label="Stakeholder alias"
                name="label"
                value={item?.label}
                required
              />
              <TextField
                label="Role or responsibility"
                name="role"
                value={item?.role}
                required
              />
            </>
          )}
          read={(data, id) => ({
            id,
            label: fieldText(data, 'label'),
            role: fieldText(data, 'role'),
          })}
        />
        <EngagementRegister
          title="Assumptions"
          noun="assumption"
          records={value.assumptions}
          onChange={(assumptions) => onSave({ ...value, assumptions })}
          summary={(item) => [item.statement]}
          fields={(item) => (
            <NotesField
              label="Assumption statement"
              name="statement"
              value={item?.statement}
              limit={1600}
              required
            />
          )}
          read={(data, id) => ({ id, statement: fieldText(data, 'statement') })}
        />
      </div>

      {editingPurpose && (
        <ProjectDialog title="Edit purpose">
          <SaveRecordForm
            label="Save purpose"
            onCancel={() => setEditingPurpose(false)}
            onSave={async (data) => {
              await onSave({ ...value, purpose: fieldText(data, 'purpose') });
              setEditingPurpose(false);
            }}
          >
            <NotesField label="Purpose" name="purpose" value={value.purpose} />
          </SaveRecordForm>
        </ProjectDialog>
      )}
    </div>
  );
}

function EngagementRegister<T extends { id: string }>({
  title,
  noun,
  records,
  onChange,
  summary,
  fields,
  read,
}: {
  title: string;
  noun: string;
  records: T[];
  onChange: (records: T[]) => Promise<void>;
  summary: (record: T) => [string, string?];
  fields: (record?: T) => ReactNode;
  read: (data: FormData, id: string) => T;
}) {
  const [editor, setEditor] = useState<{ record?: T }>();
  const [remove, setRemove] = useState<T>();
  const editorTitle = (editor?.record ? 'Edit ' : 'Add ') + noun;

  return (
    <section className="panel">
      <div className="section-heading">
        <h2>{title}</h2>
        <button
          className="project-button secondary"
          type="button"
          onClick={() => setEditor({})}
        >
          Add {noun}
        </button>
      </div>
      {records.length === 0 ? (
        <p className="project-empty">No entries yet.</p>
      ) : (
        <ul className="record-list">
          {records.map((record) => {
            const [label, details] = summary(record);
            return (
              <li key={record.id}>
                <div>
                  <p className="record-title">{label}</p>
                  {details && <p className="project-muted">{details}</p>}
                </div>
                <div className="project-actions">
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Edit ' + label}
                    onClick={() => setEditor({ record })}
                  >
                    Edit
                  </button>
                  <button
                    className="record-action"
                    type="button"
                    aria-label={'Remove ' + label}
                    onClick={() => setRemove(record)}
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
        <ProjectDialog title={editorTitle}>
          <SaveRecordForm
            label={'Save ' + noun}
            onCancel={() => setEditor(undefined)}
            onSave={async (data) => {
              const record = read(
                data,
                editor.record?.id ?? crypto.randomUUID(),
              );
              await onChange(
                editor.record
                  ? records.map((current) =>
                      current.id === record.id ? record : current,
                    )
                  : [...records, record],
              );
              setEditor(undefined);
            }}
          >
            {fields(editor.record)}
          </SaveRecordForm>
        </ProjectDialog>
      )}
      {remove && (
        <ConfirmProjectAction
          title={'Remove ' + noun + '?'}
          label="Remove entry"
          danger
          onCancel={() => setRemove(undefined)}
          onConfirm={async () => {
            await onChange(records.filter((record) => record.id !== remove.id));
            setRemove(undefined);
          }}
        >
          <p>
            <strong>{summary(remove)[0]}</strong> will be removed from this
            project.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}
