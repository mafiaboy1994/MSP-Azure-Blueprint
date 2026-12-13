import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { hierarchyRows } from '../architecture/projection';
import { ProjectDialog, projectError } from '../projects/project-controls';
import {
  ProjectRevisionError,
  type SavedProject,
} from '../projects/project-repository';
import { targetNodeTypes } from '../target/target';
import { inventoryComponentLabels } from './inventory-component-labels';
import { formatInventoryCaptureTime } from './inventory-evidence';
import type { InventoryPreview } from './inventory-preview';
import { InventoryObservationReview } from './InventoryObservationReview';
import {
  prepareInventoryReview,
  saveInventoryEvidence,
  type InventoryAcceptance,
} from './inventory-save';
import {
  InventoryValidationError,
  readInventorySummary,
  type InventorySummary,
} from './inventory-summary';

type ReviewStep = {
  kind: 'review';
  summary: InventorySummary;
  saved: SavedProject;
  preview: InventoryPreview;
  accepted: ReadonlyMap<string, string | null>;
};

type Step =
  | { kind: 'file' }
  | { kind: 'scope'; summary: InventorySummary; previousReview?: ReviewStep }
  | ReviewStep;

function inventoryError(error: unknown) {
  if (error instanceof InventoryValidationError) {
    return error.path === '#'
      ? error.message
      : error.message + ' Field ' + error.path.slice(2) + '.';
  }
  return projectError(
    error,
    'The inventory review could not be completed. Try again.',
  );
}

export function InventoryImport({
  saved,
  onSaved,
}: {
  saved: SavedProject;
  onSaved: (saved: SavedProject) => void;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const topology = saved.project.currentState.topology;
  const hasRoot = topology.nodes.some(
    ({ kind }) => kind === 'tenant' || kind === 'managementGroup',
  );
  const scopes = saved.project.inventoryEvidence;
  const count = scopes.reduce(
    (total, scope) => total + scope.observations.length,
    0,
  );

  return (
    <section
      className="panel architecture-panel architecture-editor"
      aria-labelledby={titleId}
    >
      <div className="section-heading">
        <div>
          <h2 id={titleId}>Inventory evidence</h2>
          <p>
            {hasRoot
              ? 'Review an inventory summary and save selected observations as evidence.'
              : 'Record a tenant or management group before importing inventory.'}
          </p>
        </div>
        <button
          className="project-button secondary"
          type="button"
          disabled={!hasRoot}
          onClick={(event) => {
            event.currentTarget.focus();
            setNotice('');
            setOpen(true);
          }}
        >
          Import inventory
        </button>
      </div>
      <p role="status" className={notice ? 'authoring-notice' : undefined}>
        {notice}
      </p>
      {count > 0 && (
        <details className="evidence-details">
          <summary>Saved inventory observations ({count})</summary>
          <ul className="record-list">
            {scopes.flatMap((scope) => {
              const counts = new Map<string, number>();
              for (const observation of scope.observations) {
                counts.set(
                  observation.snapshotKey,
                  (counts.get(observation.snapshotKey) ?? 0) + 1,
                );
              }
              const root = topology.nodes.find(({ id }) => id === scope.rootId);
              return scope.snapshots.map((capture) => (
                <li
                  key={[
                    scope.sourceKey,
                    scope.scopeKey,
                    capture.snapshotKey,
                  ].join(':')}
                >
                  <div>
                    <p className="record-title">{capture.sourceLabel}</p>
                    <p className="project-muted">
                      <time dateTime={capture.capturedAt}>
                        {formatInventoryCaptureTime(capture.capturedAt)}
                      </time>
                      {' · '}
                      {root?.name ?? 'Recorded root unavailable'}
                      {' · '}
                      {counts.get(capture.snapshotKey)} saved
                    </p>
                  </div>
                </li>
              ));
            })}
          </ul>
        </details>
      )}
      {open && (
        <InventoryImportDialog
          saved={saved}
          onCancel={() => setOpen(false)}
          onSaved={(updated, message) => {
            setOpen(false);
            setNotice(message);
            onSaved(updated);
          }}
        />
      )}
    </section>
  );
}

function InventoryImportDialog({
  saved,
  onCancel,
  onSaved,
}: {
  saved: SavedProject;
  onCancel: () => void;
  onSaved: (saved: SavedProject, message: string) => void;
}) {
  const [step, setStep] = useState<Step>({ kind: 'file' });
  const [rootId, setRootId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; stale?: boolean }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const rootLabelId = useId();

  useLayoutEffect(() => {
    if (step.kind === 'file') fileInput.current?.focus();
    else heading.current?.focus();
  }, [step.kind]);
  useLayoutEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  const summary = step.kind === 'file' ? undefined : step.summary;
  const project = saved.project;
  const existingScope =
    summary &&
    project.inventoryEvidence.find(
      (entry) =>
        entry.sourceKey === summary.source.key &&
        entry.scopeKey === summary.scope.key,
    );
  const hierarchy = summary ? hierarchyRows(project.currentState.topology) : [];
  const roots = hierarchy.filter(
    ({ node }) => node.kind === 'tenant' || node.kind === 'managementGroup',
  );
  const rootLabels = inventoryComponentLabels(
    hierarchy,
    roots,
    (node) => node.name + ' (' + targetNodeTypes[node.kind] + ')',
  );
  const boundRoot = existingScope && rootLabels.get(existingScope.rootId);
  const selectedRootId = existingScope?.rootId ?? rootId;
  const recorded = new Map(
    existingScope?.observations
      .filter(({ snapshotKey }) => snapshotKey === summary?.snapshotKey)
      .map((observation) => [observation.key, observation]),
  );

  async function validateFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = fileInput.current;
    const file = input?.files?.[0];
    if (!file || busy) return;
    setError(undefined);
    setBusy(true);
    try {
      const validated = await readInventorySummary(file);
      setRootId('');
      setStep({ kind: 'scope', summary: validated });
    } catch (failure) {
      input.value = '';
      setError({ message: inventoryError(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function reviewScope(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.kind !== 'scope' || !selectedRootId || busy) return;
    setError(undefined);
    setBusy(true);
    try {
      const preview = await prepareInventoryReview(
        project,
        step.summary,
        selectedRootId,
      );
      const previous = step.previousReview;
      const sameReview =
        previous?.summary === step.summary &&
        previous.saved.project.metadata.id === saved.project.metadata.id &&
        previous.saved.revision === saved.revision &&
        previous.preview.binding.rootId === preview.binding.rootId;
      setStep({
        kind: 'review',
        summary: step.summary,
        saved,
        preview,
        accepted: sameReview ? previous.accepted : new Map(),
      });
    } catch (failure) {
      setError({ message: inventoryError(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function save(selections: readonly InventoryAcceptance[]) {
    if (step.kind !== 'review' || busy || error?.stale) return;
    setError(undefined);
    setBusy(true);
    try {
      const updated = await saveInventoryEvidence(
        step.saved,
        step.summary,
        step.preview.binding.rootId,
        selections,
      );
      const changed = selections.filter(
        ({ itemKey, currentId }) =>
          recorded.get(itemKey)?.currentId !== currentId,
      ).length;
      const message =
        updated.revision === step.saved.revision
          ? 'The selected observations are already saved.'
          : 'Saved ' +
            changed +
            (changed === 1
              ? ' inventory observation.'
              : ' inventory observations.');
      onSaved(updated, message);
    } catch (failure) {
      setError({
        message: inventoryError(failure),
        stale: failure instanceof ProjectRevisionError,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProjectDialog title="Import inventory" wide>
      {step.kind === 'file' ? (
        <form
          className="project-form inventory-review-form"
          onSubmit={validateFile}
        >
          <p>
            Choose a fictional v1alpha1 inventory summary with sanitised aliases
            and labels. The limit is 1 MiB.
          </p>
          <label>
            Inventory summary file
            <input
              type="file"
              ref={fileInput}
              data-initial-focus
              accept=".json,application/json"
              required
              disabled={busy}
            />
          </label>
          <div className="project-actions">
            <button className="project-button" type="submit" disabled={busy}>
              {busy ? 'Validating inventory…' : 'Validate inventory'}
            </button>
            <button
              className="project-button secondary"
              data-cancel
              type="button"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3 ref={heading} tabIndex={-1}>
            {step.kind === 'scope'
              ? 'Confirm inventory scope'
              : 'Review inventory observations'}
          </h3>
          <dl className="inventory-facts">
            <div>
              <dt>Source</dt>
              <dd>{step.summary.source.label}</dd>
            </div>
            <div>
              <dt>Declared scope</dt>
              <dd>{step.summary.scope.rootName}</dd>
            </div>
            <div>
              <dt>Captured</dt>
              <dd>
                <time dateTime={step.summary.source.capturedAt}>
                  {formatInventoryCaptureTime(step.summary.source.capturedAt)}
                </time>
              </dd>
            </div>
            {step.kind === 'review' && (
              <div>
                <dt>Current-state root</dt>
                <dd>{rootLabels.get(step.preview.scopeRoot.id)}</dd>
              </div>
            )}
          </dl>
          {step.kind === 'scope' ? (
            <form
              className="project-form inventory-review-form"
              onSubmit={reviewScope}
            >
              {existingScope ? (
                boundRoot ? (
                  <p>
                    Previously bound root · <strong>{boundRoot}</strong>
                  </p>
                ) : (
                  <p role="alert" className="project-error">
                    The previously bound root is missing or no longer eligible.
                    Restore the recorded root to review this inventory.
                  </p>
                )
              ) : (
                <label>
                  Current-state root
                  <select
                    value={rootId}
                    aria-label="Current-state root"
                    aria-describedby={rootLabelId}
                    required
                    disabled={busy}
                    onChange={(event) => setRootId(event.currentTarget.value)}
                  >
                    <option value="">Choose a root</option>
                    {roots.map(({ node }) => (
                      <option key={node.id} value={node.id}>
                        {rootLabels.get(node.id)}
                      </option>
                    ))}
                  </select>
                  <small id={rootLabelId}>
                    Match the declared scope to the component that contains its
                    observations.
                  </small>
                </label>
              )}
              <div className="project-actions">
                <button
                  className="project-button"
                  type="submit"
                  disabled={
                    busy ||
                    !selectedRootId ||
                    Boolean(existingScope && !boundRoot)
                  }
                >
                  {busy ? 'Preparing review…' : 'Review observations'}
                </button>
                <button
                  className="project-button secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError(undefined);
                    setStep({ kind: 'file' });
                  }}
                >
                  Choose another file
                </button>
                <button
                  className="project-button secondary"
                  data-cancel
                  type="button"
                  disabled={busy}
                  onClick={onCancel}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <InventoryObservationReview
              preview={step.preview}
              topology={step.saved.project.currentState.topology}
              recorded={recorded}
              accepted={step.accepted}
              onSelectionsChange={(accepted) =>
                setStep((current) =>
                  current.kind === 'review'
                    ? { ...current, accepted }
                    : current,
                )
              }
              busy={busy}
              canSave={!error?.stale}
              onBack={() => {
                setError(undefined);
                setStep({
                  kind: 'scope',
                  summary: step.summary,
                  previousReview: step,
                });
              }}
              onCancel={onCancel}
              onSave={(selections) => void save(selections)}
            />
          )}
        </>
      )}
      {error && (
        <div className="inventory-problem">
          <p ref={alert} role="alert" className="project-error" tabIndex={-1}>
            {error.stale
              ? 'The project changed in another tab. Reload the project, then choose the file and review the evidence again.'
              : error.message}
          </p>
          {error.stale && (
            <button
              className="project-button secondary"
              type="button"
              onClick={() => window.location.reload()}
            >
              Reload project
            </button>
          )}
        </div>
      )}
    </ProjectDialog>
  );
}
