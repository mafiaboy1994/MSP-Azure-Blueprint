import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ProjectDialog, projectError } from '../projects/project-controls';
import { downloadProjectFile } from '../projects/project-download';
import {
  projectRepository,
  type SavedProject,
} from '../projects/project-repository';
import { decisionStatuses, targetNodeTypes } from '../target/target';
import { generateBicepPreview, type BicepPreview } from './bicep-preview';
import {
  generateImplementationPlan,
  ImplementationPlanError,
  type ImplementationPlanSelection,
} from './implementation-plan';
import { actionKinds, actionStatuses } from './planning';

type Preview = { markdown: string; bicep: BicepPreview };

function singleLineLabel(value: string): string {
  return value.replace(/[\s\p{Cc}]+/gu, ' ').trim();
}

function labelKey(value: string): string {
  return singleLineLabel(value.replace(/\p{Cf}/gu, '')).normalize('NFC');
}

function labelsFor<T extends { id: string }>(
  records: readonly T[],
  label: (record: T) => string,
  fallback: string,
): Map<string, string> {
  const entries = records.map((record) => {
    const title = singleLineLabel(label(record));
    return { id: record.id, title, key: labelKey(title) };
  });
  const counts = new Map<string, number>();
  for (const { key } of entries) counts.set(key, (counts.get(key) ?? 0) + 1);
  return new Map(
    entries.map(({ id, title, key }) => {
      if (key && counts.get(key) === 1) return [id, title];
      const reference = ' (' + id + ')';
      let unique = (key ? title : fallback) + reference;
      while (counts.has(labelKey(unique))) unique += reference;
      return [id, unique];
    }),
  );
}

export function ImplementationPlanDialog({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const [source, setSource] = useState<SavedProject | string>();
  useEffect(() => {
    let active = true;
    void projectRepository.get(projectId).then(
      (saved) => {
        if (active)
          setSource(saved ?? 'This project is no longer in this browser.');
      },
      (failure: unknown) => {
        if (active)
          setSource(
            projectError(failure, 'The saved project could not be opened.'),
          );
      },
    );
    return () => {
      active = false;
    };
  }, [projectId]);

  return (
    <ProjectDialog title="Draft implementation plan" wide>
      <div className="implementation-plan">
        {source === undefined ? (
          <p role="status">Opening the saved project…</p>
        ) : typeof source === 'string' ? (
          <p className="project-error" role="alert">
            {source}
          </p>
        ) : (
          <PlanWorkspace saved={source} />
        )}
        <div className="project-actions implementation-plan-close">
          <button
            type="button"
            className="project-button secondary"
            data-cancel
            onClick={onClose}
          >
            Close plan
          </button>
        </div>
      </div>
    </ProjectDialog>
  );
}

function PlanWorkspace({ saved }: { saved: SavedProject }) {
  const [selected, setSelected] = useState<
    ReadonlyMap<string, ImplementationPlanSelection>
  >(() => new Map());
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const isPreview = preview !== undefined;
  const { project, revision } = saved;
  const { actions } = project.remediation;
  const { designDecisions, topology } = project.targetState;

  useLayoutEffect(() => {
    heading.current?.focus();
  }, [isPreview]);
  useLayoutEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  const actionLabels = labelsFor(
    actions,
    ({ title }) => title,
    'Untitled action',
  );
  const decisionLabels = labelsFor(
    designDecisions,
    ({ statement, status }) => statement + ' · ' + decisionStatuses[status],
    'Untitled decision',
  );
  const targetLabels = labelsFor(
    topology.nodes,
    ({ name, kind }) => name + ' · ' + targetNodeTypes[kind],
    'Untitled component',
  );

  function changeSelection(
    id: string,
    value: ImplementationPlanSelection | undefined,
  ) {
    setError('');
    setSelected((current) => {
      const next = new Map(current);
      if (value) next.set(id, value);
      else next.delete(id);
      return next;
    });
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const selections = [...selected.values()];
      const referenceLabels = new Map([
        ...actions.map(({ id, title }) => [id, title] as const),
        ...designDecisions.map(({ id, statement }) => [id, statement] as const),
        ...topology.nodes.map(({ id, name }) => [id, name] as const),
      ]);
      setPreview({
        markdown: generateImplementationPlan(saved, selections),
        bicep: generateBicepPreview(saved, selections, (id) => {
          const label = singleLineLabel(referenceLabels.get(id) ?? '');
          return labelKey(label) ? label : undefined;
        }),
      });
    } catch (failure) {
      setError(
        failure instanceof ImplementationPlanError
          ? failure.message
          : projectError(
              failure,
              'The implementation plan could not be generated.',
            ),
      );
    }
  }

  return (
    <>
      <h3 ref={heading} tabIndex={-1}>
        {isPreview ? 'Preview and download' : 'Choose actions'}
      </h3>
      <p className="project-muted">
        Saved revision {revision}. Reopen the plan to use a newer revision.
      </p>
      {preview ? (
        <PlanPreview
          preview={preview}
          projectName={project.metadata.name}
          actionLabels={actionLabels}
          targetLabels={targetLabels}
          onEdit={() => setPreview(undefined)}
        />
      ) : actions.length ? (
        <form className="project-form" onSubmit={generate}>
          <p>
            Choose a target and design decision for each implementation action.
            Select a management-group target to request Bicep. You can also link
            a design decision to a manual evidence action.
          </p>
          <ul className="implementation-plan-actions">
            {actions.map((action) => {
              const selection = selected.get(action.id);
              const title = actionLabels.get(action.id)!;
              const canCreate =
                action.kind === 'implementation' &&
                topology.nodes.some(
                  ({ id, kind }) =>
                    id === selection?.targetNodeId &&
                    kind === 'managementGroup',
                );
              return (
                <li key={action.id}>
                  <label className="implementation-plan-include">
                    <input
                      type="checkbox"
                      checked={!!selection}
                      onChange={(event) =>
                        changeSelection(
                          action.id,
                          event.currentTarget.checked
                            ? {
                                actionId: action.id,
                                decisionId: null,
                                targetNodeId: null,
                                operation: 'manual',
                              }
                            : undefined,
                        )
                      }
                    />
                    <span>{title}</span>
                  </label>
                  <p className="project-muted">
                    {actionKinds[action.kind]} · {actionStatuses[action.status]}
                  </p>
                  {selection && (
                    <fieldset
                      className="implementation-plan-fields"
                      aria-label={title}
                    >
                      <PlanChoice
                        label="Target component"
                        empty="No target selected"
                        choices={targetLabels}
                        value={selection.targetNodeId}
                        onChange={(targetNodeId) => {
                          const managementGroup = topology.nodes.some(
                            ({ id, kind }) =>
                              id === targetNodeId && kind === 'managementGroup',
                          );
                          changeSelection(action.id, {
                            ...selection,
                            targetNodeId,
                            operation: managementGroup
                              ? selection.operation
                              : 'manual',
                          });
                        }}
                      />
                      <PlanChoice
                        label="Design decision"
                        empty="No decision selected"
                        choices={decisionLabels}
                        value={selection.decisionId}
                        onChange={(decisionId) =>
                          changeSelection(action.id, {
                            ...selection,
                            decisionId,
                          })
                        }
                      />
                      {action.kind === 'implementation' && (
                        <label>
                          Delivery operation
                          <select
                            value={selection.operation}
                            onChange={(event) =>
                              changeSelection(action.id, {
                                ...selection,
                                operation:
                                  canCreate &&
                                  event.currentTarget.value ===
                                    'createManagementGroup'
                                    ? 'createManagementGroup'
                                    : 'manual',
                              })
                            }
                          >
                            <option value="manual">Manual</option>
                            <option
                              value="createManagementGroup"
                              disabled={!canCreate}
                            >
                              Create management group
                            </option>
                          </select>
                        </label>
                      )}
                    </fieldset>
                  )}
                </li>
              );
            })}
          </ul>
          {error && (
            <p ref={alert} tabIndex={-1} className="project-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="project-button"
            type="submit"
            disabled={!selected.size}
          >
            Generate previews
          </button>
        </form>
      ) : (
        <p>Add a remediation action to this project before creating a plan.</p>
      )}
    </>
  );
}

function PlanChoice({
  label,
  empty,
  choices,
  value,
  onChange,
}: {
  label: string;
  empty: string;
  choices: ReadonlyMap<string, string>;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.currentTarget.value || null)}
      >
        <option value="">{empty}</option>
        {[...choices].map(([id, title]) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}

const bicepStatuses = {
  previewed: 'Included in Bicep',
  blocked: 'Blocked',
  manual: 'Manual',
  completed: 'Completed',
};

function PlanPreview({
  preview,
  projectName,
  actionLabels,
  targetLabels,
  onEdit,
}: {
  preview: Preview;
  projectName: string;
  actionLabels: ReadonlyMap<string, string>;
  targetLabels: ReadonlyMap<string, string>;
  onEdit: () => void;
}) {
  const [format, setFormat] = useState<'markdown' | 'bicep'>('markdown');
  const [error, setError] = useState('');
  const sourceId = useId();
  const markdown = format === 'markdown';
  const data = markdown ? preview.markdown : preview.bicep.bicep;
  const label = markdown ? 'Markdown handover' : 'Bicep preview';

  function download() {
    if (data === null) return;
    setError('');
    try {
      downloadProjectFile(
        projectName,
        '-implementation-plan-r' +
          preview.bicep.savedRevision +
          (markdown ? '.md' : '.bicep'),
        data,
        markdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
      );
    } catch (failure) {
      setError(projectError(failure, 'The file could not be downloaded.'));
    }
  }

  return (
    <>
      <div className="implementation-plan-toolbar">
        <div
          className="project-actions target-views"
          role="group"
          aria-label="Preview format"
        >
          <button
            type="button"
            className="project-button secondary"
            aria-pressed={markdown}
            onClick={() => {
              setError('');
              setFormat('markdown');
            }}
          >
            Markdown
          </button>
          <button
            type="button"
            className="project-button secondary"
            aria-pressed={!markdown}
            onClick={() => {
              setError('');
              setFormat('bicep');
            }}
          >
            Bicep
          </button>
        </div>
        <button
          type="button"
          className="project-button secondary"
          onClick={onEdit}
        >
          Edit selections
        </button>
      </div>
      <section className="implementation-plan" aria-labelledby={sourceId}>
        <div className="implementation-plan-toolbar">
          <h4 id={sourceId}>{label}</h4>
          {data !== null && (
            <button type="button" className="project-button" onClick={download}>
              {markdown ? 'Download Markdown' : 'Download Bicep'}
            </button>
          )}
        </div>
        {!markdown && (
          <>
            <p className="project-muted">
              Draft for review. Confirm group IDs, names and parents before
              delivery.
            </p>
            {data === null && (
              <p>No Bicep file is available for this selection.</p>
            )}
            <ol className="report-records implementation-plan-results">
              {preview.bicep.actions.map((action) => (
                <li key={action.actionId} className="report-record">
                  <p className="report-record-title">
                    {actionLabels.get(action.actionId)}
                  </p>
                  <p>{bicepStatuses[action.status]}</p>
                  {action.status === 'previewed' ? (
                    <dl className="inventory-facts">
                      <div>
                        <dt>Target</dt>
                        <dd>{targetLabels.get(action.targetNodeId ?? '')}</dd>
                      </div>
                      <div>
                        <dt>Group parameters</dt>
                        <dd>
                          <code>{action.resource.groupIdParameter}</code> and{' '}
                          <code>{action.resource.displayNameParameter}</code>
                        </dd>
                      </div>
                      <div>
                        <dt>Parent</dt>
                        <dd>
                          {targetLabels.get(action.resource.parent.nodeId)}
                          {' · '}
                          <code>
                            {'resourceSymbol' in action.resource.parent
                              ? action.resource.parent.resourceSymbol + '.id'
                              : action.resource.parent.groupIdParameter}
                          </code>
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <ul className="implementation-plan-reasons">
                      {action.reasons.map((reason, index) => (
                        <li key={index}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
        {data !== null && (
          <pre
            className="implementation-plan-source"
            role="region"
            aria-label={label + ' source'}
            tabIndex={0}
          >
            <code>{data}</code>
          </pre>
        )}
        {error && (
          <p className="project-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </>
  );
}
