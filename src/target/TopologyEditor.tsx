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
import { availableParents, subscriptionRoles, targetNodeTypes } from './target';
import type {
  TargetNode,
  TargetNodeKind,
  TargetState,
  TargetTopology,
} from './target';

export function TopologyEditor({
  target,
  onSave,
}: {
  target: TargetState;
  onSave: (topology: TargetTopology) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ node?: TargetNode }>();
  const [removing, setRemoving] = useState<TargetNode>();
  const { topology } = target;
  const nodes = new Map(topology.nodes.map((node) => [node.id, node]));
  const parents = new Map(
    topology.relationships.map((link) => [link.childId, link.parentId]),
  );
  const children = new Map<string, TargetNode[]>();
  for (const node of nodes.values()) {
    const parent = parents.get(node.id);
    if (parent) children.set(parent, [...(children.get(parent) ?? []), node]);
  }
  const roots = topology.nodes.filter((node) => node.kind === 'tenant');
  const unplaced = topology.nodes.filter(
    (node) => node.kind !== 'tenant' && !parents.has(node.id),
  );

  function rows(roots: TargetNode[]) {
    const items: { node: TargetNode; depth: number }[] = [];
    function walk(node: TargetNode, depth: number) {
      items.push({ node, depth });
      for (const child of children.get(node.id) ?? []) walk(child, depth + 1);
    }
    for (const root of roots) walk(root, 0);
    return items.map(({ node, depth }) => {
      const parentId = parents.get(node.id);
      const parent = parentId ? nodes.get(parentId) : undefined;
      const inUse =
        target.designDecisions.some((item) =>
          item.scopeNodeIds.includes(node.id),
        ) ||
        target.exceptions.some((item) => item.scopeNodeIds.includes(node.id));
      const reason = children.has(node.id)
        ? 'Move its child components before removing it.'
        : inUse
          ? 'Unlink its decisions and exceptions before removing it.'
          : '';
      return (
        <li
          key={node.id}
          style={{ marginInlineStart: Math.min(depth, 5) * 10 }}
        >
          <div>
            <p className="record-title">{node.name}</p>
            <p className="project-muted">
              {targetNodeTypes[node.kind]}
              {node.subscriptionRole
                ? ' · ' + subscriptionRoles[node.subscriptionRole]
                : ''}
              {parent ? ' · Under ' + parent.name : ''}
            </p>
            {node.owner && <p className="project-muted">Owner {node.owner}</p>}
            {node.purpose && (
              <p className="project-description">{node.purpose}</p>
            )}
            {reason && <p className="project-muted">{reason}</p>}
          </div>
          <div className="project-actions">
            <button
              type="button"
              className="record-action"
              aria-label={'Edit component ' + node.name}
              onClick={() => setEditor({ node })}
            >
              Edit
            </button>
            <button
              type="button"
              className="record-action"
              aria-label={'Remove component ' + node.name}
              disabled={Boolean(reason)}
              onClick={() => setRemoving(node)}
            >
              Remove
            </button>
          </div>
        </li>
      );
    });
  }

  return (
    <section className="panel target-panel">
      <div className="section-heading">
        <div>
          <h2>Target hierarchy</h2>
          <p>
            Place management groups and subscriptions under a tenant root. Use
            subscriptions to anchor logical platform and workload components.
          </p>
        </div>
        <button
          className="project-button"
          type="button"
          onClick={() => setEditor({})}
        >
          Add component
        </button>
      </div>
      {roots.length ? (
        <ul className="record-list" aria-label="Components under tenant roots">
          {rows(roots)}
        </ul>
      ) : (
        <p className="project-empty">
          Add a tenant root to start the hierarchy.
        </p>
      )}
      {unplaced.length > 0 && (
        <div className="target-group">
          <h3>Unplaced components</h3>
          <p className="project-muted">
            These components or their parents have yet to be placed under a
            tenant root.
          </p>
          <ul className="record-list" aria-label="Unplaced components">
            {rows(unplaced)}
          </ul>
        </div>
      )}
      <p className="catalogue-note">
        Hierarchy guidance reviewed 12 December 2026.{' '}
        <a
          href="https://learn.microsoft.com/en-us/azure/governance/management-groups/overview"
          target="_blank"
          rel="noreferrer"
        >
          Microsoft management groups
        </a>
      </p>
      {editor && (
        <NodeDialog
          node={editor.node}
          topology={topology}
          onCancel={() => setEditor(undefined)}
          onSave={async (node, parentId) => {
            const existing = topology.relationships.find(
              (link) => link.childId === node.id,
            );
            const relationships = topology.relationships.filter(
              (link) => link.childId !== node.id,
            );
            if (parentId)
              relationships.push({
                id: existing?.id ?? crypto.randomUUID(),
                kind: 'parent',
                parentId,
                childId: node.id,
              });
            await onSave({
              nodes: editor.node
                ? topology.nodes.map((entry) =>
                    entry.id === node.id ? node : entry,
                  )
                : [...topology.nodes, node],
              relationships,
            });
            setEditor(undefined);
          }}
        />
      )}
      {removing && (
        <ConfirmProjectAction
          title="Remove target component?"
          label="Remove component"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await onSave({
              nodes: topology.nodes.filter((node) => node.id !== removing.id),
              relationships: topology.relationships.filter(
                (link) => link.childId !== removing.id,
              ),
            });
            setRemoving(undefined);
          }}
        >
          <p>
            <strong>{removing.name}</strong> will be removed from the target
            design.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}

function NodeDialog({
  node,
  topology,
  onCancel,
  onSave,
}: {
  node?: TargetNode;
  topology: TargetTopology;
  onCancel: () => void;
  onSave: (node: TargetNode, parentId: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<TargetNodeKind>(node?.kind ?? 'tenant');
  const [parentId, setParentId] = useState(
    topology.relationships.find((link) => link.childId === node?.id)
      ?.parentId ?? '',
  );
  const parents = availableParents(topology, kind, node?.id);

  return (
    <ProjectDialog
      title={node ? 'Edit target component' : 'Add target component'}
    >
      <SaveRecordForm
        label="Save component"
        onCancel={onCancel}
        onSave={async (data) => {
          await onSave(
            {
              id: node?.id ?? crypto.randomUUID(),
              kind,
              name: fieldText(data, 'name'),
              purpose: fieldText(data, 'purpose'),
              owner: fieldText(data, 'owner'),
              subscriptionRole:
                kind === 'subscription'
                  ? fieldChoice(data, 'subscriptionRole', subscriptionRoles)
                  : null,
            },
            parentId,
          );
        }}
      >
        {node ? (
          <p className="project-muted">{targetNodeTypes[node.kind]}</p>
        ) : (
          <label>
            Component type
            <select
              value={kind}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (Object.hasOwn(targetNodeTypes, value)) {
                  setKind(value as TargetNodeKind);
                  setParentId('');
                }
              }}
            >
              {Object.entries(targetNodeTypes).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <TextField
          label="Component name"
          name="name"
          value={node?.name}
          required
        />
        {kind !== 'tenant' && (
          <label>
            Parent component
            <select
              value={parentId}
              onChange={(event) => setParentId(event.currentTarget.value)}
            >
              <option value="">Unplaced</option>
              {parents.map((parent) => (
                <option value={parent.id} key={parent.id}>
                  {parent.name} ({targetNodeTypes[parent.kind]})
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === 'subscription' && (
          <ChoiceField
            label="Subscription purpose"
            name="subscriptionRole"
            choices={subscriptionRoles}
            value={node?.subscriptionRole ?? 'undecided'}
          />
        )}
        <TextField label="Owner (optional)" name="owner" value={node?.owner} />
        <NotesField
          label="Purpose (optional)"
          name="purpose"
          value={node?.purpose}
        />
      </SaveRecordForm>
    </ProjectDialog>
  );
}
