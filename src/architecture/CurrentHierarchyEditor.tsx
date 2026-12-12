import { useState } from 'react';
import type { CurrentState } from '../assessment/assessment';
import {
  ChoiceField,
  ConfirmProjectAction,
  fieldChoice,
} from '../projects/project-controls';
import { ComponentDialog } from '../target/TopologyEditor';
import { placeComponent, targetNodeTypes } from '../target/target';
import { observationLabels } from './architecture';
import type {
  ArchitectureDesign,
  CurrentComponent,
  CurrentTopology,
} from './architecture';
import { orderedNodes } from './projection';

export function CurrentHierarchyEditor({
  value,
  design,
  onSave,
}: {
  value: CurrentState;
  design: ArchitectureDesign;
  onSave: (topology: CurrentTopology) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ node?: CurrentComponent }>();
  const [removing, setRemoving] = useState<CurrentComponent>();
  const { topology } = value;
  const mapped = new Set(design.mappings.map((item) => item.currentId));
  const parents = new Set(topology.relationships.map((link) => link.parentId));

  return (
    <section className="panel architecture-panel architecture-editor">
      <div className="section-heading">
        <div>
          <h2>Record the current hierarchy</h2>
          <p>
            Record known components using aliases. Leave the parent unknown
            where placement is still being checked.
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          onClick={() => setEditor({})}
        >
          Add current component
        </button>
      </div>
      {topology.nodes.length > 0 && (
        <details className="evidence-details">
          <summary>Edit recorded components ({topology.nodes.length})</summary>
          <ul className="record-list">
            {orderedNodes(topology.nodes).map((node) => {
              const blocked = parents.has(node.id)
                ? 'Move or unlink its child components before removing it.'
                : mapped.has(node.id)
                  ? 'Remove its architecture mapping before removing it.'
                  : '';
              return (
                <li key={node.id}>
                  <div>
                    <p className="record-title">{node.name}</p>
                    <p className="project-muted">
                      {targetNodeTypes[node.kind]} ·{' '}
                      {observationLabels[node.observation]}
                    </p>
                    {blocked && <p className="project-muted">{blocked}</p>}
                  </div>
                  <div className="project-actions">
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Edit current component ' + node.name}
                      onClick={() => setEditor({ node })}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="record-action"
                      aria-label={'Remove current component ' + node.name}
                      disabled={Boolean(blocked)}
                      onClick={() => setRemoving(node)}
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
        <ComponentDialog
          mode="current"
          topology={topology}
          node={editor.node}
          onCancel={() => setEditor(undefined)}
          onSave={async (node, parentId, data) => {
            const currentNode = {
              ...node,
              observation: fieldChoice(data, 'observation', observationLabels),
              evidenceIds: data.getAll('architectureEvidence').map(String),
            };
            await onSave(placeComponent(topology, currentNode, parentId));
            setEditor(undefined);
          }}
        >
          <ChoiceField
            label="Observation status"
            name="observation"
            choices={observationLabels}
            value={editor.node?.observation ?? 'unknown'}
          />
          {value.evidenceReferences.length ? (
            <fieldset className="evidence-options target-links">
              <legend>Evidence references</legend>
              {value.evidenceReferences.map(({ id, title }) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    name="architectureEvidence"
                    value={id}
                    defaultChecked={editor.node?.evidenceIds.includes(id)}
                  />
                  {title}
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="project-muted">
              Add references in Current state to link documented or manually
              observed components.
            </p>
          )}
        </ComponentDialog>
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove current component?"
          label="Remove component"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave({
              nodes: topology.nodes.filter(({ id }) => id !== removing.id),
              relationships: topology.relationships.filter(
                ({ childId }) => childId !== removing.id,
              ),
            });
            setRemoving(undefined);
          }}
        >
          <p>
            <strong>{removing.name}</strong> will be removed from the recorded
            current hierarchy.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}
