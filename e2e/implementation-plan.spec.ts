import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import northwind from '../docs/fixtures/northwind-implementation-plan.v1.json' with { type: 'json' };

const production = 'Create the production workloads management group';
const move = 'Move the shared subscription';
const shared = 'Create the shared operations management group';
const prerequisite = 'Confirm the subscription move window';
const moveDecision =
  'Place the shared subscription under the production workloads management group after review.';
const sharedDecision =
  'Record the owner of the proposed shared operations group.';

async function openNorthwind(
  page: Page,
  project = northwind.savedProject.project,
) {
  await page.goto('./#/projects');
  await page.getByLabel('Project file').setInputFiles({
    name: 'northwind-implementation-plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.getByRole('button', { name: 'Review import' }).click();
  await page.getByRole('button', { name: 'Import as new project' }).click();
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Reports and exports', exact: true })
    .click();
  const open = page
    .getByRole('region', { name: 'Implementation plan', exact: true })
    .getByRole('button', { name: 'Create implementation plan' });
  await expect(open).toBeVisible();
  return open;
}

function dialogFor(page: Page) {
  return page.getByRole('dialog', { name: 'Draft implementation plan' });
}

async function selectAction(
  dialog: Locator,
  title: string,
  target: string,
  decision: string,
  operation: 'manual' | 'createManagementGroup',
) {
  await dialog.getByRole('checkbox', { name: title, exact: true }).check();
  const configuration = dialog.getByRole('group', { name: title, exact: true });
  await configuration
    .getByLabel('Target component')
    .selectOption({ label: target });
  await configuration
    .getByLabel('Design decision')
    .selectOption({ label: decision });
  await configuration.getByLabel('Delivery operation').selectOption(operation);
}

async function selectNorthwind(dialog: Locator) {
  await selectAction(
    dialog,
    move,
    'Shared orders and test · Subscription',
    moveDecision + ' · Proposed',
    'manual',
  );
  await selectAction(
    dialog,
    shared,
    'Shared operations group · Management group',
    sharedDecision + ' · Accepted',
    'createManagementGroup',
  );
  await selectAction(
    dialog,
    production,
    'Production workloads group · Management group',
    'Create a production workloads management group in the target Northwind hierarchy. · Accepted',
    'createManagementGroup',
  );
}

async function download(page: Page, button: Locator) {
  const event = page.waitForEvent('download');
  await button.click();
  const file = await event;
  return {
    name: file.suggestedFilename(),
    contents: await readFile(await file.path(), 'utf8'),
  };
}

test('previews Northwind blockers and downloads both files from the revision pinned when the plan opened', async ({
  page,
  context,
}) => {
  const launcher = await openNorthwind(page);
  const reportControls = page.getByRole('region', {
    name: 'Share this revision',
    exact: true,
  });
  await expect(
    reportControls.getByRole('button', { name: 'Create implementation plan' }),
  ).toHaveCount(0);
  await expect(
    reportControls.getByText('Saved revision 1', { exact: true }),
  ).toBeVisible();
  const editor = await context.newPage();
  await editor.goto(page.url());
  await editor
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Remediation', exact: true })
    .click();
  await launcher.click();
  const dialog = dialogFor(page);
  await expect(
    dialog.getByText('Saved revision 1.', { exact: false }),
  ).toBeVisible();
  await selectNorthwind(dialog);

  await editor
    .getByRole('button', { name: 'Edit action ' + production, exact: true })
    .click();
  const edit = editor.getByRole('dialog', { name: 'Edit remediation action' });
  await edit
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('blocked');
  await edit.getByRole('button', { name: 'Save action' }).click();
  await expect(
    editor.getByText('Remediation backlog saved.', { exact: true }),
  ).toBeVisible();
  await editor.close();

  await context.setOffline(true);
  await dialog.getByRole('button', { name: 'Generate previews' }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Preview and download' }),
  ).toBeFocused();
  const markdown = dialog.getByRole('region', {
    name: 'Markdown handover source',
    exact: true,
  });
  await expect(markdown).toContainText('**Saved revision** 1');
  const previewed = (await markdown.textContent())!;
  const orderedActions = [...previewed.matchAll(/^### \d+\. (.+)$/gm)].map(
    (match) => match[1],
  );
  expect(orderedActions).toEqual(
    expect.arrayContaining([production, move, shared]),
  );
  expect(orderedActions.indexOf(production)).toBeLessThan(
    orderedActions.indexOf(move),
  );
  expect(previewed).toContain(prerequisite);
  expect(previewed).toContain('is deferred and outside this plan.');
  expect(previewed).toContain('which conflicts with the selected decision');
  expect(previewed).toContain('Draft scaffold candidate');
  expect(
    await download(
      page,
      dialog.getByRole('button', { name: 'Download Markdown' }),
    ),
  ).toEqual({
    name: 'northwind-cycle-works-implementation-plan-r1.md',
    contents: previewed,
  });

  await dialog.getByRole('button', { name: 'Bicep', exact: true }).click();
  const bicep = dialog.getByRole('region', {
    name: 'Bicep preview',
    exact: true,
  });
  const outcomes = bicep.getByRole('listitem');
  await expect(outcomes.filter({ hasText: production }).first()).toContainText(
    'Included in Bicep',
  );
  await expect(outcomes.filter({ hasText: move }).first()).toContainText(
    'Blocked',
  );
  await expect(outcomes.filter({ hasText: move }).first()).toContainText(
    /Confirm the subscription move window \([0-9a-f-]{36}\) is deferred and outside this plan\./,
  );
  await expect(outcomes.filter({ hasText: shared }).first()).toContainText(
    /Create the shared operations management group\. \([0-9a-f-]{36}, Proposed\), which conflicts/,
  );
  await expect(outcomes.filter({ hasText: shared }).first()).toContainText(
    sharedDecision,
  );
  await expect(
    bicep.getByText('Northwind target root', { exact: false }),
  ).toBeVisible();
  const bicepSource = await bicep
    .getByRole('region', { name: 'Bicep preview source', exact: true })
    .textContent();
  const expectedBicep = await readFile(
    new URL(
      '../docs/fixtures/northwind-implementation-plan.expected.bicep',
      import.meta.url,
    ),
    'utf8',
  );
  expect(bicepSource).toBe(expectedBicep.replace('revision 7.', 'revision 1.'));
  expect(
    await download(
      page,
      bicep.getByRole('button', { name: 'Download Bicep', exact: true }),
    ),
  ).toEqual({
    name: 'northwind-cycle-works-implementation-plan-r1.bicep',
    contents: bicepSource,
  });

  await dialog.getByRole('button', { name: 'Close plan' }).click();
  await expect(launcher).toBeFocused();
  await launcher.click();
  await expect(
    dialog.getByText('Saved revision 2.', { exact: false }),
  ).toBeVisible();
  await selectNorthwind(dialog);
  await dialog.getByRole('button', { name: 'Generate previews' }).click();
  await expect(markdown).toContainText('**Saved revision** 2');
  await expect(markdown).toContainText('The action is recorded as blocked.');
  await dialog.getByRole('button', { name: 'Bicep', exact: true }).click();
  await expect(
    bicep.getByText('No Bicep file is available for this selection.'),
  ).toBeVisible();
  await expect(
    bicep.getByRole('button', { name: 'Download Bicep' }),
  ).toHaveCount(0);
  await expect(outcomes.filter({ hasText: production }).first()).toContainText(
    'The action is recorded as blocked.',
  );
  await expect(outcomes.filter({ hasText: move }).first()).toContainText(
    /Create the production workloads management group \([0-9a-f-]{36}\) is blocked in this plan\./,
  );
  await dialog.getByRole('button', { name: 'Close plan' }).click();
  await expect(
    reportControls.getByText('Saved revision 1', { exact: true }),
  ).toBeVisible();
  const reportFile = await download(
    page,
    reportControls.getByRole('button', { name: 'Download project JSON' }),
  );
  const reportProject = JSON.parse(
    reportFile.contents,
  ) as typeof northwind.savedProject.project;
  expect(
    reportProject.remediation.actions.find(({ title }) => title === production)
      ?.status,
  ).toBe('planned');
  await context.setOffline(false);
});

test('opens the plan by keyboard, exposes its controls, and returns focus on Escape', async ({
  page,
  browserName,
}) => {
  const launcher = await openNorthwind(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await launcher.press('Enter');
  const dialog = dialogFor(page);
  const choices = dialog.getByRole('heading', { name: 'Choose actions' });
  await expect(choices).toBeFocused();
  const build = dialog.getByRole('button', { name: 'Generate previews' });
  await expect(build).toBeDisabled();
  await choices.press('Tab');
  await expect(dialog.getByRole('checkbox').first()).toBeFocused();

  await selectNorthwind(dialog);
  if (browserName === 'chromium') {
    const formAudit = await new AxeBuilder({ page })
      .include('dialog')
      .analyze();
    expect(formAudit.violations).toEqual([]);
  }
  await build.press('Enter');
  const previewHeading = dialog.getByRole('heading', {
    name: 'Preview and download',
  });
  await expect(previewHeading).toBeFocused();
  await dialog
    .getByRole('button', { name: 'Bicep', exact: true })
    .press('Enter');
  const source = dialog.getByRole('region', { name: 'Bicep preview source' });
  await expect(source).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  if (browserName === 'chromium') {
    const previewAudit = await new AxeBuilder({ page })
      .include('dialog')
      .analyze();
    expect(previewAudit.violations).toEqual([]);
  }
  await dialog.getByRole('button', { name: 'Edit selections' }).press('Enter');
  await expect(choices).toBeFocused();
  await expect(
    dialog.getByRole('checkbox', { name: production, exact: true }),
  ).toBeChecked();
  await choices.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
});

test('names keyboard action choices with equivalent whitespace or an invisible title', async ({
  page,
}) => {
  const project = structuredClone(northwind.savedProject.project);
  project.remediation.actions[0]!.title = 'Review   fictional placement';
  project.remediation.actions[1]!.title = 'Review fictional placement';
  project.remediation.actions[2]!.title = '\u200B';
  const launcher = await openNorthwind(page, project);
  await launcher.press('Enter');
  const dialog = dialogFor(page);
  const heading = dialog.getByRole('heading', { name: 'Choose actions' });
  await expect(heading).toBeFocused();

  const names = (await dialog.ariaSnapshot())
    .split('\n')
    .filter((line) => line.includes('checkbox "Review fictional placement ('));
  expect(names).toHaveLength(2);
  expect(new Set(names).size).toBe(2);
  const repeated = dialog.getByRole('checkbox', {
    name: /^Review fictional placement \([0-9a-f-]{36}\)$/,
  });
  await expect(repeated).toHaveCount(2);
  await expect(
    dialog.getByRole('checkbox', {
      name: /^Untitled action \([0-9a-f-]{36}\)$/,
    }),
  ).toHaveCount(1);
  await heading.press('Tab');
  await expect(repeated.first()).toBeFocused();
  await page.keyboard.press('Space');
  await expect(repeated.first()).toBeChecked();
  await expect(repeated.last()).not.toBeChecked();
});

test('keeps a selected decision on a manual evidence action', async ({
  page,
}) => {
  const launcher = await openNorthwind(page);
  await launcher.click();
  const dialog = dialogFor(page);
  await dialog
    .getByRole('checkbox', { name: prerequisite, exact: true })
    .check();
  const evidence = dialog.getByRole('group', {
    name: prerequisite,
    exact: true,
  });
  const decision = evidence.getByRole('combobox', {
    name: 'Design decision',
    exact: true,
  });
  await decision.selectOption({ label: moveDecision + ' · Proposed' });
  await expect(
    evidence.getByRole('combobox', { name: 'Delivery operation' }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Generate previews' }).click();
  const markdown = dialog.getByRole('region', {
    name: 'Markdown handover source',
    exact: true,
  });
  const chosen = (await markdown.textContent())!;
  expect(chosen).toContain('**Decision** ' + moveDecision);
  expect(chosen).toContain('**Delivery path** Manual');
  expect(chosen).toContain('The action is recorded as deferred.');

  await dialog.getByRole('button', { name: 'Edit selections' }).click();
  await decision.selectOption('');
  await dialog.getByRole('button', { name: 'Generate previews' }).click();
  await expect(markdown).toContainText('**Decision** None selected');
});
