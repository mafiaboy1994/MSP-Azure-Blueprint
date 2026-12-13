import { isProjectId } from './projects/project';

export const projectsRoute = {
  id: 'projects',
  path: '/projects',
  label: 'Projects',
} as const;

export const privacyRoute = {
  id: 'privacy',
  path: '/privacy',
  label: 'Privacy and security',
} as const;

export const workflowRoutes = [
  { id: 'current-state', path: '/current-state', label: 'Current state' },
  { id: 'target-state', path: '/target-state', label: 'Target state' },
  { id: 'architecture', path: '/architecture', label: 'Architecture' },
  { id: 'gap-analysis', path: '/gap-analysis', label: 'Gap analysis' },
  { id: 'remediation', path: '/remediation', label: 'Remediation' },
  { id: 'reports', path: '/reports', label: 'Reports and exports' },
] as const;

export const routes = [
  { id: 'overview', path: '/', label: 'Overview' },
  projectsRoute,
  ...workflowRoutes,
  privacyRoute,
] as const;

export type WorkflowRoute = (typeof workflowRoutes)[number];
export type Route = (typeof routes)[number];

export function routeFromHash(hash: string): Route | undefined {
  const path = hash === '' || hash === '#' ? '/' : hash.slice(1);
  if (projectIdFromHash(hash)) return projectsRoute;
  return routes.find((route) => route.path === path);
}

export function routeHref(route: Route): string {
  return '#' + route.path;
}

const projectPrefix = '#/projects/';

export const projectSections = {
  details: 'Project details',
  engagement: 'Engagement',
  assessment: 'Current state',
  target: 'Target state',
  architecture: 'Architecture',
  analysis: 'Gap analysis',
  remediation: 'Remediation',
  reports: 'Reports and exports',
} as const;

export type ProjectSection = keyof typeof projectSections;

export function projectHref(
  id: string,
  section: ProjectSection = 'details',
): string {
  return projectPrefix + id + (section === 'details' ? '' : '/' + section);
}

export function projectIdFromHash(hash: string): string | undefined {
  return projectLocationFromHash(hash)?.id;
}

export function projectLocationFromHash(
  hash: string,
): { id: string; section: ProjectSection } | undefined {
  if (!hash.startsWith(projectPrefix)) return;
  const [id, section, ...extra] = hash.slice(projectPrefix.length).split('/');
  if (!id || !isProjectId(id) || extra.length) return;
  if (section === undefined) return { id, section: 'details' };
  if (
    section === 'engagement' ||
    section === 'assessment' ||
    section === 'target' ||
    section === 'architecture' ||
    section === 'analysis' ||
    section === 'remediation' ||
    section === 'reports'
  )
    return { id, section };
}
