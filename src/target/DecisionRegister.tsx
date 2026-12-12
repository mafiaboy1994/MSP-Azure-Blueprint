import { useState } from 'react';
import { assessmentAreas, catalogueSource } from '../assessment/catalogue';
import type { Requirement } from '../engagement/engagement';
import {
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  TextField,
  fieldText,
} from '../projects/project-controls';
import { DateField, LinkedRecords, ScopeLinks } from './target-controls';
import { decisionStatuses, targetGuidance } from './target';
import type {
  ActiveDecisionStatus,
  DesignDecision,
  TargetNode,
  TargetState,
} from './target';

const areas = Object.fromEntries(
  assessmentAreas.map(({ id, title }) => [id, title]),
) as Record<DesignDecision['designArea'], string>;
const activeStatuses: Record<ActiveDecisionStatus, string> = {
  unresolved: decisionStatuses.unresolved,
  proposed: decisionStatuses.proposed,
  accepted: decisionStatuses.accepted,
  rejected: decisionStatuses.rejected,
};

export function DecisionRegister({
  target,
  requirements,
  onSave,
}: {
  target: TargetState;
  requirements: Requirement[];
  onSave: (decisions: DesignDecision[]) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ record?: DesignDecision }>();
  const [replacing, setReplacing] = useState<DesignDecision>();
  const [removing, setRemoving] = useState<DesignDecision>();
  const [area, setArea] = useState('all');
  const requirementById = new Map(
    requirements.map((requirement) => [requirement.id, requirement.statement]),
  );
  const nodeById = new Map(
    target.topology.nodes.map((node) => [node.id, node.name]),
  );
  const decisionById = new Map(
    target.designDecisions.map((decision) => [decision.id, decision.statement]),
  );
  const open = target.designDecisions.filter(
    ({ status }) => status === 'unresolved' || status === 'proposed',
  ).length;
  const shown = target.designDecisions.filter(
    (record) => area === 'all' || record.designArea === area,
  );

  return (
    <section className="panel target-panel">
      <div className="section-heading">
        <div>
          <h2>Decision register</h2>
          <p>
            {open} open {open === 1 ? 'decision' : 'decisions'} ·{' '}
            {target.designDecisions.length} recorded
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          onClick={() => setEditor({})}
        >
          Add decision
        </button>
      </div>
      <label className="area-picker">
        Filter by design area
        <select
          value={area}
          onChange={(event) => setArea(event.currentTarget.value)}
        >
          <option value="all">All design areas</option>
          {Object.entries(areas).map(([id, title]) => (
            <option value={id} key={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {shown.length === 0 ? (
        <p className="project-empty">No decisions in this view.</p>
      ) : (
        <ul className="record-list target-records">
          {shown.map((record) => {
            const isHistory = record.status === 'superseded';
            const inUse =
              target.designDecisions.some(
                ({ supersededById }) => supersededById === record.id,
              ) ||
              target.exceptions.some(
                ({ decisionId }) => decisionId === record.id,
              );
            return (
              <li key={record.id}>
                <div>
                  <p className="record-title">{record.statement}</p>
                  <p className="project-muted">
                    {areas[record.designArea]} ·{' '}
                    {record.owner || 'Owner pending'}
                  </p>
                  {record.supersededById && (
                    <p className="project-muted">
                      Replaced by {decisionById.get(record.supersededById)}
                    </p>
                  )}
                  <details className="evidence-details">
                    <summary>Decision details</summary>
                    <dl className="target-facts">
                      {record.decidedOn && (
                        <div>
                          <dt>Decision date</dt>
                          <dd>
                            <time dateTime={record.decidedOn}>
                              {record.decidedOn}
                            </time>
                          </dd>
                        </div>
                      )}
                      {record.supersededFromStatus && (
                        <div>
                          <dt>Previous status</dt>
                          <dd>
                            {decisionStatuses[record.supersededFromStatus]}
                          </dd>
                        </div>
                      )}
                      {record.rationale && (
                        <div>
                          <dt>Rationale</dt>
                          <dd>{record.rationale}</dd>
                        </div>
                      )}
                      {record.alternatives && (
                        <div>
                          <dt>Alternatives</dt>
                          <dd>{record.alternatives}</dd>
                        </div>
                      )}
                      {record.tradeOffs && (
                        <div>
                          <dt>Trade-offs</dt>
                          <dd>{record.tradeOffs}</dd>
                        </div>
                      )}
                      {record.scopeNote && (
                        <div>
                          <dt>Scope notes</dt>
                          <dd>{record.scopeNote}</dd>
                        </div>
                      )}
                      {record.scopeNodeIds.length > 0 && (
                        <div>
                          <dt>Affected target components</dt>
                          <dd>
                            {record.scopeNodeIds
                              .map((id) => nodeById.get(id))
                              .join(', ')}
                          </dd>
                        </div>
                      )}
                      {record.requirementIds.length > 0 && (
                        <div>
                          <dt>Linked requirements</dt>
                          <dd>
                            <ul>
                              {record.requirementIds.map((id) => (
                                <li key={id}>{requirementById.get(id)}</li>
                              ))}
                            </ul>
                          </dd>
                        </div>
                      )}
                    </dl>
                  </details>
                  {inUse && !isHistory && (
                    <p className="project-muted">
                      Linked decisions or exceptions refer to this record.
                    </p>
                  )}
                </div>
                <div className="target-record-actions">
                  <span className="project-status">
                    {decisionStatuses[record.status]}
                  </span>
                  {!isHistory && (
                    <div className="project-actions">
                      <button
                        type="button"
                        className="record-action"
                        aria-label={'Edit decision ' + record.statement}
                        onClick={() => setEditor({ record })}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="record-action"
                        aria-label={'Supersede decision ' + record.statement}
                        onClick={() => setReplacing(record)}
                      >
                        Supersede
                      </button>
                      <button
                        type="button"
                        className="record-action"
                        aria-label={'Remove decision ' + record.statement}
                        disabled={inUse}
                        onClick={() => setRemoving(record)}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="catalogue-note">
        Guidance reviewed 12 December 2026.{' '}
        <a href={catalogueSource.url} target="_blank" rel="noreferrer">
          Microsoft landing-zone design areas
        </a>
      </p>
      {editor && (
        <DecisionDialog
          record={editor.record}
          requirements={requirements}
          nodes={target.topology.nodes}
          initialArea={
            Object.hasOwn(areas, area)
              ? (area as DesignDecision['designArea'])
              : 'organisation'
          }
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave(
              editor.record
                ? target.designDecisions.map((item) =>
                    item.id === record.id ? record : item,
                  )
                : [...target.designDecisions, record],
            );
            if (area !== 'all') setArea(record.designArea);
            setEditor(undefined);
          }}
        />
      )}
      {replacing && (
        <SupersedeDialog
          original={replacing}
          records={target.designDecisions}
          onCancel={() => setReplacing(undefined)}
          onSave={async (replacementId) => {
            const previousStatus = replacing.status;
            if (previousStatus === 'superseded') return;
            await onSave(
              target.designDecisions.map((record) =>
                record.id === replacing.id
                  ? {
                      ...record,
                      status: 'superseded',
                      supersededById: replacementId,
                      supersededFromStatus: previousStatus,
                    }
                  : record,
              ),
            );
            setReplacing(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove design decision?"
          label="Remove decision"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave(
              target.designDecisions.filter(({ id }) => id !== removing.id),
            );
            setRemoving(undefined);
          }}
        >
          <p>
            <strong>{removing.statement}</strong> will be removed from the
            target design.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function DecisionDialog({
  record,
  requirements,
  nodes,
  initialArea,
  onCancel,
  onSave,
}: {
  record?: DesignDecision;
  requirements: Requirement[];
  nodes: TargetNode[];
  initialArea: DesignDecision['designArea'];
  onCancel: () => void;
  onSave: (record: DesignDecision) => Promise<void>;
}) {
  const [area, setArea] = useState(record?.designArea ?? initialArea);
  const [status, setStatus] = useState<ActiveDecisionStatus>(
    record?.status && record.status !== 'superseded'
      ? record.status
      : 'unresolved',
  );
  const accepted = status === 'accepted';

  return (
    <ProjectDialog
      title={record ? 'Edit design decision' : 'Add design decision'}
    >
      <SaveRecordForm
        label="Save decision"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: record?.id ?? crypto.randomUUID(),
            statement: fieldText(data, 'statement'),
            designArea: area,
            rationale: fieldText(data, 'rationale'),
            alternatives: fieldText(data, 'alternatives'),
            tradeOffs: fieldText(data, 'tradeOffs'),
            requirementIds: data.getAll('requirements').map(String),
            scopeNodeIds: data.getAll('scopeNodes').map(String),
            scopeNote: fieldText(data, 'scopeNote'),
            owner: fieldText(data, 'owner'),
            status,
            decidedOn: fieldText(data, 'decidedOn') || null,
            supersededById: null,
            supersededFromStatus: null,
          });
        }}
      >
        <label>
          Design area
          <select
            name="area"
            value={area}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(areas, next))
                setArea(next as DesignDecision['designArea']);
            }}
          >
            {Object.entries(areas).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <p className="project-muted">{targetGuidance[area]}</p>
        <NotesField
          label="Decision statement"
          name="statement"
          limit={1600}
          value={record?.statement}
          required
        />
        <label>
          Status
          <select
            name="status"
            value={status}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(activeStatuses, next))
                setStatus(next as ActiveDecisionStatus);
            }}
          >
            {Object.entries(activeStatuses).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="form-pair">
          <TextField
            label="Decision owner"
            name="owner"
            value={record?.owner}
            required={accepted}
          />
          <DateField
            label="Decision date"
            name="decidedOn"
            value={record?.decidedOn}
            required={accepted}
          />
        </div>
        <NotesField
          label="Rationale"
          name="rationale"
          value={record?.rationale}
          required={accepted}
        />
        <NotesField
          label="Alternatives considered"
          name="alternatives"
          value={record?.alternatives}
        />
        <NotesField
          label="Trade-offs"
          name="tradeOffs"
          value={record?.tradeOffs}
        />
        <LinkedRecords
          label="Linked requirements"
          name="requirements"
          selected={record?.requirementIds}
          records={requirements.map(({ id, statement }) => ({
            id,
            label: statement,
          }))}
          empty="Record requirements in Engagement to link them here."
        />
        <ScopeLinks nodes={nodes} selected={record?.scopeNodeIds} />
        <NotesField
          label="Scope notes"
          name="scopeNote"
          value={record?.scopeNote}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}

function SupersedeDialog({
  original,
  records,
  onCancel,
  onSave,
}: {
  original: DesignDecision;
  records: DesignDecision[];
  onCancel: () => void;
  onSave: (replacement: string) => Promise<void>;
}) {
  const replacements = records.filter(
    ({ id, status }) =>
      id !== original.id && status !== 'superseded' && status !== 'rejected',
  );
  return (
    <ProjectDialog title="Supersede decision">
      <SaveRecordForm
        label="Keep history and supersede"
        onCancel={onCancel}
        onSave={(data) => onSave(fieldText(data, 'replacement'))}
      >
        <p className="project-muted">
          {replacements.length === 0
            ? 'Add a replacement decision first.'
            : 'The original decision will remain visible with a link to its replacement.'}
        </p>
        <label>
          Replacement decision
          <select name="replacement" required defaultValue="">
            <option value="">Select a replacement</option>
            {replacements.map(({ id, statement }) => (
              <option key={id} value={id}>
                {statement}
              </option>
            ))}
          </select>
        </label>
      </SaveRecordForm>
    </ProjectDialog>
  );
}
