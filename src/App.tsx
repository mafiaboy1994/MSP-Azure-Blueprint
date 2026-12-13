import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { ExampleStage, Overview } from './Example';
import { ProjectsPage } from './projects/ProjectsPage';
import { PrivacyPage } from './PrivacyPage';
import {
  projectHref,
  projectLocationFromHash,
  projectSections,
  routeFromHash,
  routeHref,
  routes,
} from './routes';
import type { ProjectSection, Route } from './routes';
import { projectStorageAvailable } from './storage';

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function readHash() {
  return window.location.hash;
}

const projectNavigation: Partial<Record<Route['id'], ProjectSection>> = {
  'current-state': 'assessment',
  'target-state': 'target',
  architecture: 'architecture',
  'gap-analysis': 'analysis',
  remediation: 'remediation',
  reports: 'reports',
};

export function App() {
  const hash = useSyncExternalStore(subscribeToHash, readHash);
  const route = routeFromHash(hash);
  const project = projectLocationFromHash(hash);
  const title = project
    ? projectSections[project.section]
    : (route?.label ?? 'Page not found');
  const activeNavigation = project
    ? (routes.find((item) => projectNavigation[item.id] === project.section)
        ?.id ?? route?.id)
    : route?.id;
  const main = useRef<HTMLElement>(null);
  const previousHash = useRef(hash);
  const [storageUnavailable, setStorageUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    void projectStorageAvailable().then((available) => {
      if (active) setStorageUnavailable(!available);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = title + ' | MSP Azure Blueprint';
    if (previousHash.current !== hash) {
      previousHash.current = hash;
      main.current?.focus();
    }
  }, [hash, title]);

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="sidebar">
        <a className="brand" href={routeHref(routes[0])}>
          <span className="brand-mark" aria-hidden="true" />
          <span>
            MSP Azure<span className="brand-line">Blueprint</span>
          </span>
        </a>
        <nav aria-label="Workspace">
          <ul className="navigation">
            {routes.map((item) => (
              <li key={item.id}>
                <a
                  href={
                    project && projectNavigation[item.id]
                      ? projectHref(project.id, projectNavigation[item.id])
                      : routeHref(item)
                  }
                  aria-current={
                    activeNavigation === item.id ? 'page' : undefined
                  }
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <p className="sidebar-note">Local workspace</p>
      </div>
      <main
        className="main-content"
        id="main-content"
        tabIndex={-1}
        ref={main}
        aria-labelledby="page-title"
      >
        <div className="content-width">
          <div
            role="status"
            className={storageUnavailable ? 'storage-notice' : undefined}
          >
            {storageUnavailable &&
              'Browser storage is unavailable. You can still explore the fictional example.'}
          </div>
          <ErrorBoundary key={route?.id ?? 'missing'}>
            {route?.id === 'overview' && <Overview />}
            {route?.id === 'projects' && (
              <ProjectsPage key={hash} project={project} />
            )}
            {route?.id === 'privacy' && <PrivacyPage />}
            {route &&
              route.id !== 'overview' &&
              route.id !== 'projects' &&
              route.id !== 'privacy' && <ExampleStage route={route} />}
            {!route && (
              <section className="panel recovery">
                <h1 id="page-title">Page not found</h1>
                <p>
                  <a href={routeHref(routes[0])}>Return to overview</a>
                </p>
              </section>
            )}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
