import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openFindings(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Gap analysis' })
    .click();
  await page.getByRole('button', { name: 'Findings', exact: true }).click();
}

test('names similar finding actions and moves keyboard focus to a newly saved finding', async ({
  page,
}) => {
  await openFindings(page);
  const candidates = page.getByRole('region', { name: 'Candidate results' });
  const billing = candidates.getByRole('button', {
    name: /^Create finding from Complete current-state coverage · Azure billing and tenant · /,
  });
  const identity = candidates.getByRole('button', {
    name: /^Create finding from Complete current-state coverage · Identity and access management · /,
  });
  const dialog = page.getByRole('dialog', { name: 'Create finding' });
  const title = dialog.getByRole('textbox', { name: 'Finding title' });
  const save = dialog.getByRole('button', { name: 'Save finding' });

  await expect(identity).toBeVisible();
  await billing.press('Enter');
  await expect(title).toBeFocused();
  await title.press('Escape');
  await expect(billing).toBeFocused();

  await billing.press('Enter');
  await title.fill('Confirm fictional billing evidence');
  await save.press('Enter');
  await expect(
    page.getByRole('button', {
      name: 'Edit finding Confirm fictional billing evidence',
    }),
  ).toBeFocused();

  const disposition = page.getByRole('combobox', {
    name: 'Filter by disposition',
  });
  await disposition.selectOption('accepted');
  await identity.press('Enter');
  await title.fill('Confirm fictional identity evidence');
  await save.press('Enter');
  await expect(disposition).toHaveValue('all');
  await expect(
    page.getByRole('button', {
      name: 'Edit finding Confirm fictional identity evidence',
    }),
  ).toBeFocused();
});

test('distinguishes candidate actions when authored gaps share a title', async ({
  page,
}) => {
  await openFindings(page);
  await page.getByRole('button', { name: 'Gaps', exact: true }).click();
  for (const rationale of [
    'Review fictional evidence.',
    'Confirm fictional scope.',
  ]) {
    await page.getByRole('button', { name: 'Add manual gap' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add manual gap' });
    await dialog
      .getByRole('textbox', { name: 'Gap title' })
      .fill('Fictional gap');
    await dialog
      .getByRole('textbox', { name: 'Assessor rationale' })
      .fill(rationale);
    await dialog.getByRole('button', { name: 'Save manual gap' }).click();
    await expect(dialog).toBeHidden();
  }

  await page.getByRole('button', { name: 'Findings', exact: true }).click();
  const actions = page.getByRole('button', {
    name: /^Create finding \(candidate [0-9]+\) from Fictional gap$/,
  });
  await expect(actions).toHaveCount(2);
  const names = await actions.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('aria-label')),
  );
  expect(new Set(names).size).toBe(2);
});

test('triages a gap with evidence and retains the finding when the comparison is removed', async ({
  page,
}) => {
  await openFindings(page);
  await page
    .getByRole('button', {
      name: 'Create finding from Capability falls short of the accepted target',
    })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Create finding' });
  await dialog
    .getByLabel('Finding title')
    .fill('Separate the fictional environments');
  await dialog
    .getByRole('combobox', { name: 'Severity', exact: true })
    .selectOption('high');
  await dialog
    .getByRole('combobox', { name: 'Confidence', exact: true })
    .selectOption('medium');
  await expect(
    dialog.getByRole('checkbox', { name: 'Fictional subscription workshop' }),
  ).toBeChecked();
  await dialog
    .getByRole('combobox', { name: 'Related design exception' })
    .selectOption({ label: 'Temporary shared scope during transition' });
  await dialog
    .getByRole('combobox', { name: 'Disposition', exact: true })
    .selectOption('suppressed');
  const reason = dialog.getByLabel('Disposition rationale');
  await dialog.getByRole('button', { name: 'Save finding' }).click();
  await expect(reason).toBeFocused();
  await reason.fill(
    'Track the transition through the recorded fictional exception.',
  );
  await dialog.getByRole('button', { name: 'Save finding' }).click();

  const finding = page
    .getByRole('region', { name: 'Findings', exact: true })
    .getByRole('listitem')
    .filter({ hasText: 'Separate the fictional environments' });
  await expect(
    finding.getByText('Severity · High · Confidence · Medium'),
  ).toBeVisible();
  await expect(finding.getByText('Suppressed', { exact: true })).toBeVisible();
  await finding.getByText('Source, evidence and impact').click();
  await expect(
    finding.getByText('Fictional subscription workshop', { exact: true }),
  ).toBeVisible();
  await expect(
    finding.getByText(/Temporary shared scope during transition · Proposed/),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Comparisons', exact: true }).click();
  const comparison = page.getByRole('listitem').filter({
    hasText: 'Are production and test workloads separated as intended?',
  });
  await comparison.getByRole('button', { name: /Remove comparison/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Remove comparison' })
    .click();
  await expect(comparison).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Findings', exact: true }).click();
  await expect(finding.getByText('Source result inactive')).toBeVisible();
  await expect(
    finding.getByText(
      'Track the transition through the recorded fictional exception.',
    ),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Filter by disposition' })
    .selectOption('accepted');
  await expect(
    page.getByText('No findings match this disposition.'),
  ).toBeVisible();
});

test('plans evidence and implementation actions with traceable priority and validates dependencies', async ({
  page,
}) => {
  await openFindings(page);
  await page
    .getByRole('button', {
      name: 'Create finding from Capability falls short of the accepted target',
    })
    .click();
  const finding = page.getByRole('dialog', { name: 'Create finding' });
  await finding
    .getByLabel('Finding title')
    .fill('Prepare the fictional workload split');
  await finding
    .getByRole('combobox', { name: 'Severity', exact: true })
    .selectOption('high');
  await finding
    .getByRole('combobox', { name: 'Disposition', exact: true })
    .selectOption('evidence');
  await finding.getByRole('button', { name: 'Save finding' }).click();
  await page.getByRole('link', { name: 'Open remediation backlog' }).click();

  await page.getByRole('button', { name: 'Add action' }).click();
  const action = page.getByRole('dialog', { name: 'Add remediation action' });
  await action
    .getByLabel('Action title')
    .fill('Verify the fictional dependency inventory');
  await action
    .getByLabel('Outcome')
    .fill('Record the shared workload dependencies.');
  await action
    .getByRole('combobox', { name: 'Action type' })
    .selectOption('evidence');
  await action
    .getByRole('checkbox', { name: 'Prepare the fictional workload split' })
    .check();
  await action.getByRole('button', { name: 'Save action' }).click();
  await expect(page.getByText('High priority', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Owner · Unassigned', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add action' }).click();
  await action
    .getByLabel('Action title')
    .fill('Plan the fictional subscription split');
  await action
    .getByLabel('Outcome')
    .fill('Agree separate subscription boundaries.');
  await action
    .getByRole('combobox', { name: 'Priority', exact: true })
    .selectOption('medium');
  await action.getByRole('button', { name: 'Save action' }).click();
  await expect(action.getByLabel('Priority override rationale')).toBeFocused();
  await action
    .getByLabel('Priority override rationale')
    .fill('Schedule the split after dependency discovery.');
  await action
    .getByRole('checkbox', { name: 'Prepare the fictional workload split' })
    .check();
  await action
    .getByRole('checkbox', {
      name: 'Verify the fictional dependency inventory',
    })
    .check();
  await action.getByRole('button', { name: 'Save action' }).click();
  const delivery = page
    .getByRole('listitem')
    .filter({ hasText: 'Plan the fictional subscription split' });
  await expect(
    delivery.getByText('Medium priority', { exact: true }),
  ).toBeVisible();

  await page.reload();
  await delivery.getByText('Priority, links and delivery details').click();
  await expect(
    delivery.getByText('Schedule the split after dependency discovery.'),
  ).toBeVisible();
  await expect(
    delivery.getByText('Verify the fictional dependency inventory', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    delivery.getByText(/High is the highest linked finding severity/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Remove action Verify the fictional dependency inventory',
    }),
  ).toBeDisabled();
  await page
    .getByRole('button', {
      name: 'Edit action Verify the fictional dependency inventory',
    })
    .click();
  const edit = page.getByRole('dialog', { name: 'Edit remediation action' });
  await edit
    .getByRole('checkbox', { name: 'Plan the fictional subscription split' })
    .check();
  await edit.getByRole('button', { name: 'Save action' }).click();
  await expect(edit.getByRole('alert')).toContainText('cannot form a cycle');
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await page
    .getByRole('combobox', { name: 'Filter by action type' })
    .selectOption('evidence');
  await expect(delivery).toHaveCount(0);
  await expect(
    page.getByText('Verify the fictional dependency inventory', {
      exact: true,
    }),
  ).toBeVisible();
});

test('finding triage and remediation reflow and pass accessibility checks on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openFindings(page);
  const checkLayout = async () => {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  };
  await checkLayout();
  await page
    .getByRole('button', {
      name: 'Create finding from Capability falls short of the accepted target',
    })
    .click();
  await checkLayout();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Save finding' })
    .click();
  await page.getByRole('link', { name: 'Open remediation backlog' }).click();
  await page.getByRole('button', { name: 'Add action' }).click();
  await checkLayout();
});
