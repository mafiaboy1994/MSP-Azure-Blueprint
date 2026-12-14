import { useState } from 'react';
import { ImplementationPlanDialog } from '../planning/ImplementationPlanDialog';
import {
  downloadProject,
  downloadProjectFile,
} from '../projects/project-download';
import { projectError } from '../projects/project-controls';
import type { SavedProject } from '../projects/project-repository';
import { decisionsCsv, remediationCsv } from './csv';
import { buildReport } from './report';
import { CustomerReport } from './CustomerReport';

export function ReportView({ saved }: { saved: SavedProject }) {
  const [report] = useState(() => buildReport(saved, new Date().toISOString()));
  const [table, setTable] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [error, setError] = useState('');
  const { project } = report;

  function download(kind: 'project' | 'actions' | 'decisions') {
    setError('');
    try {
      if (kind === 'project') {
        downloadProject(project);
      } else {
        const data =
          kind === 'actions' ? remediationCsv(report) : decisionsCsv(report);
        const suffix =
          kind === 'actions' ? '-remediation.csv' : '-decisions.csv';
        downloadProjectFile(
          project.metadata.name,
          suffix,
          data,
          'text/csv;charset=utf-8',
        );
      }
    } catch (failure) {
      setError(projectError(failure, 'The file could not be downloaded.'));
    }
  }

  return (
    <div className="report-workspace authoring-stack">
      <section
        className="panel report-controls"
        aria-labelledby="report-output-title"
      >
        <h2 id="report-output-title">Share this revision</h2>
        <p className="project-muted">Saved revision {report.revision}</p>
        <p>
          Review the report and files before sharing. They can contain
          confidential architecture and engagement details.
        </p>
        <div className="report-toolbar">
          <div className="project-actions">
            <button
              className="project-button"
              type="button"
              onClick={() => window.print()}
            >
              Print or save PDF
            </button>
            <button
              className="project-button secondary"
              type="button"
              onClick={() => download('actions')}
            >
              Download remediation CSV
            </button>
            <button
              className="project-button secondary"
              type="button"
              onClick={() => download('decisions')}
            >
              Download decision register CSV
            </button>
            <button
              className="project-button secondary"
              type="button"
              onClick={() => download('project')}
            >
              Download project JSON
            </button>
          </div>
          <div
            className="project-actions target-views"
            role="group"
            aria-label="Report architecture format"
          >
            <button
              className="project-button secondary"
              type="button"
              aria-pressed={!table}
              onClick={() => setTable(false)}
            >
              Diagrams
            </button>
            <button
              className="project-button secondary"
              type="button"
              aria-pressed={table}
              onClick={() => setTable(true)}
            >
              Tables
            </button>
          </div>
        </div>
        {error && (
          <p className="project-error" role="alert">
            {error}
          </p>
        )}
      </section>
      <section
        className="panel report-controls"
        aria-labelledby="implementation-plan-title"
      >
        <div className="section-heading">
          <div>
            <h2 id="implementation-plan-title">Implementation plan</h2>
            <p>
              Opens the latest saved revision for Markdown and Bicep previews.
            </p>
          </div>
          <button
            className="project-button secondary"
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setPlanOpen(true);
            }}
          >
            Create implementation plan
          </button>
        </div>
      </section>
      <CustomerReport report={report} table={table} />
      {planOpen && (
        <ImplementationPlanDialog
          projectId={project.metadata.id}
          onClose={() => setPlanOpen(false)}
        />
      )}
    </div>
  );
}
