import { useMemo } from 'react';
import type { CurrentTopology } from '../architecture/architecture';
import { hierarchyRows } from '../architecture/projection';
import { targetNodeTypes } from '../target/target';
import { inventoryComponentLabels } from './inventory-component-labels';
import type { InventoryEvidenceObservation } from './inventory-evidence';
import {
  inventoryPlacementStatus,
  matchedComponent,
  type InventoryMatch,
  type InventoryPreview,
} from './inventory-preview';
import type { InventoryAcceptance } from './inventory-save';

const matchLabels: Record<InventoryMatch['status'], string> = {
  confirmed: 'Confirmed match',
  suggested: 'Suggested match',
  ambiguous: 'Ambiguous match',
  unmatched: 'Unmatched',
  'stale-link': 'Stale link',
};

const placementLabels = {
  same: 'Parent placements agree',
  different: 'Parent placements differ',
  unresolved: 'Placement unresolved',
};

export function InventoryObservationReview({
  preview,
  topology,
  recorded,
  accepted,
  onSelectionsChange,
  busy,
  canSave,
  onBack,
  onCancel,
  onSave,
}: {
  preview: InventoryPreview;
  topology: CurrentTopology;
  recorded: ReadonlyMap<string, InventoryEvidenceObservation>;
  accepted: ReadonlyMap<string, string | null>;
  onSelectionsChange: (next: ReadonlyMap<string, string | null>) => void;
  busy: boolean;
  canSave: boolean;
  onBack: () => void;
  onCancel: () => void;
  onSave: (selections: readonly InventoryAcceptance[]) => void;
}) {
  const rows = useMemo(() => hierarchyRows(topology), [topology]);
  const root = rows.find(
    ({ node }) => node.id === preview.binding.rootId,
  )?.node;
  const scoped = rows.filter((row) =>
    row.ancestors.includes(preview.binding.rootId),
  );
  const scopedById = new Map(scoped.map((row) => [row.node.id, row]));
  const labels = inventoryComponentLabels(rows, scoped);
  const comparisons = new Map(
    preview.items.map(({ item, match }) => {
      const saved = recorded.get(item.key);
      const currentId = accepted.has(item.key)
        ? accepted.get(item.key)
        : saved
          ? saved.currentId
          : matchedComponent(match)?.id;
      const current = currentId ? scopedById.get(currentId) : undefined;
      return [item.key, current?.node.kind === item.kind ? current : undefined];
    }),
  );
  const names = new Map<string, number>();
  for (const { item } of preview.items) {
    names.set(item.name, (names.get(item.name) ?? 0) + 1);
  }

  function select(key: string, value: string | null) {
    onSelectionsChange(new Map(accepted).set(key, value));
  }

  function unselect(key: string) {
    const next = new Map(accepted);
    next.delete(key);
    onSelectionsChange(next);
  }

  return (
    <form
      className="project-form inventory-review-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !canSave || accepted.size === 0) return;
        onSave(
          Array.from(accepted, ([itemKey, currentId]) => ({
            itemKey,
            currentId,
          })),
        );
      }}
    >
      <p>
        Select the observations to save. For each selection, confirm a current
        component or keep the evidence unlinked.
      </p>
      {preview.items.length === 0 && (
        <p>This capture contains no observations.</p>
      )}
      <div
        className="inventory-observations"
        role="region"
        aria-label="Inventory observations"
        tabIndex={0}
      >
        {preview.items.map(({ item, match, placement }) => {
          const saved = recorded.get(item.key);
          const checked = accepted.has(item.key);
          const title =
            (names.get(item.name) ?? 0) > 1
              ? item.name + ' (' + item.key + ')'
              : item.name;
          const matching = matchedComponent(match)?.id ?? null;
          const candidates =
            match.status === 'ambiguous'
              ? match.candidates.map(({ id }) => id)
              : matching
                ? [matching]
                : [];
          const options = scoped.filter(({ node }) => node.kind === item.kind);
          const recommended = options.filter(({ node }) =>
            candidates.includes(node.id),
          );
          const alternatives = options.filter(
            ({ node }) => !candidates.includes(node.id),
          );
          const savedId = saved?.currentId ?? null;
          const savedOption = savedId
            ? options.find(({ node }) => node.id === savedId)
            : undefined;
          const matchStatus = savedId
            ? savedOption
              ? 'confirmed'
              : 'stale-link'
            : match.status;
          const defaultId = saved
            ? savedId
            : match.status === 'confirmed'
              ? matching
              : null;
          const selectedId = checked
            ? (accepted.get(item.key) ?? null)
            : defaultId;
          const comparison = comparisons.get(item.key);
          const linkedParent =
            item.parentKey === null
              ? root
              : comparisons.get(item.parentKey)?.node;
          const placementStatus = inventoryPlacementStatus(
            comparison,
            linkedParent,
          );

          return (
            <fieldset key={item.key} className="inventory-observation">
              <legend>{title}</legend>
              <p className="inventory-observation-meta">
                {targetNodeTypes[item.kind]} ·{' '}
                <strong>{matchLabels[matchStatus]}</strong>
                {saved && ' · Already saved'}
              </p>
              {!savedId && match.status === 'ambiguous' && (
                <>
                  <p>
                    {match.conflictingItemKeys.length
                      ? 'Another observation also claims a candidate.'
                      : 'More than one recorded component matches.'}
                  </p>
                  <ul className="inventory-candidates">
                    {recommended.map((candidate) => (
                      <li key={candidate.node.id}>
                        {labels.get(candidate.node.id)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!savedId && matching && (
                <p>Current match · {labels.get(matching)}</p>
              )}
              {matchStatus === 'stale-link' && (
                <p>
                  The previous component is missing or outside this scope.
                  Review the link before replacing it.
                </p>
              )}
              <dl className="inventory-parents">
                <div>
                  <dt>Inventory parent</dt>
                  <dd>{placement.inventoryParent.name}</dd>
                </div>
                <div>
                  <dt>Recorded parent</dt>
                  <dd>{comparison?.parent?.name ?? 'Unresolved'}</dd>
                </div>
              </dl>
              <p className="inventory-placement">
                {placementLabels[placementStatus]}
              </p>
              <label className="inventory-accept">
                <input
                  type="checkbox"
                  aria-label={'Accept observation for ' + title}
                  checked={checked}
                  disabled={busy}
                  onChange={(event) => {
                    if (event.currentTarget.checked)
                      select(item.key, defaultId);
                    else unselect(item.key);
                  }}
                />
                Accept observation
              </label>
              {savedOption ? (
                <p>Saved link · {labels.get(savedOption.node.id)}</p>
              ) : options.length > 0 || savedId ? (
                <label>
                  Current component
                  <select
                    aria-label={'Current component for ' + title}
                    value={selectedId ?? ''}
                    disabled={!checked || busy}
                    onChange={(event) =>
                      select(item.key, event.currentTarget.value || null)
                    }
                  >
                    {savedId ? (
                      <option value={savedId}>
                        Keep saved link for review
                      </option>
                    ) : (
                      <option value="">Save without a link</option>
                    )}
                    {recommended.length > 0 && (
                      <optgroup label="Candidates">
                        {recommended.map((candidate) => (
                          <option
                            key={candidate.node.id}
                            value={candidate.node.id}
                          >
                            {labels.get(candidate.node.id)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {alternatives.length > 0 && (
                      <optgroup label="Other current components">
                        {alternatives.map((candidate) => (
                          <option
                            key={candidate.node.id}
                            value={candidate.node.id}
                          >
                            {labels.get(candidate.node.id)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
              ) : (
                <p>This observation can be saved without a link.</p>
              )}
            </fieldset>
          );
        })}
      </div>
      <p role="status" className="project-muted">
        {accepted.size} selected
      </p>
      <div className="project-actions">
        <button
          className="project-button"
          disabled={busy || !canSave || accepted.size === 0}
          type="submit"
        >
          {busy ? 'Saving inventory evidence…' : 'Save selected evidence'}
        </button>
        <button
          className="project-button secondary"
          disabled={busy || !canSave}
          type="button"
          onClick={onBack}
        >
          Back to scope
        </button>
        <button
          className="project-button secondary"
          data-cancel
          disabled={busy}
          type="button"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
