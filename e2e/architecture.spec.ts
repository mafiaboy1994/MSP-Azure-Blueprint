import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openArchitecture(page: Page, sample: boolean) {
  await page.goto('./#/projects');
  if (sample) {
    await page.getByRole('button', { name: 'Open fictional example' }).click();
    await page.getByRole('button', { name: 'Create example project' }).click();
  } else {
    await page.getByRole('button', { name: 'New project' }).click();
    await page.getByLabel('Project name').fill('Fictional Brambleford estate');
    await page.getByRole('button', { name: 'Create project' }).click();
  }
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Architecture', exact: true })
    .click();
}

test('records, validates, and reopens current components separately from the target', async ({
  page,
}) => {
  await openArchitecture(page, false);
  await page.getByRole('button', { name: 'Add current component' }).click();
  const editor = page.getByRole('dialog', { name: 'Add current component' });
  await editor.getByLabel('Component name').fill('Brambleford tenant');
  await editor
    .getByRole('combobox', { name: 'Observation status' })
    .selectOption('reported');
  await editor.getByRole('button', { name: 'Save component' }).click();
  const current = page.getByRole('region', {
    name: 'Current-state architecture',
  });
  await expect(
    current.getByText('Brambleford tenant', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add current component' }).click();
  await editor.getByLabel('Component type').selectOption('subscription');
  await editor.getByLabel('Component name').fill('Brambleford applications');
  await expect(editor.getByLabel('Parent component')).toHaveValue('');
  await editor
    .getByRole('combobox', { name: 'Observation status' })
    .selectOption('observed');
  await editor.getByRole('button', { name: 'Save component' }).click();
  await expect(editor.getByRole('alert')).toContainText(
    'need a linked evidence reference',
  );
  await editor
    .getByRole('combobox', { name: 'Observation status' })
    .selectOption('reported');
  await editor.getByRole('button', { name: 'Save component' }).click();
  await expect(
    current.getByText('Parent · Parent unknown', { exact: true }),
  ).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const row = current.getByRole('row', { name: /Brambleford applications/ });
  await expect(row.getByRole('cell', { name: 'Parent unknown' })).toBeVisible();
  await expect(row.getByRole('cell', { name: 'Reported' })).toBeVisible();

  const sections = page.getByRole('navigation', { name: 'Project sections' });
  await sections.getByRole('link', { name: 'Current state' }).click();
  await page.getByRole('button', { name: 'Add evidence' }).click();
  await page.getByLabel('Evidence title').fill('Fictional inventory notes');
  await page.getByLabel('Evidence type').selectOption('workshop');
  await page
    .getByLabel('Source', { exact: true })
    .fill('Workshop summary reference');
  await page.getByRole('button', { name: 'Save evidence' }).click();
  await expect(
    page.getByText('Fictional inventory notes', { exact: true }),
  ).toBeVisible();

  await sections
    .getByRole('link', { name: 'Architecture', exact: true })
    .click();
  await page.getByText('Edit recorded components (2)').click();
  await page
    .getByRole('button', {
      name: 'Edit current component Brambleford applications',
    })
    .click();
  const edit = page.getByRole('dialog', { name: 'Edit current component' });
  await edit
    .getByLabel('Parent component')
    .selectOption({ label: 'Brambleford tenant (Tenant root)' });
  await edit
    .getByRole('combobox', { name: 'Observation status' })
    .selectOption('documented');
  await edit
    .getByRole('checkbox', { name: 'Fictional inventory notes' })
    .check();
  await edit.getByRole('button', { name: 'Save component' }).click();
  await expect(
    current.getByText('Evidence · Fictional inventory notes', { exact: true }),
  ).toBeVisible();
  await expect(
    current.getByText('Parent · Brambleford tenant', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Target', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Target-state architecture' })
      .getByText('No target components recorded yet.'),
  ).toBeVisible();
});

test('prints full branches and updates change labels from saved mappings', async ({
  page,
}) => {
  await openArchitecture(page, true);
  const current = page.getByRole('region', {
    name: 'Current-state architecture',
  });
  const branch = current.getByRole('button', {
    name: 'Collapse Northwind tenant root',
  });
  await branch.focus();
  await branch.press('Enter');
  await expect(
    current.getByRole('button', { name: 'Expand Northwind tenant root' }),
  ).toBeFocused();
  await expect(
    current.getByText('Shared orders and test', { exact: true }),
  ).toHaveCount(0);
  await expect(
    current.getByText('Partner handoff', { exact: true }),
  ).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  const print = page.getByRole('region', { name: 'Printable architecture' });
  await expect(
    print.getByText('Shared orders and test', { exact: true }),
  ).toBeVisible();
  await expect(
    print.getByText('Partner handoff', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print view' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  await page.getByRole('button', { name: 'Changes', exact: true }).click();
  const changes = page.getByRole('region', { name: 'Architecture changes' });
  for (const label of [
    'Planned move',
    'Planned addition',
    'Planned retirement',
  ]) {
    await expect(changes.getByText(label, { exact: true })).toBeVisible();
  }
  const logging = changes
    .getByRole('listitem')
    .filter({ hasText: 'Central logging' });
  await expect(
    logging.getByText('Mapping needed', { exact: true }),
  ).toBeVisible();
  const move = changes
    .getByRole('listitem')
    .filter({ hasText: 'Planned move' });
  await expect(move.getByText('Reported', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Add mapping' }).click();
  const mapping = page.getByRole('dialog', {
    name: 'Add architecture mapping',
  });
  await mapping.getByLabel('Mapping type').selectOption('add');
  await mapping
    .getByLabel('Target component')
    .selectOption({ label: 'Central logging (Shared platform capability)' });
  await mapping
    .getByLabel('Mapping note (optional)')
    .fill('Include platform logging from the first phase.');
  await mapping.getByRole('button', { name: 'Save mapping' }).click();
  await expect(
    logging.getByText('Planned addition', { exact: true }),
  ).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Changes', exact: true }).click();
  await expect(
    logging.getByText('Include platform logging from the first phase.'),
  ).toBeVisible();

  const sections = page.getByRole('navigation', { name: 'Project sections' });
  await sections.getByRole('link', { name: 'Target state' }).click();
  await expect(
    page.getByRole('button', { name: 'Remove component Central logging' }),
  ).toBeDisabled();
});

test('architecture diagrams and tables reflow and pass accessibility checks at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openArchitecture(page, true);
  for (const view of ['Current', 'Target', 'Changes']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    for (const format of ['Diagram', 'Table']) {
      await page.getByRole('button', { name: format, exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(result.violations, view + ' ' + format).toEqual([]);
    }
  }
});
