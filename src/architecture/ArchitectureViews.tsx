import { useState } from 'react';
import type { ReactNode } from 'react';
import type { EvidenceReference } from '../assessment/assessment';
import { subscriptionRoles, targetNodeTypes } from '../target/target';
import type { TargetNode } from '../target/target';
import { observationLabels } from './architecture';
import type { CurrentComponent } from './architecture';
import { changeLabels } from './projection';
import type { ArchitectureChange, TreeRow } from './projection';

export type HierarchySide = 'current' | 'target';

function isCurrentComponent(node: TargetNode): node is CurrentComponent {
  return 'observation' in node;
}

function parentLabel(row: TreeRow, side: HierarchySide): string {
  if (row.node.kind === 'tenant') return 'Tenant root';
  if (!row.parent) return side === 'current' ? 'Parent unknown' : 'Unplaced';
  const unconfirmed =
    (isCurrentComponent(row.node) && row.node.observation === 'unknown') ||
    (isCurrentComponent(row.parent) && row.parent.observation === 'unknown');
  return row.parent.name + (unconfirmed ? ' (unconfirmed)' : '');
}

function nodeKind(node: TargetNode): string {
  return (
    targetNodeTypes[node.kind] +
    (node.subscriptionRole
      ? ' · ' + subscriptionRoles[node.subscriptionRole]
      : '')
  );
}

function sources(ids: string[], evidence: EvidenceReference[]): string {
  return evidence
    .filter(({ id }) => ids.includes(id))
    .map(({ title }) => title)
    .join(', ');
}

export function HierarchyDiagram({
  rows,
  side,
  evidence,
  interactive = true,
  headingLevel = 3,
}: {
  rows: TreeRow[];
  side: HierarchySide;
  evidence: EvidenceReference[];
  interactive?: boolean;
  headingLevel?: 3 | 5;
}) {
  const GroupHeading = headingLevel === 5 ? 'h5' : 'h3';
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const visible = rows.filter(
    (row) => !interactive || !row.ancestors.some((id) => collapsed.has(id)),
  );

  function group(groupRows: TreeRow[], label: string) {
    if (!groupRows.length) return null;
    return (
      <>
        <GroupHeading className="diagram-group-title">{label}</GroupHeading>
        <ul className="architecture-diagram" aria-label={label}>
          {groupRows.map((row) => {
            const { node } = row;
            const current = isCurrentComponent(node) ? node : undefined;
            const source = current
              ? sources(current.evidenceIds, evidence)
              : '';
            const expanded = !collapsed.has(node.id);
            return (
              <li
                key={node.id}
                className="diagram-row"
                style={{ marginInlineStart: Math.min(row.depth, 6) * 12 }}
              >
                <div className="diagram-node">
                  <div>
                    <p className="diagram-kind">{nodeKind(node)}</p>
                    <p className="diagram-name">{node.name}</p>
                    {node.kind !== 'tenant' && (
                      <p className="project-muted">
                        Parent · {parentLabel(row, side)}
                      </p>
                    )}
                    {node.owner && (
                      <p className="project-muted">Owner · {node.owner}</p>
                    )}
                    {node.purpose && (
                      <p className="project-description">{node.purpose}</p>
                    )}
                    {source && (
                      <p className="project-muted">Evidence · {source}</p>
                    )}
                  </div>
                  <div className="diagram-actions">
                    {current && (
                      <span className="project-status">
                        {observationLabels[current.observation]}
                      </span>
                    )}
                    {interactive && row.childCount > 0 && (
                      <button
                        type="button"
                        className="record-action"
                        aria-expanded={expanded}
                        aria-label={
                          (expanded ? 'Collapse ' : 'Expand ') + node.name
                        }
                        onClick={() =>
                          setCollapsed((previous) => {
                            const next = new Set(previous);
                            if (next.has(node.id)) next.delete(node.id);
                            else next.add(node.id);
                            return next;
                          })
                        }
                      >
                        {expanded ? 'Collapse' : 'Expand'} ({row.childCount})
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  if (!rows.length)
    return (
      <p className="project-empty">
        {side === 'current'
          ? 'No current components recorded yet.'
          : 'No target components recorded yet.'}
      </p>
    );
  return (
    <>
      {group(
        visible.filter(({ rooted }) => rooted),
        'Under tenant roots',
      )}
      {group(
        visible.filter(({ rooted }) => !rooted),
        side === 'current'
          ? 'Placement needs confirmation'
          : 'Unplaced target components',
      )}
    </>
  );
}

export function HierarchyTable({
  rows,
  side,
  evidence,
}: {
  rows: TreeRow[];
  side: HierarchySide;
  evidence: EvidenceReference[];
}) {
  if (!rows.length)
    return (
      <p className="project-empty">No components recorded in this state.</p>
    );
  return (
    <div
      className="architecture-table-wrap"
      role="region"
      aria-label={
        side === 'current'
          ? 'Current hierarchy table'
          : 'Target hierarchy table'
      }
      tabIndex={0}
    >
      <table className="architecture-table">
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">Type</th>
            <th scope="col">Parent</th>
            <th scope="col">Owner</th>
            {side === 'current' && (
              <th scope="col">Observation and evidence</th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const current = isCurrentComponent(row.node) ? row.node : undefined;
            const source = current
              ? sources(current.evidenceIds, evidence)
              : '';
            return (
              <tr key={row.node.id}>
                <th scope="row">
                  {row.node.name}
                  {row.node.purpose && <small>{row.node.purpose}</small>}
                </th>
                <td>{nodeKind(row.node)}</td>
                <td>
                  {parentLabel(row, side)}
                  {!row.rooted && row.parent && (
                    <small>
                      Tenant root{' '}
                      {side === 'current' ? 'unconfirmed' : 'unplaced'}
                    </small>
                  )}
                </td>
                <td>{row.node.owner || 'Unassigned'}</td>
                {side === 'current' && (
                  <td>
                    {current
                      ? observationLabels[current.observation]
                      : 'Unconfirmed'}
                    {source && <small>{source}</small>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ChangesDiagram({
  changes,
  evidence,
}: {
  changes: ArchitectureChange[];
  evidence: EvidenceReference[];
}) {
  if (!changes.length)
    return (
      <p className="project-empty">
        Record current or target components to see changes.
      </p>
    );
  return (
    <ul className="architecture-changes">
      {changes.map((change) => (
        <li key={change.key}>
          <p className="architecture-change-status">
            <span className="project-status">{changeLabels[change.state]}</span>
          </p>
          <div className="architecture-pair">
            <ChangeSide row={change.current} side="current">
              {change.current && (
                <ObservationDetails
                  node={change.current.node}
                  evidence={evidence}
                />
              )}
            </ChangeSide>
            <ChangeSide row={change.target} side="target" />
          </div>
          {change.details.length > 0 && (
            <p className="project-muted">{change.details.join(' ')}</p>
          )}
          {change.note && <p className="project-description">{change.note}</p>}
        </li>
      ))}
    </ul>
  );
}

function ChangeSide({
  row,
  side,
  children,
}: {
  row?: TreeRow;
  side: HierarchySide;
  children?: ReactNode;
}) {
  return (
    <div className={'architecture-pair-side ' + side}>
      <p className="diagram-kind">
        {side === 'current' ? 'Current' : 'Target'}
      </p>
      {row ? (
        <>
          <p className="diagram-name">{row.node.name}</p>
          <p className="project-muted">{nodeKind(row.node)}</p>
          <p className="project-muted">Parent · {parentLabel(row, side)}</p>
          {children}
        </>
      ) : (
        <p className="project-muted">No mapped component</p>
      )}
    </div>
  );
}

function ObservationDetails({
  node,
  evidence,
}: {
  node: CurrentComponent;
  evidence: EvidenceReference[];
}) {
  const source = sources(node.evidenceIds, evidence);
  return (
    <>
      <small className="architecture-observation">
        {observationLabels[node.observation]}
      </small>
      {source && (
        <small className="architecture-observation">Evidence · {source}</small>
      )}
    </>
  );
}

export function ChangesTable({
  changes,
  evidence,
}: {
  changes: ArchitectureChange[];
  evidence: EvidenceReference[];
}) {
  if (!changes.length)
    return (
      <p className="project-empty">
        Record current or target components to see changes.
      </p>
    );
  return (
    <div
      className="architecture-table-wrap"
      role="region"
      aria-label="Architecture changes table"
      tabIndex={0}
    >
      <table className="architecture-table">
        <thead>
          <tr>
            <th scope="col">Change</th>
            <th scope="col">Current</th>
            <th scope="col">Target</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.key}>
              <th scope="row">{changeLabels[change.state]}</th>
              <td>
                {change.current?.node.name ?? 'No mapped component'}
                {change.current && (
                  <>
                    <small>
                      Parent · {parentLabel(change.current, 'current')}
                    </small>
                    <ObservationDetails
                      node={change.current.node}
                      evidence={evidence}
                    />
                  </>
                )}
              </td>
              <td>
                {change.target?.node.name ?? 'No mapped component'}
                {change.target && (
                  <small>Parent · {parentLabel(change.target, 'target')}</small>
                )}
              </td>
              <td>
                {change.details.join(' ')}
                {change.note && <small>{change.note}</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
