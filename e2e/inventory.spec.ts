import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import northwind from '../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import type { SavedProject } from '../src/projects/project-repository';

const fixture = fileURLToPath(
  new URL('../docs/fixtures/northwind-inventory.v1.json', import.meta.url),
);
const inventoryRegion = (page: Page) =>
  page.getByRole('region', { name: 'Inventory evidence' });
const inventoryDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Import inventory' });
const rootLabel = 'Northwind tenant root (Tenant root)';

async function openNorthwind(page: Page) {
  await page.goto('./#/projects');
  await page.getByRole('button', { name: 'Open fictional example' }).click();
  await page.getByRole('button', { name: 'Create example project' }).click();
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Architecture', exact: true })
    .click();
  await expect(inventoryRegion(page)).toBeVisible();
}

async function addReportedSubscription(
  page: Page,
  name: string,
  parent: string,
) {
  await page.getByRole('button', { name: 'Add current component' }).click();
  const editor = page.getByRole('dialog', { name: 'Add current component' });
  await editor.getByLabel('Component type').selectOption('subscription');
  await editor.getByLabel('Component name').fill(name);
  await editor.getByLabel('Parent component').selectOption({ label: parent });
  await editor.getByLabel('Observation status').selectOption('reported');
  await editor.getByRole('button', { name: 'Save component' }).click();
  await expect(editor).toBeHidden();
}

async function openScope(page: Page) {
  await inventoryRegion(page)
    .getByRole('button', { name: 'Import inventory' })
    .click();
  const dialog = inventoryDialog(page);
  await dialog.getByLabel('Inventory summary file').setInputFiles(fixture);
  await dialog.getByRole('button', { name: 'Validate inventory' }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Confirm inventory scope' }),
  ).toBeFocused();
  return dialog;
}

async function reviewObservations(page: Page, repeat = false) {
  const dialog = await openScope(page);
  if (repeat) {
    await expect(dialog.getByText('Previously bound root')).toContainText(
      'Northwind tenant root',
    );
    await expect(
      dialog.getByLabel('Current-state root', { exact: true }),
    ).toHaveCount(0);
  } else {
    await expect(
      dialog.getByRole('button', { name: 'Review observations' }),
    ).toBeDisabled();
    await dialog
      .getByLabel('Current-state root', { exact: true })
      .selectOption({ label: rootLabel });
  }
  await dialog.getByRole('button', { name: 'Review observations' }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Review inventory observations' }),
  ).toBeFocused();
  return dialog;
}

async function browserProject(page: Page): Promise<SavedProject> {
  return page.evaluate(async () => {
    const id = window.location.hash.split('/')[2]!;
    return new Promise<SavedProject>((resolve, reject) => {
      const database = indexedDB.open('msp-azure-blueprint', 1);
      database.onerror = () => reject(database.error);
      database.onsuccess = () => {
        const db = database.result;
        const transaction = db.transaction('projects', 'readonly');
        const read = transaction.objectStore('projects').get(id);
        transaction.oncomplete = () => {
          db.close();
          resolve(read.result as SavedProject);
        };
        transaction.onabort = () => {
          db.close();
          reject(transaction.error);
        };
      };
    });
  });
}

test('reviews Northwind matches and parent differences, saves selected evidence, and deduplicates repeats', async ({
  page,
}) => {
  await openNorthwind(page);
  await page.getByRole('button', { name: 'Target', exact: true }).click();
  await expect(inventoryRegion(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Current', exact: true }).click();
  await addReportedSubscription(
    page,
    'Shared services',
    'Existing workloads (Management group)',
  );
  const before = await browserProject(page);

  const dialog = await reviewObservations(page);
  await expect(
    dialog.getByText(northwind.source.label, { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('2026-12-12 10:00:00 UTC', { exact: true }),
  ).toBeVisible();
  const workload = dialog.getByRole('group', {
    name: 'Existing workloads',
    exact: true,
  });
  await expect(workload.getByText('Suggested match')).toBeVisible();
  await expect(workload.getByText('Parent placements agree')).toBeVisible();
  const orders = dialog.getByRole('group', {
    name: 'Shared orders and test',
    exact: true,
  });
  await expect(orders.getByText('Parent placements differ')).toBeVisible();
  await expect(orders.locator('dd')).toHaveText([
    'Existing workloads',
    'Northwind tenant root',
  ]);

  for (const suffix of ['a', 'b']) {
    const shared = dialog.getByRole('group', {
      name: 'Shared services (shared-services-' + suffix + ')',
      exact: true,
    });
    await expect(shared.getByText('Ambiguous match')).toBeVisible();
    await expect(
      shared
        .getByRole('listitem')
        .filter({ hasText: 'Shared services — under Existing workloads' }),
    ).toBeVisible();
  }
  const sandbox = dialog.getByRole('group', {
    name: 'Training sandbox',
    exact: true,
  });
  await expect(sandbox.getByText('Unmatched', { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Save selected evidence' }),
  ).toBeDisabled();

  for (const [name, link] of [
    ['Existing workloads', 'Existing workloads — under Northwind tenant root'],
    [
      'Shared orders and test',
      'Shared orders and test — under Northwind tenant root',
    ],
    [
      'Shared services (shared-services-a)',
      'Shared services — under Existing workloads',
    ],
    ['Training sandbox', null],
  ] as const) {
    await dialog
      .getByRole('checkbox', {
        name: 'Accept observation for ' + name,
        exact: true,
      })
      .check();
    if (link)
      await dialog
        .getByRole('combobox', {
          name: 'Current component for ' + name,
          exact: true,
        })
        .selectOption({ label: link });
  }
  const otherShared = 'Shared services (shared-services-b)';
  await dialog
    .getByRole('checkbox', {
      name: 'Accept observation for ' + otherShared,
      exact: true,
    })
    .check();
  await dialog
    .getByRole('combobox', {
      name: 'Current component for ' + otherShared,
      exact: true,
    })
    .selectOption({ label: 'Shared services — under Existing workloads' });
  await dialog.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'only one confirmed inventory item',
  );
  expect(await browserProject(page)).toEqual(before);
  await dialog
    .getByRole('checkbox', {
      name: 'Accept observation for ' + otherShared,
      exact: true,
    })
    .uncheck();

  await expect(dialog.getByRole('status')).toHaveText('4 selected');
  await dialog.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(dialog).toBeHidden();
  const region = inventoryRegion(page);
  await expect(
    region.getByRole('button', { name: 'Import inventory' }),
  ).toBeFocused();
  await expect(region.getByRole('status')).toHaveText(
    'Saved 4 inventory observations.',
  );
  await expect(
    region.getByText('Saved inventory observations (4)'),
  ).toBeVisible();
  const first = await browserProject(page);
  const current = before.project.currentState.topology.nodes;
  expect(first.revision).toBe(before.revision + 1);
  expect(first.project.currentState).toEqual(before.project.currentState);
  expect(first.project.inventoryEvidence).toEqual([
    expect.objectContaining({
      rootId: current.find(({ name }) => name === 'Northwind tenant root')?.id,
      sourceKey: northwind.source.key,
      scopeKey: northwind.scope.key,
      snapshots: [
        expect.objectContaining({
          sourceLabel: northwind.source.label,
          capturedAt: northwind.source.capturedAt,
          snapshotKey: northwind.snapshotKey,
        }),
      ],
      observations: [
        expect.objectContaining({
          key: 'existing-workloads',
          currentId: current.find(({ name }) => name === 'Existing workloads')
            ?.id,
        }),
        expect.objectContaining({
          key: 'shared-orders-and-test',
          currentId: current.find(
            ({ name }) => name === 'Shared orders and test',
          )?.id,
        }),
        expect.objectContaining({
          key: 'shared-services-a',
          currentId: current.find(({ name }) => name === 'Shared services')?.id,
        }),
        expect.objectContaining({ key: 'training-sandbox', currentId: null }),
      ],
    }),
  ]);

  await page.reload();
  const repeat = await reviewObservations(page, true);
  await expect(repeat.getByText(/Already saved/)).toHaveCount(4);
  await repeat
    .getByRole('checkbox', {
      name: 'Accept observation for Training sandbox',
      exact: true,
    })
    .check();
  await repeat.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(repeat).toBeHidden();
  await expect(region.getByRole('status')).toHaveText(
    'The selected observations are already saved.',
  );
  expect(await browserProject(page)).toEqual(first);

  const changed = {
    ...northwind,
    source: { ...northwind.source, label: 'Fictional edited capture' },
  };
  await region.getByRole('button', { name: 'Import inventory' }).click();
  await dialog.getByLabel('Inventory summary file').setInputFiles({
    name: 'edited-capture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(changed)),
  });
  await dialog.getByRole('button', { name: 'Validate inventory' }).click();
  await dialog.getByRole('button', { name: 'Review observations' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Give this capture a new key',
  );
  await expect(
    dialog.getByRole('heading', { name: 'Review inventory observations' }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await browserProject(page)).toEqual(first);
});

test('validates before scope review and supports keyboard cancellation and accessible mobile review', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNorthwind(page);
  const before = await browserProject(page);
  const opener = inventoryRegion(page).getByRole('button', {
    name: 'Import inventory',
  });
  await opener.focus();
  await opener.press('Enter');
  const dialog = inventoryDialog(page);
  const file = dialog.getByLabel('Inventory summary file');
  await expect(file).toBeFocused();

  const restricted = 'https://northwind.example/rehearsal';
  const invalid = {
    ...northwind,
    source: { ...northwind.source, label: restricted },
  };
  await file.setInputFiles({
    name: 'invalid-training-summary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(invalid)),
  });
  await dialog
    .getByRole('button', { name: 'Validate inventory' })
    .press('Enter');
  const alert = dialog.getByRole('alert');
  await expect(alert).toHaveText(/restricted value.*source\/label/i);
  await expect(alert).not.toContainText(restricted);
  await expect(alert).toBeFocused();
  await expect(file).toHaveValue('');
  await expect(
    dialog.getByRole('heading', { name: 'Confirm inventory scope' }),
  ).toHaveCount(0);

  await file.setInputFiles(fixture);
  await dialog
    .getByRole('button', { name: 'Validate inventory' })
    .press('Enter');
  await expect(
    dialog.getByRole('heading', { name: 'Confirm inventory scope' }),
  ).toBeFocused();
  await dialog
    .getByLabel('Current-state root', { exact: true })
    .selectOption({ label: rootLabel });
  await dialog
    .getByRole('button', { name: 'Review observations' })
    .press('Enter');
  await expect(
    dialog.getByRole('heading', { name: 'Review inventory observations' }),
  ).toBeFocused();
  const selected = dialog.getByRole('checkbox', {
    name: 'Accept observation for Training sandbox',
    exact: true,
  });
  await selected.press('Space');
  await expect(selected).toBeChecked();
  await expect(dialog.getByRole('status')).toHaveText('1 selected');

  const audit = await new AxeBuilder({ page })
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(await browserProject(page)).toEqual(before);
});

test('rejects a stale inventory save and lets the assessor reload and review again', async ({
  page,
  context,
}) => {
  await openNorthwind(page);
  const original = await browserProject(page);
  const dialog = await reviewObservations(page);
  await dialog
    .getByRole('checkbox', {
      name: 'Accept observation for Training sandbox',
      exact: true,
    })
    .check();

  const otherTab = await context.newPage();
  await otherTab.goto(page.url());
  await addReportedSubscription(
    otherTab,
    'Northwind revision check',
    rootLabel,
  );
  const later = await browserProject(otherTab);
  expect(later.revision).toBe(original.revision + 1);
  await otherTab.close();

  await dialog.getByRole('button', { name: 'Save selected evidence' }).click();
  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText('The project changed in another tab.');
  await expect(alert).toBeFocused();
  await expect(
    dialog.getByRole('button', { name: 'Save selected evidence' }),
  ).toBeDisabled();
  expect(await browserProject(page)).toEqual(later);
  expect(later.project.inventoryEvidence).toEqual([]);

  await dialog.getByRole('button', { name: 'Reload project' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole('region', { name: 'Current-state architecture' })
      .getByText('Northwind revision check', { exact: true }),
  ).toBeVisible();
  const refreshed = await reviewObservations(page);
  await expect(refreshed.getByRole('status')).toHaveText('0 selected');
  await refreshed
    .getByRole('checkbox', {
      name: 'Accept observation for Training sandbox',
      exact: true,
    })
    .check();
  await refreshed
    .getByRole('button', { name: 'Save selected evidence' })
    .click();
  await expect(refreshed).toBeHidden();
  await expect(inventoryRegion(page).getByRole('status')).toHaveText(
    'Saved 1 inventory observation.',
  );
  const accepted = await browserProject(page);
  expect(accepted.revision).toBe(later.revision + 1);
  expect(accepted.project.currentState).toEqual(later.project.currentState);
});
