import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openAnalysis(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Gap analysis' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Gap analysis', level: 1 }),
  ).toBeVisible();
}

test('derived gaps explain their inputs and retain manual work after re-evaluation', async ({
  page,
  context,
}) => {
  await openAnalysis(page);
  const implementation = page
    .getByRole('listitem')
    .filter({ has: page.getByText('Implementation gap', { exact: true }) });
  await expect(
    implementation.getByText('Not implemented', { exact: true }),
  ).toBeVisible();
  await expect(
    implementation.getByText('Implemented', { exact: true }),
  ).toBeVisible();
  await implementation.getByText('Comparison details', { exact: true }).click();
  await expect(
    implementation.getByRole('link', {
      name: 'Fictional subscription workshop',
    }),
  ).toBeVisible();
  await expect(page.getByText('Evidence gap', { exact: true })).toBeVisible();
  await expect(page.getByText('Decision gap', { exact: true })).toBeVisible();

  await context.setOffline(true);
  await implementation.getByRole('button', { name: 'Review result' }).click();
  const review = page.getByRole('dialog', { name: 'Review analysis result' });
  await review
    .getByRole('combobox', { name: 'Disposition' })
    .selectOption('deferred');
  await review
    .getByLabel('Assessor note')
    .fill('Discuss this at the fictional workshop.');
  await review.getByRole('button', { name: 'Save review' }).click();
  await expect(implementation.getByText('Review · Deferred')).toBeVisible();

  await page.getByRole('button', { name: 'Add manual gap' }).click();
  const manual = page.getByRole('dialog', { name: 'Add manual gap' });
  await manual
    .getByLabel('Gap title')
    .fill('Confirm the fictional transition owner');
  await manual.getByLabel('Current value').fill('Unassigned');
  await manual.getByLabel('Target value').fill('Workload team');
  await manual
    .getByLabel('Assessor rationale')
    .fill('The current owner needs to agree the handover.');
  await manual.getByRole('button', { name: 'Save manual gap' }).click();
  await expect(
    page.getByText('Confirm the fictional transition owner'),
  ).toBeVisible();

  await page.getByLabel('Evaluation date').fill('2027-01-10');
  await page.getByRole('button', { name: 'Save evaluation date' }).click();
  await expect(
    page.getByText('Analysis saved.', { exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByLabel('Evaluation date')).toHaveValue('2027-01-10');
  await expect(
    implementation.getByText('Discuss this at the fictional workshop.'),
  ).toBeVisible();
  await expect(
    page.getByText('Confirm the fictional transition owner'),
  ).toBeVisible();
});

test('compares explicit configuration values and shows source-backed rules', async ({
  page,
}) => {
  await openAnalysis(page);
  await page.getByRole('button', { name: 'Comparisons', exact: true }).click();
  await page.getByRole('button', { name: 'Add comparison' }).click();
  const editor = page.getByRole('dialog', { name: 'Add comparison' });
  await editor
    .getByRole('combobox', { name: 'Current-state question' })
    .selectOption({
      label: 'Are production and test workloads separated as intended?',
    });
  await editor.getByRole('combobox', { name: 'Target decision' }).selectOption({
    label:
      'Place production and test workloads in separate subscriptions. (Accepted)',
  });
  await editor
    .getByRole('combobox', { name: 'Comparison method' })
    .selectOption('configuration');
  await editor
    .getByLabel('Current configuration value')
    .fill('One shared subscription');
  await editor
    .getByLabel('Target configuration value')
    .fill('Separate production and test subscriptions');
  await editor.getByRole('button', { name: 'Save comparison' }).click();
  await page.getByRole('button', { name: 'Gaps', exact: true }).click();
  const configuration = page
    .getByRole('listitem')
    .filter({ has: page.getByText('Configuration gap', { exact: true }) });
  await expect(
    configuration.getByText('One shared subscription', { exact: true }),
  ).toBeVisible();
  await expect(
    configuration.getByText('Separate production and test subscriptions', {
      exact: true,
    }),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Validation rules', exact: true })
    .click();
  await page.getByRole('checkbox', { name: 'Show clear checks' }).check();
  const depth = page
    .getByRole('listitem')
    .filter({
      has: page.getByText('Azure platform constraint', { exact: true }),
    })
    .first();
  await depth.getByText('Rule details', { exact: true }).click();
  const source = depth.getByRole('link', {
    name: 'Microsoft Learn: Azure management groups',
  });
  await expect(source).toHaveAttribute(
    'href',
    /learn.microsoft.com.*management-groups/,
  );
  await expect(
    depth.getByText('6 management-group levels', { exact: true }),
  ).toBeVisible();
});

test('analysis views reflow and pass automated accessibility checks on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openAnalysis(page);
  for (const name of ['Gaps', 'Validation rules', 'Comparisons']) {
    await page.getByRole('button', { name, exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations, name).toEqual([]);
  }
});
