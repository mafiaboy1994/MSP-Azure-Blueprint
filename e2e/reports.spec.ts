import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openExample(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  return page.getByRole('navigation', { name: 'Project sections' });
}

async function downloadFile(page: Page, button: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  const file = await pending;
  return {
    name: file.suggestedFilename(),
    contents: await readFile(await file.path(), 'utf8'),
  };
}

test('prints a customer report with provenance and the selected architecture format', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printRequested = 'true';
    };
  });
  const sections = await openExample(page);
  await sections.getByRole('link', { name: 'Reports and exports' }).click();
  const report = page.getByRole('article', { name: 'Northwind Cycle Works' });
  await expect(
    report.getByRole('heading', { name: 'Executive summary' }),
  ).toBeVisible();
  await expect(
    report.getByRole('heading', { name: 'Engagement purpose and scope' }),
  ).toBeVisible();
  await expect(
    report.getByRole('heading', { name: 'Provenance and source notes' }),
  ).toBeVisible();
  const readiness = report.getByRole('region', {
    name: 'Target-readiness and consistency checks',
  });
  const billingCheck = readiness
    .getByRole('listitem')
    .filter({ hasText: 'Complete current-state coverage' })
    .filter({ hasText: 'Azure billing and tenant' });
  await expect(
    billingCheck.getByText(
      /Affected records · Are tenant boundaries and ownership documented/,
    ),
  ).toBeVisible();
  await expect(
    report.getByText(/did not connect to Azure or verify/),
  ).toBeVisible();
  await expect(report.getByText('v1alpha7', { exact: true })).toBeVisible();
  await expect(
    report.getByText('0.1.0-alpha.4', { exact: true }),
  ).toBeVisible();
  const architecture = report.getByRole('region', {
    name: 'Landing-zone architecture',
  });
  await expect(
    architecture.getByRole('heading', { name: 'Current-state hierarchy' }),
  ).toBeVisible();
  await expect(
    architecture.getByRole('heading', { name: 'Target-state hierarchy' }),
  ).toBeVisible();
  await expect(
    architecture.getByText('Partner handoff', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    architecture.getByText('Planned move', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Print or save PDF' }).click();
  expect(
    await page.evaluate(() => document.documentElement.dataset.printRequested),
  ).toBe('true');

  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await expect(
    architecture.getByRole('region', { name: 'Current hierarchy table' }),
  ).toBeVisible();
  await expect(
    architecture.getByRole('region', { name: 'Target hierarchy table' }),
  ).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(
    report.getByRole('heading', { name: 'Remediation roadmap' }),
  ).toBeVisible();
  await expect(
    architecture.getByRole('region', { name: 'Architecture changes table' }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Workspace' }),
  ).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Download decision register CSV' }),
  ).toBeHidden();
  const pdf = await page.pdf({ format: 'A4', tagged: true });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.byteLength).toBeGreaterThan(5_000);
});

test('downloads the saved project and consistent decision and remediation exports offline', async ({
  page,
  context,
}) => {
  const sections = await openExample(page);
  await sections.getByRole('link', { name: 'Gap analysis' }).click();
  await page.getByLabel('Evaluation date').fill('2026-12-24');
  await page.getByRole('button', { name: 'Save evaluation date' }).click();
  await expect(
    page.getByText('Analysis saved.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Findings', exact: true }).click();
  await page
    .getByRole('button', {
      name: 'Create finding from Capability falls short of the accepted target',
    })
    .click();
  const finding = page.getByRole('dialog', { name: 'Create finding' });
  await finding
    .getByRole('combobox', { name: 'Severity', exact: true })
    .selectOption('high');
  await finding.getByRole('button', { name: 'Save finding' }).click();
  await expect(
    page.getByRole('button', { name: /Edit finding Capability falls short/ }),
  ).toBeVisible();
  await sections
    .getByRole('link', { name: 'Remediation', exact: true })
    .click();
  await page.getByRole('button', { name: 'Add action' }).click();
  const action = page.getByRole('dialog', { name: 'Add remediation action' });
  await action
    .getByLabel('Action title')
    .fill('Review the fictional target rollout');
  await action
    .getByLabel('Outcome')
    .fill('Confirm readiness with the fictional owner.');
  await action.getByLabel('Notes (optional)').fill('=1+1');
  await action
    .getByRole('checkbox', {
      name: 'Capability falls short of the accepted target',
    })
    .check();
  await action.getByRole('button', { name: 'Save action' }).click();
  await expect(
    page.getByRole('button', {
      name: 'Edit action Review the fictional target rollout',
    }),
  ).toBeVisible();

  await context.setOffline(true);
  await sections.getByRole('link', { name: 'Reports and exports' }).click();
  const report = page.getByRole('article', { name: 'Northwind Cycle Works' });
  await expect(
    report.getByText(/Project revision 4 · Evaluation 2026-12-24/),
  ).toBeVisible();
  await expect(
    report
      .getByRole('region', { name: 'Prioritised findings' })
      .getByText(/Severity High/),
  ).toBeVisible();
  await expect(
    report
      .getByRole('region', { name: 'Remediation roadmap' })
      .getByText('Review the fictional target rollout', { exact: true }),
  ).toBeVisible();
  const generated = await report
    .locator('dt')
    .filter({ hasText: 'Generated at (UTC)' })
    .locator('xpath=following-sibling::dd')
    .textContent();
  const backlog = await downloadFile(page, 'Download remediation CSV');
  const decisions = await downloadFile(page, 'Download decision register CSV');
  expect(backlog.name).toBe('northwind-cycle-works-remediation.csv');
  expect(decisions.name).toBe('northwind-cycle-works-decisions.csv');
  for (const { contents } of [backlog, decisions]) {
    expect(contents).toContain(
      '"Northwind Cycle Works","4","0.1.0-alpha.4","v1alpha7","1.0.0","1.0.0","2026-12-24","' +
        generated +
        '"',
    );
  }
  expect(backlog.contents).toContain('"Text: =1+1"');
  expect(decisions.contents).toContain(
    '"Place production and test workloads in separate subscriptions."',
  );
  const json = await downloadFile(page, 'Download project JSON');
  expect(JSON.parse(json.contents)).toMatchObject({
    schemaVersion: 'v1alpha7',
    provenance: { applicationVersion: '0.1.0-alpha.4' },
    analysis: { evaluatedOn: '2026-12-24', findings: [{ severity: 'high' }] },
    remediation: { actions: [{ notes: '=1+1' }] },
  });
});

test('report diagrams and tables stay accessible at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const sections = await openExample(page);
  await sections.getByRole('link', { name: 'Reports and exports' }).click();
  for (const format of ['Diagrams', 'Tables']) {
    await page.getByRole('button', { name: format, exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations, format).toEqual([]);
  }
});
