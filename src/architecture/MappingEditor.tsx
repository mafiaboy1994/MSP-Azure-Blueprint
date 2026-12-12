import { useState } from 'react';
import type { TargetNode, TargetTopology } from '../target/target';
import { targetNodeTypes } from '../target/target';
import {
  ConfirmProjectAction,
  NotesField,
  ProjectDialog,
  SaveRecordForm,
  fieldText,
} from '../projects/project-controls';
import { mappingLabels } from './architecture';
import type {
  ArchitectureDesign,
  ArchitectureMapping,
  CurrentTopology,
} from './architecture';
import { orderedNodes } from './projection';

export function MappingEditor({
  current,
  target,
  value,
  onSave,
}: {
  current: CurrentTopology;
  target: TargetTopology;
  value: ArchitectureDesign;
  onSave: (architecture: ArchitectureDesign) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ mapping?: ArchitectureMapping }>();
  const [removing, setRemoving] = useState<ArchitectureMapping>();
  const currentNames = new Map(current.nodes.map(({ id, name }) => [id, name]));
  const targetNames = new Map(target.nodes.map(({ id, name }) => [id, name]));
  const canAdd =
    current.nodes.length >
      value.mappings.filter(({ currentId }) => currentId !== null).length ||
    target.nodes.length >
      value.mappings.filter(({ targetId }) => targetId !== null).length;

  return (
    <section className="panel architecture-panel architecture-editor">
      <div className="section-heading">
        <div>
          <h2>Component mappings</h2>
          <p>
            Match equivalent components. Record an addition or retirement
            explicitly when it is part of the plan.
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          disabled={!canAdd}
          onClick={() => setEditor({})}
        >
          Add mapping
        </button>
      </div>
      {value.mappings.length > 0 && (
        <details className="evidence-details">
          <summary>Edit mappings ({value.mappings.length})</summary>
          <ul className="record-list">
            {value.mappings.map((item) => {
              const names = [
                item.currentId ? currentNames.get(item.currentId) : undefined,
                item.targetId ? targetNames.get(item.targetId) : undefined,
              ]
                .filter(Boolean)
                .join(' → ');
              return (
                <li key={item.id}>
                  <div>
                    <p className="record-title">{names}</p>
                    <p className="project-muted">
                      {mappingLabels[item.intention]}
                    </p>
                  </div>
                  <div className="project-actions">
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Edit mapping ' + names}
                      onClick={() => setEditor({ mapping: item })}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Remove mapping ' + names}
                      onClick={() => setRemoving(item)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {editor && (
        <MappingDialog
          record={editor.mapping}
          current={current.nodes}
          target={target.nodes}
          mappings={value.mappings}
          onCancel={() => setEditor(undefined)}
          onSave={async (record) => {
            await onSave({
              mappings: editor.mapping
                ? value.mappings.map((item) =>
                    item.id === record.id ? record : item,
                  )
                : [...value.mappings, record],
            });
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove architecture mapping?"
          label="Remove mapping"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave({
              mappings: value.mappings.filter(({ id }) => id !== removing.id),
            });
            setRemoving(undefined);
          }}
        >
          <p>
            The recorded components will remain available for another mapping.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function MappingDialog({
  record,
  current,
  target,
  mappings,
  onSave,
  onCancel,
}: {
  record?: ArchitectureMapping;
  current: TargetNode[];
  target: TargetNode[];
  mappings: ArchitectureMapping[];
  onSave: (mapping: ArchitectureMapping) => Promise<void>;
  onCancel: () => void;
}) {
  const other = mappings.filter(({ id }) => id !== record?.id);
  const freeCurrent = orderedNodes(
    current.filter((node) => !other.some((item) => item.currentId === node.id)),
  );
  const freeTarget = orderedNodes(
    target.filter((node) => !other.some((item) => item.targetId === node.id)),
  );
  const canMatch = freeCurrent.some((node) =>
    freeTarget.some((candidate) => candidate.kind === node.kind),
  );
  const [intention, setIntention] = useState<ArchitectureMapping['intention']>(
    record?.intention ??
      (canMatch ? 'match' : freeTarget.length ? 'add' : 'retire'),
  );
  const [currentId, setCurrentId] = useState(record?.currentId ?? '');
  const [targetId, setTargetId] = useState(record?.targetId ?? '');
  const match = intention === 'match';
  const before = freeCurrent.find(({ id }) => id === currentId);
  const currentOptions = match
    ? freeCurrent.filter((node) =>
        freeTarget.some((candidate) => candidate.kind === node.kind),
      )
    : freeCurrent;
  const targetOptions = match
    ? freeTarget.filter(({ kind }) => kind === before?.kind)
    : freeTarget;

  return (
    <ProjectDialog
      title={record ? 'Edit architecture mapping' : 'Add architecture mapping'}
    >
      <SaveRecordForm
        label="Save mapping"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave({
            id: record?.id ?? crypto.randomUUID(),
            intention,
            note: fieldText(data, 'mappingNote'),
            currentId: intention === 'add' ? null : currentId,
            targetId: intention === 'retire' ? null : targetId,
          });
        }}
      >
        <label>
          Mapping type
          <select
            value={intention}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (Object.hasOwn(mappingLabels, next)) {
                setIntention(next as ArchitectureMapping['intention']);
                setCurrentId('');
                setTargetId('');
              }
            }}
          >
            <option value="match" disabled={!canMatch}>
              {mappingLabels.match}
            </option>
            <option value="add" disabled={!freeTarget.length}>
              {mappingLabels.add}
            </option>
            <option value="retire" disabled={!freeCurrent.length}>
              {mappingLabels.retire}
            </option>
          </select>
        </label>
        {intention !== 'add' && (
          <label>
            Current component
            <select
              required
              value={currentId}
              onChange={(event) => {
                setCurrentId(event.currentTarget.value);
                if (match) setTargetId('');
              }}
            >
              <option value="">Choose current component</option>
              {currentOptions.map(({ id, name, kind }) => (
                <option key={id} value={id}>
                  {name} ({targetNodeTypes[kind]})
                </option>
              ))}
            </select>
          </label>
        )}
        {intention !== 'retire' && (
          <label>
            Target component
            <select
              required
              value={targetId}
              onChange={(event) => setTargetId(event.currentTarget.value)}
            >
              <option value="">Choose target component</option>
              {targetOptions.map(({ id, name, kind }) => (
                <option key={id} value={id}>
                  {name} ({targetNodeTypes[kind]})
                </option>
              ))}
            </select>
          </label>
        )}
        <NotesField
          label="Mapping note (optional)"
          name="mappingNote"
          value={record?.note}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
