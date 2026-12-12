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
import type { Project } from '../projects/project';
import { LinkedRecords } from '../target/target-controls';
import {
  actionKinds,
  actionStatuses,
  effortBands,
  priorities,
  suggestedPriority,
} from './planning';
import type { RemediationAction, RemediationPlan } from './planning';

const priorityOptions = { suggested: 'Use suggested priority', ...priorities };
const priorityOrder = [...Object.keys(priorities), 'unassigned'];

export function RemediationView({
  project,
  onSave,
}: {
  project: Project;
  onSave: (plan: RemediationPlan) => Promise<void>;
}) {
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [editor, setEditor] = useState<{ action?: RemediationAction }>();
  const [removing, setRemoving] = useState<RemediationAction>();
  const { actions } = project.remediation;
  const findings = new Map(
    project.analysis.findings.map((finding) => [finding.id, finding]),
  );
  const actionTitles = new Map(actions.map(({ id, title }) => [id, title]));
  const requirements = new Map(
    project.engagement.requirements.map(({ id, statement }) => [id, statement]),
  );
  const items = actions
    .map((action) => {
      const suggested = suggestedPriority(action, findings);
      const priority = action.priorityOverride?.priority ?? suggested.priority;
      return { action, priority, suggested };
    })
    .filter(
      ({ action, priority }) =>
        (status === 'all' || action.status === status) &&
        (kind === 'all' || action.kind === kind) &&
        (priorityFilter === 'all' ||
          (priority ?? 'unassigned') === priorityFilter),
    )
    .sort(
      (a, b) =>
        priorityOrder.indexOf(a.priority ?? 'unassigned') -
        priorityOrder.indexOf(b.priority ?? 'unassigned'),
    );

  return (
    <section
      className="panel analysis-panel"
      aria-labelledby="remediation-backlog"
    >
      <div className="section-heading">
        <div>
          <h2 id="remediation-backlog">Action backlog</h2>
          <p>
            Plan implementation and evidence-gathering work against recorded
            findings and requirements.
          </p>
        </div>
        <button
          type="button"
          className="project-button"
          onClick={() => setEditor({})}
        >
          Add action
        </button>
      </div>
      {actions.length > 0 && (
        <div className="planning-filters">
          <label className="analysis-filter">
            Filter by status
            <select
              value={status}
              onChange={(event) => setStatus(event.currentTarget.value)}
            >
              <option value="all">All statuses</option>
              {Object.entries(actionStatuses).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="analysis-filter">
            Filter by action type
            <select
              value={kind}
              onChange={(event) => setKind(event.currentTarget.value)}
            >
              <option value="all">All action types</option>
              {Object.entries(actionKinds).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="analysis-filter">
            Filter by priority
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.currentTarget.value)}
            >
              <option value="all">All priorities</option>
              {Object.entries(priorities).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
              <option value="unassigned">Unprioritised</option>
            </select>
          </label>
        </div>
      )}
      {items.length > 0 ? (
        <ul className="record-list analysis-records">
          {items.map(({ action, priority, suggested }) => {
            const dependent = actions.some(({ dependencyIds }) =>
              dependencyIds.includes(action.id),
            );
            return (
              <li key={action.id}>
                <div>
                  <p className="record-title">{action.title}</p>
                  <p className="project-muted">
                    {actionKinds[action.kind]} · {actionStatuses[action.status]}{' '}
                    · Effort {effortBands[action.effort]}
                  </p>
                  <p className="project-description">{action.outcome}</p>
                  <p className="project-muted">
                    Owner · {action.owner || 'Unassigned'}
                    {action.phase ? ' · Phase ' + action.phase : ''}
                  </p>
                  <p>
                    <span className="project-status">
                      {priority
                        ? priorities[priority] + ' priority'
                        : 'Unprioritised'}
                    </span>
                  </p>
                  <details className="analysis-details">
                    <summary>Priority, links and delivery details</summary>
                    <dl className="analysis-values">
                      <div>
                        <dt>Suggested priority</dt>
                        <dd>
                          {suggested.priority
                            ? priorities[suggested.priority] + '. '
                            : ''}
                          {suggested.reason}
                        </dd>
                      </div>
                      {action.priorityOverride && (
                        <div>
                          <dt>Priority override rationale</dt>
                          <dd>{action.priorityOverride.rationale}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Findings</dt>
                        <dd>
                          {action.findingIds
                            .map((id) => findings.get(id)?.title)
                            .join(', ') || 'No linked findings'}
                        </dd>
                      </div>
                      {action.requirementIds.length > 0 && (
                        <div>
                          <dt>Requirements</dt>
                          <dd>
                            {action.requirementIds
                              .map((id) => requirements.get(id))
                              .join(', ')}
                          </dd>
                        </div>
                      )}
                      {action.dependencyIds.length > 0 && (
                        <div>
                          <dt>Depends on</dt>
                          <dd>
                            {action.dependencyIds
                              .map((id) => actionTitles.get(id))
                              .join(', ')}
                          </dd>
                        </div>
                      )}
                      {action.prerequisites && (
                        <div>
                          <dt>Prerequisites</dt>
                          <dd>{action.prerequisites}</dd>
                        </div>
                      )}
                      {action.acceptanceCriteria && (
                        <div>
                          <dt>Acceptance criteria</dt>
                          <dd>{action.acceptanceCriteria}</dd>
                        </div>
                      )}
                      {action.notes && (
                        <div>
                          <dt>Notes</dt>
                          <dd>{action.notes}</dd>
                        </div>
                      )}
                    </dl>
                  </details>
                  {dependent && (
                    <p className="project-muted">
                      Unlink dependent actions before removing this action.
                    </p>
                  )}
                </div>
                <div className="project-actions">
                  <button
                    type="button"
                    className="record-action"
                    aria-label={'Edit action ' + action.title}
                    onClick={() => setEditor({ action })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="record-action"
                    aria-label={'Remove action ' + action.title}
                    disabled={dependent}
                    onClick={() => setRemoving(action)}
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
          {actions.length
            ? 'No actions match these filters.'
            : 'No remediation actions recorded yet.'}
        </p>
      )}
      {editor && (
        <ActionDialog
          project={project}
          action={editor.action}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave({
              actions: editor.action
                ? actions.map((action) =>
                    action.id === record.id ? record : action,
                  )
                : [...actions, record],
            });
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove action?"
          label="Remove action"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave({
              actions: actions.filter(({ id }) => id !== removing.id),
            });
            setRemoving(undefined);
          }}
        >
          <p>
            Remove <strong>{removing.title}</strong> from the remediation
            backlog.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function ActionDialog({
  project,
  action,
  onSave,
  onCancel,
}: {
  project: Project;
  action?: RemediationAction;
  onSave: (action: RemediationAction) => Promise<void>;
  onCancel: () => void;
}) {
  const [priority, setPriority] = useState<keyof typeof priorityOptions>(
    action?.priorityOverride?.priority ?? 'suggested',
  );
  return (
    <ProjectDialog
      title={action ? 'Edit remediation action' : 'Add remediation action'}
    >
      <SaveRecordForm
        label="Save action"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: action?.id ?? crypto.randomUUID(),
            title: fieldText(data, 'title'),
            outcome: fieldText(data, 'outcome'),
            owner: fieldText(data, 'owner'),
            kind: fieldChoice(data, 'kind', actionKinds),
            status: fieldChoice(data, 'status', actionStatuses),
            effort: fieldChoice(data, 'effort', effortBands),
            phase: fieldText(data, 'phase'),
            priorityOverride:
              priority === 'suggested'
                ? null
                : { priority, rationale: fieldText(data, 'priorityRationale') },
            prerequisites: fieldText(data, 'prerequisites'),
            acceptanceCriteria: fieldText(data, 'acceptanceCriteria'),
            notes: fieldText(data, 'notes'),
            findingIds: data.getAll('findings').map(String),
            requirementIds: data.getAll('requirements').map(String),
            dependencyIds: data.getAll('dependencies').map(String),
          });
        }}
      >
        <TextField
          label="Action title"
          name="title"
          value={action?.title}
          required
        />
        <NotesField
          label="Outcome"
          name="outcome"
          value={action?.outcome}
          required
        />
        <ChoiceField
          label="Action type"
          name="kind"
          choices={actionKinds}
          value={action?.kind ?? 'implementation'}
        />
        <ChoiceField
          label="Status"
          name="status"
          choices={actionStatuses}
          value={action?.status ?? 'planned'}
        />
        <TextField
          label="Owner (optional)"
          name="owner"
          value={action?.owner}
        />
        <ChoiceField
          label="Effort"
          name="effort"
          choices={effortBands}
          value={action?.effort ?? 'unestimated'}
        />
        <TextField
          label="Delivery phase (optional)"
          name="phase"
          value={action?.phase}
        />
        <label>
          Priority
          <select
            value={priority}
            onChange={(event) =>
              setPriority(
                event.currentTarget.value as keyof typeof priorityOptions,
              )
            }
          >
            {Object.entries(priorityOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {priority !== 'suggested' && (
          <NotesField
            label="Priority override rationale"
            name="priorityRationale"
            value={action?.priorityOverride?.rationale}
            required
          />
        )}
        <LinkedRecords
          label="Related findings"
          name="findings"
          selected={action?.findingIds}
          records={project.analysis.findings.map(({ id, title }) => ({
            id,
            label: title,
          }))}
          empty="Create findings in Gap analysis to link them here."
        />
        <LinkedRecords
          label="Related requirements"
          name="requirements"
          selected={action?.requirementIds}
          records={project.engagement.requirements.map(({ id, statement }) => ({
            id,
            label: statement,
          }))}
          empty="Add requirements in Engagement to link them here."
        />
        <LinkedRecords
          label="Depends on actions"
          name="dependencies"
          selected={action?.dependencyIds}
          records={project.remediation.actions
            .filter(({ id }) => id !== action?.id)
            .map(({ id, title }) => ({ id, label: title }))}
          empty="Add another action to record a dependency."
        />
        <NotesField
          label="Other prerequisites (optional)"
          name="prerequisites"
          value={action?.prerequisites}
        />
        <NotesField
          label="Acceptance criteria (optional)"
          name="acceptanceCriteria"
          value={action?.acceptanceCriteria}
        />
        <NotesField
          label="Notes (optional)"
          name="notes"
          value={action?.notes}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
