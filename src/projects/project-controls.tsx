import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { projectHref, projectsRoute, routeHref } from '../routes';
import {
  MAX_CUSTOMER_ALIAS,
  MAX_DESCRIPTION,
  MAX_PROJECT_NAME,
} from './project';
import type { ProjectDetails } from './project';
import { ProjectFileError } from './project-file';
import { ProjectStorageError } from './project-repository';
import type { SavedProject } from './project-repository';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

export function projectDate(date: string): string {
  return dateFormat.format(new Date(date));
}

export function openProject({ project }: SavedProject): void {
  window.location.hash = projectHref(project.metadata.id);
}

export function ProjectBackLink() {
  return (
    <a className="project-back" href={routeHref(projectsRoute)}>
      ← All projects
    </a>
  );
}

export function projectError(error: unknown, fallback: string): string {
  if (error instanceof ProjectFileError || error instanceof ProjectStorageError)
    return error.message;
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'This browser’s storage quota is full. Export backups of local projects before freeing up space, then retry.';
  }
  return fallback;
}

export function ProjectDialog({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const source = document.activeElement;
    element.showModal();
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      element.close();
      if (source instanceof HTMLElement && source.isConnected) source.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={wide ? 'project-dialog project-dialog-wide' : 'project-dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        // Keep the dialog open if the current action is being saved.
        const cancel =
          event.currentTarget.querySelector<HTMLButtonElement>('[data-cancel]');
        cancel?.click();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}

export function ProjectDetailsForm({
  details,
  submitLabel,
  children,
  onSave,
  onCancel,
}: {
  details?: ProjectDetails;
  submitLabel: string;
  children?: ReactNode;
  onSave: (details: ProjectDetails) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = useRef<HTMLInputElement>(null);
  const warningId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const projectName = String(form.get('name') ?? '').trim();
    if (!projectName) {
      setError('Enter a project name.');
      name.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        name: projectName,
        customerAlias: String(form.get('customerAlias') ?? '').trim(),
        description: String(form.get('description') ?? '').trim(),
      });
    } catch (failure) {
      setError(
        projectError(
          failure,
          'The project could not be saved. Check browser storage and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="project-form"
      onSubmit={(event) => void submit(event)}
      aria-describedby={warningId}
    >
      <p id={warningId} className="project-muted">
        Use an alias for the customer and keep credentials out of the project.
      </p>
      {children}
      <label>
        Project name
        <input
          ref={name}
          name="name"
          defaultValue={details?.name}
          required
          maxLength={MAX_PROJECT_NAME}
          disabled={busy}
          data-initial-focus={children ? undefined : true}
        />
      </label>
      <label>
        Customer alias (optional)
        <input
          name="customerAlias"
          defaultValue={details?.customerAlias}
          maxLength={MAX_CUSTOMER_ALIAS}
          disabled={busy}
        />
      </label>
      <label>
        Description (optional)
        <textarea
          name="description"
          defaultValue={details?.description}
          maxLength={MAX_DESCRIPTION}
          rows={4}
          disabled={busy}
        />
      </label>
      {error && (
        <p className="project-error" role="alert">
          {error}
        </p>
      )}
      <div className="project-actions">
        <button className="project-button" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        <button
          className="project-button secondary"
          type="button"
          onClick={onCancel}
          data-cancel
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function fieldText(data: FormData, name: string): string {
  return String(data.get(name) ?? '');
}

export function fieldChoice<T extends string>(
  data: FormData,
  name: string,
  choices: Record<T, string>,
): T {
  const value = fieldText(data, name);
  if (!Object.hasOwn(choices, value))
    throw new ProjectFileError('Choose a valid option for this record.');
  return value as T;
}

export function TextField({
  label,
  name,
  value,
  limit = 120,
  required = false,
}: {
  label: string;
  name: string;
  value?: string;
  limit?: number;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        defaultValue={value}
        maxLength={limit}
        required={required}
      />
    </label>
  );
}

export function NotesField({
  label,
  name,
  value,
  limit = 2000,
  required = false,
}: {
  label: string;
  name: string;
  value?: string;
  limit?: number;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <textarea
        name={name}
        defaultValue={value}
        maxLength={limit}
        required={required}
        rows={3}
      />
    </label>
  );
}

export function ChoiceField<T extends string>({
  label,
  name,
  choices,
  value,
}: {
  label: string;
  name: string;
  choices: Record<T, string>;
  value: T;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {Object.entries<string>(choices).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SaveRecordForm({
  children,
  label,
  onSave,
  onCancel,
}: {
  children: ReactNode;
  label: string;
  onSave: (data: FormData) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await onSave(data);
    } catch (failure) {
      setError(
        projectError(
          failure,
          'The record could not be saved. Check browser storage and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="project-form" onSubmit={(event) => void submit(event)}>
      <fieldset className="record-fields" disabled={busy}>
        {children}
      </fieldset>
      {error && (
        <p className="project-error" role="alert">
          {error}
        </p>
      )}
      <div className="project-actions">
        <button className="project-button" disabled={busy}>
          {busy ? 'Saving…' : label}
        </button>
        <button
          className="project-button secondary"
          type="button"
          onClick={onCancel}
          data-cancel
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ConfirmProjectAction({
  title,
  label,
  danger = false,
  children,
  onConfirm,
  onCancel,
}: {
  title: string;
  label: string;
  danger?: boolean;
  children: ReactNode;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (failure) {
      setError(
        projectError(
          failure,
          'The action could not be completed. Please try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProjectDialog title={title}>
      <div className="project-confirmation">
        {children}
        {error && (
          <p className="project-error" role="alert">
            {error}
          </p>
        )}
        <div className="project-actions">
          <button
            className={danger ? 'project-button danger' : 'project-button'}
            type="button"
            onClick={() => void confirm()}
            disabled={busy}
          >
            {busy ? 'Working…' : label}
          </button>
          <button
            className="project-button secondary"
            type="button"
            onClick={onCancel}
            data-cancel
            data-initial-focus={danger || undefined}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </div>
    </ProjectDialog>
  );
}
