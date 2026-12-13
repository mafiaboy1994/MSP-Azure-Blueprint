import { lazy, Suspense, useMemo, useState } from 'react';
import { InventoryImport } from '../inventory/InventoryImport';
import type { SavedProject } from '../projects/project-repository';
import type { ArchitectureDesign, CurrentTopology } from './architecture';
import {
  ChangesDiagram,
  ChangesTable,
  HierarchyDiagram,
  HierarchyTable,
} from './ArchitectureViews';
import { CurrentHierarchyEditor } from './CurrentHierarchyEditor';
import { MappingEditor } from './MappingEditor';
import { architectureChanges, hierarchyRows } from './projection';

const InventoryComparisonView = lazy(
  () => import('../inventory/InventoryComparisonView'),
);

const viewLabels = { current: 'Current', target: 'Target', changes: 'Changes' };
const viewTitles = {
  current: 'Current-state architecture',
  target: 'Target-state architecture',
  changes: 'Architecture changes',
};

export function ArchitectureView({
  saved,
  onSaveInventory,
  onSaveCurrent,
  onSaveMappings,
}: {
  saved: SavedProject;
  onSaveInventory: (updated: SavedProject) => void;
  onSaveCurrent: (value: CurrentTopology) => Promise<void>;
  onSaveMappings: (value: ArchitectureDesign) => Promise<void>;
}) {
  const [side, setSide] = useState<keyof typeof viewLabels>('current');
  const [table, setTable] = useState(false);
  const { project } = saved;
  const current = project.currentState.topology;
  const target = project.targetState.topology;
  const evidence = project.currentState.evidenceReferences;
  const rows = useMemo(
    () => hierarchyRows(side === 'current' ? current : target),
    [current, target, side],
  );
  const changes = useMemo(
    () => architectureChanges(current, target, project.architecture),
    [current, target, project.architecture],
  );

  return (
    <div className="architecture-workspace authoring-stack">
      <div className="architecture-toolbar">
        <div
          className="project-actions target-views"
          role="group"
          aria-label="Architecture views"
        >
          {(Object.keys(viewLabels) as (keyof typeof viewLabels)[]).map(
            (item) => (
              <button
                key={item}
                className="project-button secondary"
                type="button"
                aria-pressed={item === side}
                onClick={() => setSide(item)}
              >
                {viewLabels[item]}
              </button>
            ),
          )}
        </div>
        <div className="project-actions">
          <div
            className="project-actions target-views"
            role="group"
            aria-label="Architecture format"
          >
            <button
              className="project-button secondary"
              type="button"
              aria-pressed={!table}
              onClick={() => setTable(false)}
            >
              Diagram
            </button>
            <button
              className="project-button secondary"
              type="button"
              aria-pressed={table}
              onClick={() => setTable(true)}
            >
              Table
            </button>
          </div>
          <button
            className="project-button secondary architecture-print-button"
            type="button"
            onClick={() => window.print()}
          >
            Print view
          </button>
        </div>
      </div>
      {side === 'current' && (
        <>
          <CurrentHierarchyEditor
            value={project.currentState}
            design={project.architecture}
            onSave={onSaveCurrent}
          />
          <InventoryImport saved={saved} onSaved={onSaveInventory} />
          <Suspense
            fallback={<p role="status">Loading inventory comparison…</p>}
          >
            <InventoryComparisonView
              key={project.metadata.id}
              projectId={project.metadata.id}
            />
          </Suspense>
        </>
      )}
      {side === 'changes' && (
        <MappingEditor
          current={current}
          target={target}
          value={project.architecture}
          onSave={onSaveMappings}
        />
      )}
      <section
        className="panel architecture-panel architecture-screen"
        aria-labelledby="architecture-view-title"
      >
        <h2 id="architecture-view-title">{viewTitles[side]}</h2>
        {side === 'changes' ? (
          table ? (
            <ChangesTable changes={changes} evidence={evidence} />
          ) : (
            <ChangesDiagram changes={changes} evidence={evidence} />
          )
        ) : table ? (
          <HierarchyTable rows={rows} side={side} evidence={evidence} />
        ) : (
          <HierarchyDiagram
            key={side}
            rows={rows}
            side={side}
            evidence={evidence}
          />
        )}
      </section>
      <section
        className="architecture-print"
        aria-label="Printable architecture"
      >
        <h2>{viewTitles[side]}</h2>
        {side === 'changes' ? (
          <ChangesTable changes={changes} evidence={evidence} />
        ) : table ? (
          <HierarchyTable rows={rows} side={side} evidence={evidence} />
        ) : (
          <HierarchyDiagram
            rows={rows}
            side={side}
            evidence={evidence}
            interactive={false}
          />
        )}
      </section>
    </div>
  );
}
