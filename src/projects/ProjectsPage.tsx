import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { fictionalProject } from '../assessment/fictional-project';
import { projectHref } from '../routes';
import type { projectLocationFromHash } from '../routes';
import {
  ConfirmProjectAction,
  ProjectDetailsForm,
  ProjectDialog,
  openProject,
  projectDate,
  projectError,
} from './project-controls';
import { copyProject, newProject, statusName } from './project';
import type { Project } from './project';
import { PROJECT_SIZE_LABEL, readProjectFile } from './project-file';
import { projectRepository } from './project-repository';
import type { SavedProject } from './project-repository';
import { ProjectPage } from './ProjectPage';

export function ProjectsPage({
  project,
}: {
  project: ReturnType<typeof projectLocationFromHash>;
}) {
  return project ? (
    <ProjectPage id={project.id} section={project.section} />
  ) : (
    <ProjectDashboard />
  );
}

type DashboardState =
  | { status: 'loading' }
  | { status: 'ready'; entries: SavedProject[] }
  | { status: 'failed'; message: string };

function ProjectDashboard() {
  const [state, setState] = useState<DashboardState>({ status: 'loading' });
  const [showCreate, setShowCreate] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void projectRepository.list().then(
      (entries) => {
        if (active) setState({ status: 'ready', entries });
      },
      (error: unknown) => {
        if (active)
          setState({
            status: 'failed',
            message: projectError(
              error,
              'Projects could not be opened in this browser. Check your storage settings and retry.',
            ),
          });
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const active =
    state.status === 'ready'
      ? state.entries.filter(
          ({ project }) => project.metadata.status !== 'archived',
        )
      : [];
  const archived =
    state.status === 'ready'
      ? state.entries.filter(
          ({ project }) => project.metadata.status === 'archived',
        )
      : [];

  return (
    <>
      <header className="page-heading projects-heading">
        <div>
          <h1 id="page-title">Projects</h1>
          <p>
            Projects are saved in this browser. Export a copy before clearing
            site data or moving to another device.
          </p>
        </div>
        <div className="project-actions">
          <button
            className="project-button"
            type="button"
            onClick={() => setShowCreate(true)}
            disabled={state.status !== 'ready'}
          >
            New project
          </button>
          <button
            className="project-button secondary"
            type="button"
            onClick={() => setShowSample(true)}
            disabled={state.status !== 'ready'}
          >
            Open fictional example
          </button>
        </div>
      </header>

      {state.status === 'loading' && (
        <p role="status">Opening local projects…</p>
      )}
      {state.status === 'failed' && (
        <section className="panel project-state">
          <p role="alert">{state.message}</p>
          <button
            className="project-button secondary"
            type="button"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((previous) => previous + 1);
            }}
          >
            Retry
          </button>
        </section>
      )}
      {state.status === 'ready' && (
        <div className="projects-grid">
          <div className="project-lists">
            <ProjectList title="Active projects" entries={active} />
            {archived.length > 0 && (
              <ProjectList title="Archived projects" entries={archived} />
            )}
          </div>
          <ImportProject />
        </div>
      )}
      {showCreate && (
        <ProjectDialog title="New project">
          <ProjectDetailsForm
            submitLabel="Create project"
            onCancel={() => setShowCreate(false)}
            onSave={async (details) => {
              const saved = await projectRepository.add(newProject(details));
              setShowCreate(false);
              openProject(saved);
            }}
          />
        </ProjectDialog>
      )}
      {showSample && (
        <ConfirmProjectAction
          title="Open fictional example"
          label="Create example project"
          onCancel={() => setShowSample(false)}
          onConfirm={async () => {
            const saved = await projectRepository.add(fictionalProject());
            setShowSample(false);
            openProject(saved);
          }}
        >
          <p>
            Create a local copy of Northwind Cycle Works with example
            requirements, evidence, current-state answers and a proposed landing
            zone.
          </p>
        </ConfirmProjectAction>
      )}
    </>
  );
}

function ProjectList({
  title,
  entries,
}: {
  title: string;
  entries: SavedProject[];
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {entries.length === 0 ? (
        <p className="project-empty">
          Create a project or import a Blueprint JSON file to get started.
        </p>
      ) : (
        <ul className="project-list">
          {entries.map(({ project: { metadata } }) => (
            <li key={metadata.id}>
              <div>
                <a href={projectHref(metadata.id)}>{metadata.name}</a>
                <p className="project-muted">
                  {metadata.customerAlias ? metadata.customerAlias + ' · ' : ''}
                  Updated{' '}
                  <time dateTime={metadata.updatedAt}>
                    {projectDate(metadata.updatedAt)}
                  </time>
                </p>
              </div>
              <span className="project-status">
                {statusName[metadata.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ImportProject() {
  const [preview, setPreview] = useState<{
    project: Project;
    migratedFrom?: string;
  }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function inspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const file = new FormData(event.currentTarget).get('project');
    if (!(file instanceof File) || !file.name) return;
    setBusy(true);
    setError('');
    try {
      setPreview(await readProjectFile(file));
    } catch (failure) {
      setError(projectError(failure, 'The file could not be opened.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Import a project</h2>
      <form className="project-form" onSubmit={(event) => void inspect(event)}>
        <p className="project-muted">
          Choose a Blueprint JSON export up to {PROJECT_SIZE_LABEL}.
        </p>
        <label>
          Project file
          <input
            type="file"
            name="project"
            accept=".json,application/json"
            required
            disabled={busy}
            onChange={() => setError('')}
          />
        </label>
        {error && (
          <p className="project-error" role="alert">
            {error}
          </p>
        )}
        <button className="project-button secondary" disabled={busy}>
          {busy ? 'Checking file…' : 'Review import'}
        </button>
      </form>
      {preview && (
        <ConfirmProjectAction
          title="Review project import"
          label="Import as new project"
          onCancel={() => setPreview(undefined)}
          onConfirm={async () => {
            const saved = await projectRepository.add(
              copyProject(preview.project),
            );
            setPreview(undefined);
            openProject(saved);
          }}
        >
          <dl className="project-facts">
            <div>
              <dt>Project</dt>
              <dd>{preview.project.metadata.name}</dd>
            </div>
            {preview.project.metadata.customerAlias && (
              <div>
                <dt>Customer alias</dt>
                <dd>{preview.project.metadata.customerAlias}</dd>
              </div>
            )}
            <div>
              <dt>Status</dt>
              <dd>{statusName[preview.project.metadata.status]}</dd>
            </div>
            <div>
              <dt>Format</dt>
              <dd>{preview.project.schemaVersion}</dd>
            </div>
          </dl>
          {preview.migratedFrom && (
            <p>
              This copy will use the current format. Original file format{' '}
              {preview.migratedFrom}.
            </p>
          )}
          <p>
            The import creates a separate local copy with its own project ID.
          </p>
        </ConfirmProjectAction>
      )}
    </section>
  );
}
