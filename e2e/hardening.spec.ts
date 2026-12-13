import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import legacy from './fixtures/wp02-project.json' with { type: 'json' };

async function createBlank(page: Page, name: string) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Project name').fill(name);
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

test('rejects unsafe and oversized imports before preview or persistence', async ({
  page,
}) => {
  await createBlank(page, 'Fictional project to keep');
  await page.getByRole('link', { name: 'All projects' }).click();
  const fixtures = [
    {
      buffer: Buffer.from(
        JSON.stringify({
          ...legacy,
          metadata: {
            ...legacy.metadata,
            description: '<em>Fictional markup fixture</em>',
          },
        }),
      ),
      message: 'Project text must be plain text',
    },
    {
      buffer: Buffer.from(
        '{"schemaVersion":"v1alpha1","metadata":{"__proto__":{"fixture":true}}}',
      ),
      message: 'unsupported property name',
    },
    { buffer: Buffer.alloc(1024 * 1024 + 1, ' '), message: '1 MiB or less' },
  ];

  for (const { buffer, message } of fixtures) {
    await page.getByLabel('Project file').setInputFiles({
      name: 'fixture.json',
      mimeType: 'application/json',
      buffer,
    });
    await page.getByRole('button', { name: 'Review import' }).click();
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'Fictional project to keep' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: legacy.metadata.name, exact: true }),
  ).toHaveCount(0);
});

test('keeps the last saved project intact when storage refuses a write', async ({
  page,
}) => {
  await createBlank(page, 'Fictional saved version');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Fictional full quota', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Edit details' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit project details' });
  await edit.getByLabel('Project name').fill('Fictional unsaved name');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit.getByRole('alert')).toContainText('storage quota is full');
  await expect(edit.getByLabel('Project name')).toHaveValue(
    'Fictional unsaved name',
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Fictional saved version', level: 1 }),
  ).toBeVisible();
});

test('isolates unreadable local records from the project list', async ({
  page,
}) => {
  await createBlank(page, 'Fictional readable project');
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('msp-azure-blueprint', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('projects', 'readwrite');
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onabort = () => {
          db.close();
          reject(transaction.error);
        };
        transaction.objectStore('projects').add({
          project: {
            metadata: {
              id: crypto.randomUUID(),
              name: 'Fictional unreadable record',
            },
          },
          revision: 1,
        });
      };
    });
  });
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.getByText(/Unreadable local projects · 1/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'New project' })).toBeEnabled();
  await page.getByRole('link', { name: 'Fictional readable project' }).click();
  await expect(
    page.getByRole('heading', { name: 'Fictional readable project', level: 1 }),
  ).toBeVisible();
});

test('offers a keyboard-accessible starter picker and privacy notice at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./#/projects');
  const trigger = page.getByRole('button', { name: 'New project' });
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await expect(
    dialog.getByRole('radio', { name: 'Blank project' }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    dialog.getByRole('radio', { name: 'Greenfield design' }),
  ).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Privacy and security' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Privacy and security', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Repository security information' }),
  ).toBeVisible();
});
