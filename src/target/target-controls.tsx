import type { TargetNode } from './target';

export function LinkedRecords({
  label,
  name,
  records,
  selected,
  empty,
}: {
  label: string;
  name: string;
  records: { id: string; label: string }[];
  selected?: string[];
  empty: string;
}) {
  if (records.length === 0) return <p className="project-muted">{empty}</p>;
  return (
    <fieldset className="evidence-options target-links">
      <legend>{label}</legend>
      {records.map((record) => (
        <label key={record.id}>
          <input
            type="checkbox"
            name={name}
            value={record.id}
            defaultChecked={selected?.includes(record.id)}
          />
          {record.label}
        </label>
      ))}
    </fieldset>
  );
}

export function ScopeLinks({
  nodes,
  selected,
}: {
  nodes: TargetNode[];
  selected?: string[];
}) {
  return (
    <LinkedRecords
      label="Affected target components"
      name="scopeNodes"
      records={nodes.map(({ id, name }) => ({ id, label: name }))}
      selected={selected}
      empty="Add target components to link the affected scope."
    />
  );
}

export function DateField({
  label,
  name,
  value,
  required = false,
}: {
  label: string;
  name: string;
  value?: string | null;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="date"
        name={name}
        defaultValue={value ?? ''}
        required={required}
      />
    </label>
  );
}
