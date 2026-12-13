import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ProjectDialog, projectError } from '../projects/project-controls';
import {
  projectRepository,
  ProjectStorageError,
} from '../projects/project-repository';
import {
  compareInventoryCaptures,
  InventoryComparisonError,
  type InventoryComparison,
} from './inventory-comparison';
import {
  formatInventoryCaptureTime,
  type InventoryEvidenceScope,
  type InventoryEvidenceSnapshot,
} from './inventory-evidence';
import type { InventoryScopeBinding } from './inventory-scope';

type ComparisonResult = {
  comparison: InventoryComparison;
  projectName: string;
};

async function readSavedProject(projectId: string) {
  const saved = await projectRepository.get(projectId);
  if (!saved)
    throw new ProjectStorageError('This project is no longer in this browser.');
  return saved;
}

function bindingKey({ sourceKey, scopeKey, rootId }: InventoryScopeBinding) {
  return [sourceKey, scopeKey, rootId].join(':');
}

export default function InventoryComparisonView({
  projectId,
}: {
  projectId: string;
}) {
  const titleId = useId();
  const resultId = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [result, setResult] = useState<ComparisonResult>();

  useLayoutEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  return (
    <>
      <section
        className="panel architecture-panel architecture-editor"
        aria-labelledby={titleId}
      >
        <div className="section-heading">
          <div>
            <h2 id={titleId}>Inventory comparison</h2>
            <p>
              Compare accepted observations from two saved captures of the same
              scope.
            </p>
          </div>
          <button
            ref={launcher}
            className="project-button secondary"
            type="button"
            onClick={() => {
              launcher.current?.focus();
              setPickerOpen(true);
            }}
          >
            Choose captures
          </button>
        </div>
      </section>
      {result && (
        <section
          className="panel architecture-panel inventory-comparison-result authoring-stack"
          aria-labelledby={resultId}
        >
          <div className="section-heading">
            <div>
              <h2 id={resultId} ref={resultHeading} tabIndex={-1}>
                Inventory comparison results
              </h2>
              <p>
                A missing accepted observation leaves additions and removals
                unresolved.
              </p>
            </div>
            <div className="project-actions inventory-comparison-actions">
              <button
                className="project-button secondary"
                type="button"
                onClick={() => window.print()}
              >
                Print comparison
              </button>
              <button
                className="project-button secondary"
                type="button"
                onClick={() => {
                  launcher.current?.focus();
                  setResult(undefined);
                }}
              >
                Close comparison
              </button>
            </div>
          </div>
          <ComparisonDetails result={result} />
        </section>
      )}
      {pickerOpen && (
        <CapturePicker
          projectId={projectId}
          previous={result?.comparison}
          onCancel={() => setPickerOpen(false)}
          onCompare={(selection) => {
            setPickerOpen(false);
            setResult(selection);
          }}
        />
      )}
    </>
  );
}

type CapturePickerState =
  | { status: 'loading' }
  | { status: 'ready'; scopes: readonly InventoryEvidenceScope[] }
  | { status: 'failed'; message: string };

function CapturePicker({
  projectId,
  previous,
  onCancel,
  onCompare,
}: {
  projectId: string;
  previous?: InventoryComparison;
  onCancel: () => void;
  onCompare: (result: ComparisonResult) => void;
}) {
  const [load, setLoad] = useState<CapturePickerState>({ status: 'loading' });
  const [scopeKey, setScopeKey] = useState('');
  const [baselineKey, setBaselineKey] = useState('');
  const [followUpKey, setFollowUpKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancel = useRef<HTMLButtonElement>(null);
  const scopeSelect = useRef<HTMLSelectElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const scopes = load.status === 'ready' ? load.scopes : [];
  const scope = scopes.find((entry) => bindingKey(entry) === scopeKey);
  const problem = load.status === 'failed' ? load.message : error;

  useEffect(() => {
    let active = true;
    void readSavedProject(projectId).then(
      ({ project }) => {
        if (!active) return;
        const eligibleScopes = project.inventoryEvidence.filter(
          ({ snapshots }) => snapshots.length >= 2,
        );
        const preferredKey = previous ? bindingKey(previous.binding) : '';
        const preferred = eligibleScopes.find(
          (entry) => bindingKey(entry) === preferredKey,
        );
        const initial =
          preferred ??
          (eligibleScopes.length === 1 ? eligibleScopes[0] : undefined);
        setScopeKey(initial ? bindingKey(initial) : '');
        if (preferred && previous) {
          setBaselineKey(previous.baseline.snapshotKey);
          setFollowUpKey(previous.followUp.snapshotKey);
        }
        setLoad({ status: 'ready', scopes: eligibleScopes });
      },
      (failure: unknown) => {
        if (active)
          setLoad({
            status: 'failed',
            message: projectError(
              failure,
              'The saved captures could not be opened. Try again.',
            ),
          });
      },
    );
    return () => {
      active = false;
    };
  }, [projectId, previous]);

  useLayoutEffect(() => {
    if (load.status === 'ready' && document.activeElement === cancel.current)
      scopeSelect.current?.focus();
  }, [load.status]);

  useLayoutEffect(() => {
    if (problem) alert.current?.focus();
  }, [problem]);

  async function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || !baselineKey || !followUpKey || busy) return;
    setError('');
    setBusy(true);
    try {
      const latest = await readSavedProject(projectId);
      const binding = {
        projectId,
        sourceKey: scope.sourceKey,
        scopeKey: scope.scopeKey,
        rootId: scope.rootId,
      };
      const comparison = compareInventoryCaptures(
        latest,
        { ...binding, snapshotKey: baselineKey },
        { ...binding, snapshotKey: followUpKey },
      );
      onCompare({ comparison, projectName: latest.project.metadata.name });
    } catch (failure) {
      setError(
        failure instanceof InventoryComparisonError
          ? failure.message
          : projectError(
              failure,
              'The comparison could not be opened. Try again.',
            ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProjectDialog title="Compare inventory captures" wide>
      <form className="project-form" onSubmit={(event) => void compare(event)}>
        {load.status === 'loading' && (
          <p role="status">Loading saved captures…</p>
        )}
        {load.status === 'ready' && scopes.length === 0 && (
          <p>
            Save at least two inventory captures for the same scope to open a
            comparison.
          </p>
        )}
        {scopes.length > 0 && (
          <>
            <label>
              Inventory scope
              <select
                ref={scopeSelect}
                required
                disabled={busy}
                value={scopeKey}
                onChange={(event) => {
                  setScopeKey(event.currentTarget.value);
                  setBaselineKey('');
                  setFollowUpKey('');
                  setError('');
                }}
              >
                <option value="">Choose a scope</option>
                {scopes.map((entry) => (
                  <option key={bindingKey(entry)} value={bindingKey(entry)}>
                    {entry.snapshots[0]?.scopeRootName} · {entry.sourceKey} /{' '}
                    {entry.scopeKey}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Baseline capture
              <select
                required
                disabled={!scope || busy}
                value={baselineKey}
                onChange={(event) => {
                  setBaselineKey(event.currentTarget.value);
                  setError('');
                }}
              >
                <option value="">Choose the earlier capture</option>
                <CaptureOptions captures={scope?.snapshots ?? []} />
              </select>
            </label>
            <label>
              Follow-up capture
              <select
                required
                disabled={!scope || busy}
                value={followUpKey}
                onChange={(event) => {
                  setFollowUpKey(event.currentTarget.value);
                  setError('');
                }}
              >
                <option value="">Choose the later capture</option>
                <CaptureOptions captures={scope?.snapshots ?? []} />
              </select>
            </label>
          </>
        )}
        {problem && (
          <p ref={alert} tabIndex={-1} role="alert" className="project-error">
            {problem}
          </p>
        )}
        <div className="project-actions">
          {scopes.length > 0 && (
            <button
              className="project-button"
              type="submit"
              disabled={!scope || !baselineKey || !followUpKey}
              aria-disabled={busy}
            >
              {busy ? 'Opening comparison…' : 'Open comparison'}
            </button>
          )}
          <button
            className="project-button secondary"
            type="button"
            ref={cancel}
            data-cancel
            data-initial-focus
            disabled={busy}
            onClick={onCancel}
          >
            {load.status !== 'loading' && scopes.length === 0
              ? 'Close'
              : 'Cancel'}
          </button>
        </div>
      </form>
    </ProjectDialog>
  );
}

function CaptureOptions({
  captures,
}: {
  captures: readonly InventoryEvidenceSnapshot[];
}) {
  return captures.map(({ snapshotKey, capturedAt, sourceLabel }) => (
    <option key={snapshotKey} value={snapshotKey}>
      {formatInventoryCaptureTime(capturedAt)} · {sourceLabel} · {snapshotKey}
    </option>
  ));
}

const statusLabels = {
  unchanged: 'Unchanged',
  'identity-conflict': 'Item kind differs',
  'baseline-only': 'Baseline evidence only',
  'follow-up-only': 'Follow-up evidence only',
};

type ComparisonRow = InventoryComparison['rows'][number];

function changeLabel({ status, changes }: ComparisonRow) {
  if (status !== 'changed') return statusLabels[status];
  if (changes?.length === 2) return 'Name and parent changed';
  return changes?.includes('name') ? 'Name changed' : 'Parent changed';
}

function ObservationCell({
  observation,
}: {
  observation: ComparisonRow['baseline'];
}) {
  if (!observation) return <td>No accepted observation</td>;
  const { kind, name, parentKey, parentName } = observation;
  return (
    <td>
      {name}
      <small>
        {kind === 'managementGroup' ? 'Management group' : 'Subscription'}
      </small>
      <small>
        {parentKey === null
          ? 'Scope root · ' + parentName
          : 'Parent · ' +
            (parentName ?? 'Name unavailable') +
            ' · ' +
            parentKey}
      </small>
    </td>
  );
}

function CaptureProvenance({
  label,
  capture,
}: {
  label: string;
  capture: InventoryEvidenceSnapshot;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {capture.sourceLabel}
        <br />
        <time dateTime={capture.capturedAt}>
          {formatInventoryCaptureTime(capture.capturedAt)}
        </time>
        <br />
        {capture.snapshotKey}
        <br />
        Root · {capture.scopeRootName}
      </dd>
    </div>
  );
}

function ComparisonDetails({ result }: { result: ComparisonResult }) {
  const { comparison, projectName } = result;
  const { binding, baseline, followUp, revision, rows } = comparison;
  return (
    <>
      <dl className="inventory-facts">
        <div>
          <dt>Project and saved revision</dt>
          <dd>
            {projectName}
            <br />
            <span>Saved revision {revision}</span>
          </dd>
        </div>
        <div>
          <dt>Scope binding</dt>
          <dd>
            {binding.sourceKey} / {binding.scopeKey}
            <br />
            Root reference · {binding.rootId}
          </dd>
        </div>
        <CaptureProvenance label="Baseline capture" capture={baseline} />
        <CaptureProvenance label="Follow-up capture" capture={followUp} />
      </dl>
      <div
        className="architecture-table-wrap"
        role="region"
        aria-label="Inventory comparison table"
        tabIndex={0}
      >
        <table className="architecture-table">
          <caption>Accepted inventory observations</caption>
          <thead>
            <tr>
              <th scope="col">Item key</th>
              <th scope="col">Baseline</th>
              <th scope="col">Follow-up</th>
              <th scope="col">Comparison</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.itemKey}>
                <th scope="row">{row.itemKey}</th>
                <ObservationCell observation={row.baseline} />
                <ObservationCell observation={row.followUp} />
                <td>{changeLabel(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
