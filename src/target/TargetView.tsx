import { useState } from 'react';
import type { Requirement } from '../engagement/engagement';
import { DecisionRegister } from './DecisionRegister';
import { ExceptionRegister } from './ExceptionRegister';
import { TopologyEditor } from './TopologyEditor';
import type { TargetState } from './target';

const views = {
  hierarchy: 'Hierarchy',
  decisions: 'Decisions',
  exceptions: 'Exceptions',
} as const;

export function TargetView({
  value,
  requirements,
  mappedNodeIds,
  onSave,
}: {
  value: TargetState;
  requirements: Requirement[];
  mappedNodeIds: ReadonlySet<string>;
  onSave: (target: TargetState) => Promise<void>;
}) {
  const [view, setView] = useState<keyof typeof views>('hierarchy');
  return (
    <div className="authoring-stack">
      <div
        className="project-actions target-views"
        role="group"
        aria-label="Target design views"
      >
        {(Object.keys(views) as (keyof typeof views)[]).map((item) => (
          <button
            key={item}
            className="project-button secondary"
            type="button"
            aria-pressed={item === view}
            onClick={() => setView(item)}
          >
            {views[item]}
          </button>
        ))}
      </div>
      {view === 'hierarchy' && (
        <TopologyEditor
          target={value}
          mappedNodeIds={mappedNodeIds}
          onSave={(topology) => onSave({ ...value, topology })}
        />
      )}
      {view === 'decisions' && (
        <DecisionRegister
          target={value}
          requirements={requirements}
          onSave={(designDecisions) => onSave({ ...value, designDecisions })}
        />
      )}
      {view === 'exceptions' && (
        <ExceptionRegister
          target={value}
          onSave={(exceptions) => onSave({ ...value, exceptions })}
        />
      )}
    </div>
  );
}
