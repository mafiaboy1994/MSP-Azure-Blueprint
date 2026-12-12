export const workflowRoutes = [
  { id: 'current-state', path: '/current-state', label: 'Current state' },
  { id: 'target-state', path: '/target-state', label: 'Target state' },
  { id: 'gap-analysis', path: '/gap-analysis', label: 'Gap analysis' },
  { id: 'remediation', path: '/remediation', label: 'Remediation' },
  { id: 'reports', path: '/reports', label: 'Reports and exports' },
] as const;

export const routes = [
  { id: 'overview', path: '/', label: 'Overview' },
  ...workflowRoutes,
] as const;

export type WorkflowRoute = (typeof workflowRoutes)[number];
export type Route = (typeof routes)[number];

export function routeFromHash(hash: string): Route | undefined {
  const path = hash === '' || hash === '#' ? '/' : hash.slice(1);
  return routes.find((route) => route.path === path);
}

export function routeHref(route: Route): string {
  return '#' + route.path;
}
