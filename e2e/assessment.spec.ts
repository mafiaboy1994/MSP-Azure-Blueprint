import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import legacy from './fixtures/wp02-project.json' with { type: 'json' };

function section(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name });
}

async function createAssessmentProject(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Fictional Ashwick assessment');
  await page.getByRole('button', { name: 'Create project' }).click();
  await section(page, 'Engagement').click();
}

test('records engagement context and persists a partial current-state assessment', async ({
  page,
  context,
}) => {
  await createAssessmentProject(page);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Edit purpose' }).click();
  await page
    .getByLabel('Purpose', { exact: true })
    .fill('Prepare for a second application team.');
  await page.getByRole('button', { name: 'Save purpose' }).click();
  await expect(
    page.getByText('Prepare for a second application team.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add requirement' }).click();
  await page
    .getByLabel('Requirement statement')
    .fill('The test environment must have its own subscription.');
  await page
    .getByLabel('Source', { exact: true })
    .fill('Fictional discovery workshop');
  await page
    .getByLabel('Acceptance measure (optional)')
    .fill('The owner approves a separate subscription.');
  await page.getByRole('button', { name: 'Save requirement' }).click();
  await expect(
    page.getByText('The test environment must have its own subscription.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add scope item' }).click();
  await page.getByLabel('Scope category').selectOption('exclusion');
  await page
    .getByLabel('Scope statement')
    .fill('Application backup schedules are outside this review.');
  await page.getByRole('button', { name: 'Save scope item' }).click();
  await expect(
    page.getByText('Application backup schedules are outside this review.'),
  ).toBeVisible();

  await section(page, 'Current state').click();
  await page.getByRole('button', { name: 'Add evidence' }).click();
  await page.getByLabel('Evidence title').fill('Fictional workshop notes');
  await page.getByLabel('Evidence type').selectOption('workshop');
  await page
    .getByLabel('Source', { exact: true })
    .fill('Workshop summary reference');
  await page.getByLabel('Source date (optional)').fill('2026-12-11');
  await page.getByRole('button', { name: 'Save evidence' }).click();
  await expect(page.getByText('Workshop summary reference')).toBeVisible();

  await page.getByLabel('Design area').selectOption('management');
  await page
    .getByRole('button', { name: /Record answer.*logging and alerting/ })
    .click();
  await page.getByLabel('Assessment state').selectOption('unknown');
  await page.getByLabel('Evidence strength').selectOption('reported');
  await page.getByLabel('Confidence').selectOption('low');
  await page
    .getByLabel('Assessment note (optional)')
    .fill('Confirm log retention with the platform team.');
  await page.getByLabel('Review status').selectOption('reviewed');
  await page
    .getByRole('checkbox', { name: 'Fictional workshop notes' })
    .check();
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(
    page.getByRole('button', {
      name: 'Remove evidence Fictional workshop notes',
    }),
  ).toBeDisabled();
  await expect(
    page.getByText('Reported evidence · Low confidence · Reviewed'),
  ).toBeVisible();

  await page
    .getByRole('button', { name: /Record answer.*backup and recovery/ })
    .click();
  await page.getByLabel('Assessment state').selectOption('notApplicable');
  const rationale = page.getByLabel('Why is this not applicable?');
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(rationale).toBeFocused();
  await expect(page.getByRole('dialog')).toBeVisible();
  await rationale.fill(
    'Application backup schedules are covered in a separate engagement.',
  );
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByText('1 of 15', { exact: true })).toBeVisible();

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText('1 of 15', { exact: true })).toBeVisible();
  await page.getByLabel('Design area').selectOption('management');
  await expect(
    page.getByText('Confirm log retention with the platform team.'),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Application backup schedules are covered in a separate engagement.',
    ),
  ).toBeVisible();
  await expect(
    page.getByText('Linked to 1 answer. Unlink before removing.'),
  ).toBeVisible();
  await section(page, 'Engagement').click();
  await expect(
    page.getByText('The test environment must have its own subscription.'),
  ).toBeVisible();
});

test('opens migrated WP02 records in place and imports the same file as a copy', async ({
  page,
}) => {
  await page.goto('./');
  await page.evaluate(
    (project) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('msp-azure-blueprint', 1);
        open.onupgradeneeded = () => {
          open.result.createObjectStore('projects', {
            keyPath: 'project.metadata.id',
          });
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const transaction = db.transaction('projects', 'readwrite');
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
          transaction.onabort = () => {
            db.close();
            reject(transaction.error);
          };
          transaction.objectStore('projects').add({ project, revision: 1 });
        };
      }),
    legacy,
  );

  await page.goto('./#/projects/' + legacy.metadata.id);
  await expect(
    page.getByRole('heading', { name: legacy.metadata.name }),
  ).toBeVisible();
  await expect(page.getByText('v1alpha7', { exact: true })).toBeVisible();
  await section(page, 'Engagement').click();
  await page.getByRole('button', { name: 'Edit purpose' }).click();
  await page
    .getByLabel('Purpose', { exact: true })
    .fill('Continue the existing engagement.');
  await page.getByRole('button', { name: 'Save purpose' }).click();
  await expect(
    page.getByText('Continue the existing engagement.'),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText('Continue the existing engagement.'),
  ).toBeVisible();

  await section(page, 'Reports and exports').click();
  const migratedReport = page.getByRole('article', {
    name: legacy.metadata.name,
  });
  await expect(
    migratedReport.getByText('0.1.0-alpha.4', { exact: true }),
  ).toBeVisible();
  await expect(
    migratedReport.getByText('0.1.0-alpha.1', { exact: true }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByLabel('Project file').setInputFiles({
    name: 'wp02-project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await page.getByRole('button', { name: 'Review import' }).click();
  await expect(
    page.getByRole('dialog').getByText(/Original file format v1alpha1/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Import as new project' }).click();
  await expect(
    page.getByRole('heading', { name: legacy.metadata.name }),
  ).toBeVisible();
  expect(page.url()).not.toContain(legacy.metadata.id);
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(
    page.getByRole('link', { name: legacy.metadata.name, exact: true }),
  ).toHaveCount(2);
});

test('the fictional project shows example evidence and accessible coverage at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  await section(page, 'Current state').click();
  await expect(page.getByText('3 of 15', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Fictional subscription workshop', { exact: true }),
  ).toBeVisible();
  await page.getByText('Coverage by design area', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Resource organisation', exact: true })
    .click();
  await expect(
    page.getByText('Production and test use the same subscription today.'),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
});
