import { useEffect, useState } from 'react';
import { AnalysisView } from '../analysis/AnalysisView';
import { ArchitectureView } from '../architecture/ArchitectureView';
import { AssessmentView } from '../assessment/AssessmentView';
import { EngagementView } from '../engagement/EngagementView';
import { RemediationView } from '../planning/RemediationView';
import { ReportView } from '../reports/ReportView';
import { TargetView } from '../target/TargetView';
import {
  projectHref,
  projectSections,
  projectsRoute,
  routeHref,
} from '../routes';
import type { ProjectSection } from '../routes';
import {
  ConfirmProjectAction,
  ProjectBackLink,
  ProjectDetailsForm,
  ProjectDialog,
  openProject,
  projectDate,
  projectError,
} from './project-controls';
import {
  copyProject,
  editProject,
  editProjectSection,
  setProjectArchived,
  statusName,
} from './project';
import type { EditableProjectSection, Project } from './project';
import { downloadProject } from './project-download';
import { projectRepository } from './project-repository';
import type { SavedProject } from './project-repository';
import { nextProjectStep } from './starters';

type ProjectState =
  | { status: 'loading' }
  | { status: 'ready'; saved: SavedProject }
  | { status: 'failed'; message: string };

const sectionDescriptions = {
  engagement:
    'Record the outcomes and constraints that will guide the landing-zone design.',
  assessment:
    'Record what you know about the estate and the evidence behind each answer.',
  target:
    'Design the proposed landing zone and record the decisions and exceptions behind it.',
  architecture:
    'View the recorded Azure hierarchy, the proposed landing zone, and the changes between them.',
  analysis:
    'Compare current and target states, check the proposal, and record your review.',
  remediation: 'Prioritise and organise delivery work from reviewed findings.',
  reports: 'Preview the customer report and download the handover files.',
};

const saveMessages: Record<EditableProjectSection, string> = {
  engagement: 'Engagement saved.',
  currentState: 'Current state saved.',
  targetState: 'Target state saved.',
  architecture: 'Architecture mappings saved.',
  analysis: 'Analysis saved.',
  remediation: 'Remediation backlog saved.',
};

export function ProjectPage({
  id,
  section,
}: {
  id: string;
  section: ProjectSection;
}) {
  const [state, setState] = useState<ProjectState>({ status: 'loading' });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void projectRepository.get(id).then(
      (saved) => {
        if (!active) return;
        setState(
          saved
            ? { status: 'ready', saved }
            : {
                status: 'failed',
                message: 'This project is no longer in this browser.',
              },
        );
      },
      (error: unknown) => {
        if (active)
          setState({
            status: 'failed',
            message: projectError(
              error,
              'The project could not be opened. Check browser storage and try again.',
            ),
          });
      },
    );
    return () => {
      active = false;
    };
  }, [id]);

  async function saveSection<K extends EditableProjectSection>(
    key: K,
    value: Project[K],
  ) {
    if (state.status !== 'ready') return;
    setNotice('');
    const saved = await projectRepository.update(
      id,
      state.saved.revision,
      (project) => editProjectSection(project, key, value),
    );
    setState({ status: 'ready', saved });
    setNotice(saveMessages[key]);
  }

  return (
    <>
      <ProjectBackLink />
      {state.status === 'ready' ? (
        section === 'details' ? (
          <ProjectRecord
            saved={state.saved}
            onChange={(saved) => setState({ status: 'ready', saved })}
          />
        ) : (
          <>
            <header className="page-heading projects-heading">
              <div>
                <p className="eyebrow">{state.saved.project.metadata.name}</p>
                <h1 id="page-title">{projectSections[section]}</h1>
                <p>{sectionDescriptions[section]}</p>
              </div>
            </header>
            <ProjectSectionNavigation id={id} section={section} />
            <p
              role="status"
              className={notice ? 'authoring-notice' : undefined}
            >
              {notice}
            </p>
            {section === 'engagement' && (
              <EngagementView
                value={state.saved.project.engagement}
                onSave={(value) => saveSection('engagement', value)}
              />
            )}
            {section === 'assessment' && (
              <AssessmentView
                value={state.saved.project.currentState}
                findings={state.saved.project.analysis.findings}
                onSave={(value) => saveSection('currentState', value)}
              />
            )}
            {section === 'target' && (
              <TargetView
                value={state.saved.project.targetState}
                requirements={state.saved.project.engagement.requirements}
                mappedNodeIds={
                  new Set(
                    state.saved.project.architecture.mappings.flatMap(
                      ({ targetId }) => (targetId ? [targetId] : []),
                    ),
                  )
                }
                onSave={(value) => saveSection('targetState', value)}
              />
            )}
            {section === 'architecture' && (
              <ArchitectureView
                saved={state.saved}
                onSaveInventory={(saved) => {
                  setNotice('');
                  setState({ status: 'ready', saved });
                }}
                onSaveCurrent={(topology) => {
                  if (state.status !== 'ready') return Promise.resolve();
                  return saveSection('currentState', {
                    ...state.saved.project.currentState,
                    topology,
                  });
                }}
                onSaveMappings={(value) => saveSection('architecture', value)}
              />
            )}
            {section === 'analysis' && (
              <AnalysisView
                project={state.saved.project}
                onSave={(value) => saveSection('analysis', value)}
              />
            )}
            {section === 'remediation' && (
              <RemediationView
                project={state.saved.project}
                onSave={(value) => saveSection('remediation', value)}
              />
            )}
            {section === 'reports' && (
              <ReportView key={state.saved.revision} saved={state.saved} />
            )}
          </>
        )
      ) : (
        <section className="panel project-state">
          <h1 id="page-title">Project</h1>
          {state.status === 'loading' ? (
            <p role="status">Opening project…</p>
          ) : (
            <p role="alert">{state.message}</p>
          )}
        </section>
      )}
    </>
  );
}

function ProjectRecord({
  saved,
  onChange,
}: {
  saved: SavedProject;
  onChange: (saved: SavedProject) => void;
}) {
  const [dialog, setDialog] = useState<'edit' | 'export' | 'delete'>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { project, revision } = saved;
  const { metadata } = project;
  const nextStep = nextProjectStep(project);
  const archived = metadata.status === 'archived';

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (failure) {
      setError(
        projectError(
          failure,
          'The project could not be changed. Check browser storage and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-heading projects-heading">
        <div>
          <p className="eyebrow">Local project</p>
          <h1 id="page-title">{metadata.name}</h1>
          {metadata.customerAlias && <p>{metadata.customerAlias}</p>}
        </div>
        <span className="project-status">{statusName[metadata.status]}</span>
      </header>
      <ProjectSectionNavigation id={metadata.id} section="details" />
      <section
        className="panel project-next"
        aria-labelledby="project-next-title"
      >
        <div>
          <h2 id="project-next-title">Suggested next step</h2>
          <p>{nextStep.instruction}</p>
        </div>
        <a
          className="project-button secondary"
          href={projectHref(metadata.id, nextStep.section)}
        >
          Open {projectSections[nextStep.section].toLowerCase()}
        </a>
      </section>
      <section className="panel project-record">
        <h2>Project details</h2>
        {metadata.description && (
          <p className="project-description">{metadata.description}</p>
        )}
        <dl className="project-facts">
          <div>
            <dt>Created</dt>
            <dd>
              <time dateTime={metadata.createdAt}>
                {projectDate(metadata.createdAt)}
              </time>
            </dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>
              <time dateTime={metadata.updatedAt}>
                {projectDate(metadata.updatedAt)}
              </time>
            </dd>
          </div>
          <div>
            <dt>Format</dt>
            <dd>{project.schemaVersion}</dd>
          </div>
          {metadata.tags && metadata.tags.length > 0 && (
            <div>
              <dt>Tags</dt>
              <dd>{metadata.tags.join(', ')}</dd>
            </div>
          )}
        </dl>
        <div className="project-actions">
          <button
            className="project-button"
            type="button"
            disabled={busy}
            onClick={() => setDialog('edit')}
          >
            Edit details
          </button>
          <button
            className="project-button secondary"
            type="button"
            disabled={busy}
            onClick={() => setDialog('export')}
          >
            Export JSON
          </button>
          <button
            className="project-button secondary"
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                openProject(
                  await projectRepository.add(copyProject(project, true)),
                );
              })
            }
          >
            Duplicate
          </button>
          <button
            className="project-button secondary"
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const next = await projectRepository.update(
                  metadata.id,
                  revision,
                  (current) => setProjectArchived(current, !archived),
                );
                onChange(next);
                setNotice(archived ? 'Project restored.' : 'Project archived.');
              })
            }
          >
            {archived ? 'Restore project' : 'Archive project'}
          </button>
        </div>
        {error && (
          <p className="project-error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </section>
      <section className="panel project-state">
        <h2>Delete project</h2>
        <p className="project-muted">
          Permanently remove this project from this browser.
        </p>
        <button
          className="project-button danger-outline"
          type="button"
          disabled={busy}
          onClick={() => setDialog('delete')}
        >
          Delete project
        </button>
      </section>
      {dialog === 'edit' && (
        <ProjectDialog title="Edit project details">
          <ProjectDetailsForm
            details={metadata}
            submitLabel="Save changes"
            onCancel={() => setDialog(undefined)}
            onSave={async (details) => {
              const next = await projectRepository.update(
                metadata.id,
                revision,
                (current) => editProject(current, details),
              );
              onChange(next);
              setDialog(undefined);
              setError('');
              setNotice('Project details saved.');
            }}
          />
        </ProjectDialog>
      )}
      {dialog === 'export' && (
        <ConfirmProjectAction
          title="Export project"
          label="Download JSON"
          onCancel={() => setDialog(undefined)}
          onConfirm={() => {
            downloadProject(project);
            setDialog(undefined);
          }}
        >
          <p>
            The file can contain confidential architecture and engagement
            details. Store and share it accordingly.
          </p>
        </ConfirmProjectAction>
      )}
      {dialog === 'delete' && (
        <ConfirmProjectAction
          title="Permanently delete project?"
          label="Delete permanently"
          danger
          onCancel={() => setDialog(undefined)}
          onConfirm={async () => {
            await projectRepository.delete(metadata.id, revision);
            setDialog(undefined);
            window.location.replace(routeHref(projectsRoute));
          }}
        >
          <p>
            <strong>{metadata.name}</strong> will be removed from this browser.
            Export a copy first if you may need it again.
          </p>
        </ConfirmProjectAction>
      )}
    </>
  );
}

function ProjectSectionNavigation({
  id,
  section,
}: {
  id: string;
  section: ProjectSection;
}) {
  const sections = Object.keys(projectSections) as ProjectSection[];
  return (
    <nav className="project-section-nav" aria-label="Project sections">
      {sections.map((item) => (
        <a
          key={item}
          href={projectHref(id, item)}
          aria-current={section === item ? 'page' : undefined}
        >
          {projectSections[item]}
        </a>
      ))}
    </nav>
  );
}
