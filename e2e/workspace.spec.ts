import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { routeHref, routes } from '../src/routes';

test('the static build serves the project licence and third-party notices', async ({
  request,
}) => {
  const projectLicence = await request.get('./LICENSE');
  expect(projectLicence.ok()).toBe(true);
  expect(await projectLicence.text()).toBe(
    await readFile(new URL('../LICENSE', import.meta.url), 'utf8'),
  );
  const notices = await request.get('./THIRD-PARTY-NOTICES.md');
  expect(notices.ok()).toBe(true);
  const text = await notices.text();
  for (const packageName of [
    '@cfworker/json-schema',
    'react',
    'react-dom',
    'scheduler',
  ]) {
    expect(text).toContain(packageName);
  }
  expect(text).toContain('Permission is hereby granted');
  expect(text).toContain('Copyright (c) 2020 Jeremy Danyow');
  expect(text).toContain('VoidZero Inc. and Vite contributors');
});

test('every page opens and reloads from the production build on a subpath', async ({
  page,
}) => {
  const requests = new Set<string>();
  page.on('request', (request) => requests.add(request.url()));
  await page.goto('./');
  const navigation = page.getByRole('navigation', { name: 'Workspace' });

  for (const route of routes) {
    const link = navigation.getByRole('link', { name: route.label });
    await link.click();
    await expect(page).toHaveURL(
      new RegExp('/msp-azure-blueprint/' + routeHref(route) + '$'),
    );
    await expect(link).toHaveAttribute('aria-current', 'page');
    await page.reload();
    const title = route.id === 'overview' ? 'Blueprint workspace' : route.label;
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
  }

  expect(requests.size).toBeGreaterThan(1);
  for (const url of requests) {
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:4179\/msp-azure-blueprint\//);
  }
});

test('keyboard users can skip navigation and follow the workflow', async ({
  page,
}) => {
  await page.goto('./');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Open projects' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('main').getByRole('link', { name: /^Current state/ }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Current state', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Blueprint workspace' }),
  ).toBeVisible();
});

test('the example stays usable when IndexedDB is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('Blocked for this test', 'SecurityError');
      },
    });
  });
  await page.goto('./#/target-state');
  await expect(page.getByRole('status')).toContainText(
    'Browser storage is unavailable',
  );
  await page.getByRole('link', { name: 'Continue to architecture' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Architecture' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Continue to gap analysis' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Gap analysis' }),
  ).toBeVisible();
});

test('an unknown route provides a way back', async ({ page }) => {
  await page.goto('./#/unknown');
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Return to overview' }).click();
  await expect(
    page.getByRole('heading', { name: 'Blueprint workspace' }),
  ).toBeVisible();
});

test('workflow navigation works offline once the shell loads', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await expect(
    page.getByRole('heading', { name: 'Blueprint workspace' }),
  ).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Target state' })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Target state' }),
  ).toBeVisible();
});

test('overview and stage pages reflow and pass automated accessibility checks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const route of routes) {
    await page.goto('./' + routeHref(route));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations, route.label).toEqual([]);
  }
});
