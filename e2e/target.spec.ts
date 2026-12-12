import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

function section(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name });
}

async function sampleTarget(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  await section(page, 'Target state').click();
}

async function addComponent(
  page: Page,
  kind: string,
  name: string,
  parent?: string,
) {
  await page.getByRole('button', { name: 'Add component' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add target component' });
  await dialog.getByLabel('Component type').selectOption(kind);
  await dialog.getByLabel('Component name').fill(name);
  if (parent)
    await dialog.getByLabel('Parent component').selectOption({ label: parent });
  if (kind === 'subscription')
    await dialog.getByLabel('Subscription purpose').selectOption('workload');
  await dialog.getByRole('button', { name: 'Save component' }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

test('builds and reopens a draft hierarchy, with descendants excluded from parent options', async ({
  page,
  context,
}) => {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Fictional Wrenbrook design');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Target state' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Target hierarchy' }),
  ).toBeVisible();

  await context.setOffline(true);
  await addComponent(page, 'subscription', 'Wrenbrook apps');
  await expect(
    page.getByRole('heading', { name: 'Unplaced components' }),
  ).toBeVisible();
  await addComponent(page, 'tenant', 'Wrenbrook root');
  await addComponent(
    page,
    'managementGroup',
    'Wrenbrook workloads',
    'Wrenbrook root (Tenant root)',
  );
  await addComponent(
    page,
    'managementGroup',
    'Managed apps',
    'Wrenbrook workloads (Management group)',
  );

  await page
    .getByRole('button', { name: 'Edit component Wrenbrook workloads' })
    .click();
  const editor = page.getByRole('dialog', { name: 'Edit target component' });
  await expect(
    editor.getByRole('option', { name: 'Managed apps (Management group)' }),
  ).toHaveCount(0);
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await page
    .getByRole('button', { name: 'Edit component Wrenbrook apps' })
    .click();
  await editor
    .getByLabel('Parent component')
    .selectOption({ label: 'Managed apps (Management group)' });
  await editor.getByRole('button', { name: 'Save component' }).click();
  await expect(
    page.getByText('Subscription · Workload · Under Managed apps'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Unplaced components' }),
  ).toHaveCount(0);

  await context.setOffline(false);
  await page.reload();
  await expect(
    page.getByText('Subscription · Workload · Under Managed apps'),
  ).toBeVisible();
  await section(page, 'Current state').click();
  await expect(page.getByText('0 of 16', { exact: true })).toBeVisible();
});

test('links and supersedes decisions, records exceptions, and preserves them after refresh', async ({
  page,
}) => {
  await sampleTarget(page);
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await page.getByRole('button', { name: 'Add decision' }).click();
  const editor = page.getByRole('dialog', { name: 'Add design decision' });
  const replacement = 'Use a dedicated test subscription with its own owner.';
  await editor.getByLabel('Decision statement').fill(replacement);
  await editor
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('accepted');
  await editor
    .getByLabel('Decision owner')
    .fill('Fictional platform architect');
  await editor.getByLabel('Decision date').fill('2026-12-12');
  await editor
    .getByLabel('Rationale')
    .fill('Separate delivery ownership for test.');
  await editor
    .getByLabel('Alternatives considered')
    .fill('Share the production subscription.');
  await editor
    .getByLabel('Trade-offs')
    .fill('An extra subscription needs a support owner.');
  await editor
    .getByRole('checkbox', {
      name: 'Separate production and test workloads into different subscriptions.',
    })
    .check();
  await editor
    .getByRole('checkbox', { name: 'Test workloads', exact: true })
    .check();
  await editor.getByRole('button', { name: 'Save decision' }).click();
  await expect(page.getByText(replacement, { exact: true })).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Supersede decision Place production and test workloads in separate subscriptions.',
    })
    .click();
  await page
    .getByLabel('Replacement decision')
    .selectOption({ label: replacement });
  await page
    .getByRole('button', { name: 'Keep history and supersede' })
    .click();
  await expect(page.getByText('Replaced by ' + replacement)).toBeVisible();
  await expect(page.getByText('Superseded', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Exceptions', exact: true }).click();
  await page.getByRole('button', { name: 'Add exception' }).click();
  const exception = page.getByRole('dialog', { name: 'Add design exception' });
  await exception
    .getByLabel('Exception title')
    .fill('Fictional delayed test cutover');
  await exception
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('approved');
  await exception
    .getByLabel('Related decision')
    .selectOption({ label: replacement + ' (Accepted)' });
  await exception
    .getByRole('checkbox', { name: 'Test workloads', exact: true })
    .check();
  await exception
    .getByLabel('Exception rationale')
    .fill('Test cutover needs a planned maintenance window.');
  await exception
    .getByLabel('Residual risk')
    .fill(
      'Shared resources are exposed to test changes during the transition.',
    );
  await exception.getByLabel('Approver').fill('Fictional risk owner');
  await exception.getByLabel('Approval date').fill('2026-12-12');
  await exception.getByLabel('Review date').fill('2026-12-11');
  await exception.getByRole('button', { name: 'Save exception' }).click();
  await expect(exception.getByRole('alert')).toContainText(
    'on or after the approval date',
  );
  await exception.getByLabel('Review date').fill('2027-01-07');
  await exception.getByRole('button', { name: 'Save exception' }).click();
  await expect(
    page.getByText('Fictional delayed test cutover', { exact: true }),
  ).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Exceptions', exact: true }).click();
  const entry = page
    .getByRole('listitem')
    .filter({ hasText: 'Fictional delayed test cutover' });
  await entry.getByText('Exception details').click();
  await expect(entry.getByText(replacement, { exact: true })).toBeVisible();
  await expect(
    entry.getByText('Review on 2027-01-07 · Fictional risk owner'),
  ).toBeVisible();
  await expect(
    entry.getByText(
      'Shared resources are exposed to test changes during the transition.',
    ),
  ).toBeVisible();
});

test('target-state views reflow and pass accessibility checks at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await sampleTarget(page);
  for (const view of ['Hierarchy', 'Decisions', 'Exceptions']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations, view).toEqual([]);
  }
});
