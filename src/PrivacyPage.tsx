import { projectsRoute, routeHref } from './routes';

export function PrivacyPage() {
  return (
    <>
      <header className="page-heading">
        <h1 id="page-title">Privacy and security</h1>
        <p>How MSP Azure Blueprint handles your project data.</p>
      </header>
      <div className="authoring-stack">
        <section className="panel project-state">
          <h2>Browser storage</h2>
          <p>
            Projects live in IndexedDB for this site address and browser
            profile. The workspace processes project data locally. It uses no
            account, Azure connection, analytics or telemetry. Opening a source
            link takes you to an external site.
          </p>
        </section>
        <section className="panel project-state">
          <h2>Backups, imports and deletion</h2>
          <p>
            Use <strong>Export JSON</strong> to back up a project. Import
            creates a separate local copy. PDFs, CSV files and JSON backups are
            separate from browser storage. Handle them as confidential
            architecture records.
          </p>
          <p>
            Archive keeps a project in this browser. Delete removes the local
            project after confirmation. Clearing site data can remove all local
            projects and leaves your downloaded files on disk.
          </p>
          <a href={routeHref(projectsRoute)}>Open projects</a>
        </section>
        <section className="panel project-state">
          <h2>Report a security issue</h2>
          <p>
            Use the repository’s private vulnerability reporting form when
            available. If the form is unavailable, contact the maintainer
            through an existing private channel to agree where to share details.
            Use fictional or sanitised information and keep vulnerability
            details out of public issues.
          </p>
          <a
            href="https://github.com/mafiaboy1994/MSP-Azure-Blueprint-Public/security"
            rel="noreferrer"
          >
            Repository security information
          </a>
        </section>
      </div>
    </>
  );
}
