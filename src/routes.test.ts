import { describe, expect, it } from 'vitest';
import {
  projectHref,
  projectIdFromHash,
  projectsRoute,
  routeFromHash,
  routeHref,
  routes,
} from './routes';

describe('workspace routes', () => {
  it.each(['', '#', '#/'])('opens the overview for %j', (hash) => {
    expect(routeFromHash(hash)).toBe(routes[0]);
  });

  it.each(routes)('round-trips $label', (route) => {
    expect(routeFromHash(routeHref(route))).toBe(route);
  });

  it('keeps invalid routes distinct from the overview', () => {
    expect(routeFromHash('#/missing')).toBeUndefined();
  });

  it('opens a project detail from a UUID and rejects malformed project links', () => {
    const id = '4be439eb-e278-40aa-be61-71d8ca01c699';
    expect(projectIdFromHash(projectHref(id))).toBe(id);
    expect(routeFromHash(projectHref(id))).toBe(projectsRoute);
    expect(routeFromHash('#/projects/invalid')).toBeUndefined();
  });
});
