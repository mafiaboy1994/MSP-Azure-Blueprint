import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function createProject(page: Page, name: string) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Project name').fill(name);
  await dialog
    .getByLabel('Customer alias (optional)')
    .fill('Fictional Thistlewick');
  await dialog
    .getByLabel('Description (optional)')
    .fill('Review before adding a fictional workload.');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true }),
  ).toBeVisible();
}

test('a saved project can reopen, export and import as a separate project', async ({
  page,
  context,
}) => {
  const name = 'Thistlewick platform review';
  await createProject(page, name);
  const originalUrl = page.url();

  await page.reload();
  await expect(
    page.getByText('Review before adding a fictional workload.'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(originalUrl);

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const exporting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const download = await exporting;
  const path = await download.path();
  const bytes = await readFile(path);
  expect(JSON.parse(bytes.toString())).toMatchObject({
    schemaVersion: 'v1alpha6',
    metadata: { name, customerAlias: 'Fictional Thistlewick' },
  });

  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByLabel('Project file').setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: bytes,
  });
  await page.getByRole('button', { name: 'Review import' }).click();
  const preview = page.getByRole('dialog', { name: 'Review project import' });
  await expect(preview.getByText(name, { exact: true })).toBeVisible();
  await preview.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('link', { name, exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Review import' }).click();
  await preview.getByRole('button', { name: 'Import as new project' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true }),
  ).toBeVisible();
  expect(page.url()).not.toBe(originalUrl);
  await expect(
    page.getByText('Review before adding a fictional workload.'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.getByRole('link', { name, exact: true })).toHaveCount(2);
});

test('duplicate, edit, archive, restore and confirm permanent deletion', async ({
  page,
}) => {
  const name = 'Brookwing landing-zone review';
  await createProject(page, name);
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(
    page.getByRole('heading', {
      name: name + ' (copy)',
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Edit details' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit project details' });
  await edit.getByLabel('Project name').fill('Brookwing delivery plan');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    page.getByRole('heading', { name: 'Brookwing delivery plan' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Archive project' }).click();
  await expect(
    page.getByText('Project archived.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(
    page.getByRole('heading', { name: 'Archived projects' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Brookwing delivery plan' }).click();
  await page.getByRole('button', { name: 'Restore project' }).click();
  await expect(
    page.getByText('Project restored.', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Delete project' }).click();
  const confirmation = page.getByRole('dialog', {
    name: 'Permanently delete project?',
  });
  await expect(
    confirmation.getByRole('button', { name: 'Cancel' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Delete project' }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await confirmation
    .getByRole('button', { name: 'Delete permanently' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Projects', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Brookwing delivery plan' }),
  ).toHaveCount(0);
});

test('invalid and unsupported imports leave existing projects intact', async ({
  page,
}) => {
  await createProject(page, 'Fictional already-saved project');
  await page.getByRole('link', { name: 'All projects' }).click();
  for (const [content, message] of [
    ['{', 'not valid JSON'],
    ['{"schemaVersion":"v9"}', 'unsupported schema version'],
    [
      '{"schemaVersion":"v1alpha1","metadata":{"__proto__":{"fixture":true}}}',
      'unsupported property',
    ],
  ]) {
    await page.getByLabel('Project file').setInputFiles({
      name: 'untrusted-fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(content ?? ''),
    });
    await page.getByRole('button', { name: 'Review import' }).click();
    await expect(page.getByRole('alert')).toContainText(message ?? '');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'Fictional already-saved project' }),
  ).toBeVisible();
});

test('a stale editor cannot overwrite a newer project revision', async ({
  page,
  context,
}) => {
  await createProject(page, 'Fictional multi-tab project');
  const url = page.url();
  const second = await context.newPage();
  await second.goto(url);
  await second.getByRole('button', { name: 'Edit details' }).click();
  await second.getByLabel('Project name').fill('Saved in the second tab');
  await second.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    second.getByRole('heading', { name: 'Saved in the second tab' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Edit details' }).click();
  await page.getByLabel('Project name').fill('Unsaved stale name');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('changed in another tab');
  await expect(page.getByLabel('Project name')).toHaveValue(
    'Unsaved stale name',
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Saved in the second tab' }),
  ).toBeVisible();
});

test('the dashboard explains unavailable storage and the app can still navigate', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('Blocked for this test', 'SecurityError');
      },
    });
  });
  await page.goto('./#/projects');
  await expect(page.getByRole('alert')).toContainText(
    'Projects could not be opened',
  );
  await expect(
    page.getByRole('button', { name: 'New project' }),
  ).toBeDisabled();
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Current state' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Current state', level: 1 }),
  ).toBeVisible();
});

test('the project details and confirmation dialog reflow and pass accessibility checks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await createProject(page, 'Fictional narrow layout');
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
});
