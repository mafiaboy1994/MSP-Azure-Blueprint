import { describe, expect, it } from 'vitest';
import { routeFromHash, routeHref, routes } from './routes';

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
});
