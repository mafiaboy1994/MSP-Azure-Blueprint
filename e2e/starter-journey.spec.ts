import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function createProject(page: Page, profile: string, name: string) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByRole('radio', { name: profile, exact: true }).check();
  await dialog.getByLabel('Project name').fill(name);
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  return page.getByRole('navigation', { name: 'Project sections' });
}

test('opens blank and greenfield projects with distinct first steps', async ({
  page,
}) => {
  await createProject(page, 'Blank project', 'Blank fictional Alderbank');
  await expect(
    page.getByRole('link', { name: 'Open engagement' }),
  ).toBeVisible();
  const sections = await createProject(
    page,
    'Greenfield design',
    'Alderbank design',
  );
  await page.getByRole('link', { name: 'Open target state' }).click();
  await expect(
    page.getByText('Alderbank first workload', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await expect(
    page.getByText(
      'Place the first application in a dedicated workload subscription.',
    ),
  ).toBeVisible();
  await sections.getByRole('link', { name: 'Architecture' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Current-state architecture' })
      .getByText('No current components recorded yet.'),
  ).toBeVisible();
  await sections.getByRole('link', { name: 'Current state' }).click();
  await expect(page.getByText('No evidence recorded yet.')).toBeVisible();
});

test('takes the fictional brownfield project from onboarding through findings and handover', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      document.documentElement.dataset.cspViolation = event.violatedDirective;
    });
  });
  const sections = await createProject(
    page,
    'Brownfield assessment',
    'Fictional Northwind rehearsal',
  );
  await expect(
    page.locator('meta[http-equiv="Content-Security-Policy"]'),
  ).toHaveAttribute('content', /default-src 'none'.*script-src 'self'/);
  await expect(
    page.getByRole('link', { name: 'Open gap analysis' }),
  ).toBeVisible();
  await context.setOffline(true);
  await sections.getByRole('link', { name: 'Engagement', exact: true }).click();
  await expect(
    page.getByText(
      'Separate production and test workloads into different subscriptions.',
      { exact: true },
    ),
  ).toBeVisible();
  await sections
    .getByRole('link', { name: 'Current state', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Evidence register' })
      .getByText('Fictional subscription workshop', { exact: true }),
  ).toBeVisible();
  await sections
    .getByRole('link', { name: 'Target state', exact: true })
    .click();
  await expect(
    page.getByText('Production workloads', { exact: true }),
  ).toBeVisible();
  await sections
    .getByRole('link', { name: 'Architecture', exact: true })
    .click();
  await page.getByRole('button', { name: 'Changes', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Architecture changes' })
      .getByText('Planned move', { exact: true }),
  ).toBeVisible();
  await sections
    .getByRole('link', { name: 'Gap analysis', exact: true })
    .click();
  await page.getByRole('button', { name: 'Findings', exact: true }).click();
  await page
    .getByRole('button', {
      name: 'Create finding from Capability falls short of the accepted target',
    })
    .click();
  const finding = page.getByRole('dialog', { name: 'Create finding' });
  await finding
    .getByLabel('Finding title')
    .fill('Fictional environment separation');
  await finding
    .getByRole('combobox', { name: 'Severity', exact: true })
    .selectOption('high');
  await finding
    .getByRole('combobox', { name: 'Disposition', exact: true })
    .selectOption('accepted');
  await finding.getByRole('button', { name: 'Save finding' }).click();
  await expect(
    page.getByRole('button', {
      name: 'Edit finding Fictional environment separation',
    }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Open remediation backlog' }).click();
  await page.getByRole('button', { name: 'Add action' }).click();
  const action = page.getByRole('dialog', { name: 'Add remediation action' });
  await action
    .getByLabel('Action title')
    .fill('Plan the fictional subscription split');
  await action
    .getByLabel('Outcome')
    .fill('Agree separate subscription boundaries.');
  await action
    .getByRole('checkbox', { name: 'Fictional environment separation' })
    .check();
  await action.getByRole('button', { name: 'Save action' }).click();
  await expect(page.getByText('High priority', { exact: true })).toBeVisible();

  await sections.getByRole('link', { name: 'Reports and exports' }).click();
  const report = page.getByRole('article', {
    name: 'Fictional Northwind rehearsal',
  });
  await expect(
    report
      .getByText('Plan the fictional subscription split', { exact: true })
      .first(),
  ).toBeVisible();
  await expect(report.getByText(/Project revision 3/)).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect(
    await page.evaluate(() => document.documentElement.dataset.cspViolation),
  ).toBeUndefined();

  for (const [button, field] of [
    ['Download remediation CSV', '"Plan the fictional subscription split"'],
    [
      'Download decision register CSV',
      '"Place production and test workloads in separate subscriptions."',
    ],
  ] as const) {
    const pendingCsv = page.waitForEvent('download');
    await page.getByRole('button', { name: button, exact: true }).click();
    const csv = await pendingCsv;
    expect(await readFile(await csv.path(), 'utf8')).toContain(field);
  }

  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project JSON' }).click();
  const file = await pending;
  const bytes = await readFile(await file.path());
  const sourceUrl = page.url();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByLabel('Project file').setInputFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/json',
    buffer: bytes,
  });
  await page.getByRole('button', { name: 'Review import' }).click();
  await page.getByRole('button', { name: 'Import as new project' }).click();
  await expect(
    page.getByRole('heading', {
      name: 'Fictional Northwind rehearsal',
      level: 1,
    }),
  ).toBeVisible();
  expect(new URL(page.url()).hash).not.toBe(
    new URL(sourceUrl).hash.replace(/\/reports$/, ''),
  );
  await expect(
    page.getByRole('link', { name: 'Open reports and exports' }),
  ).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'Open reports and exports' }),
  ).toBeVisible();
});
