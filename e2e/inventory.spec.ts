import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import northwind from '../docs/fixtures/northwind-inventory.v1.json' with { type: 'json' };
import northwindFollowUp from '../docs/fixtures/northwind-inventory-follow-up.v1.json' with { type: 'json' };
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

async function addReportedComponent(
  page: Page,
  name: string,
  parent: string,
  kind = 'subscription',
) {
  await page.getByRole('button', { name: 'Add current component' }).click();
  const editor = page.getByRole('dialog', { name: 'Add current component' });
  await editor.getByLabel('Component type').selectOption(kind);
  await editor.getByLabel('Component name').fill(name);
  await editor.getByLabel('Parent component').selectOption({ label: parent });
  await editor.getByLabel('Observation status').selectOption('reported');
  await editor.getByRole('button', { name: 'Save component' }).click();
  await expect(editor).toBeHidden();
}

async function openScope(page: Page, capture?: typeof northwind) {
  await inventoryRegion(page)
    .getByRole('button', { name: 'Import inventory' })
    .click();
  const dialog = inventoryDialog(page);
  const file = capture
    ? {
        name: 'northwind-later.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(capture)),
      }
    : fixture;
  await dialog.getByLabel('Inventory summary file').setInputFiles(file);
  await dialog.getByRole('button', { name: 'Validate inventory' }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Confirm inventory scope' }),
  ).toBeFocused();
  return dialog;
}

async function reviewObservations(
  page: Page,
  repeat = false,
  capture?: typeof northwind,
) {
  const dialog = await openScope(page, capture);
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
  await addReportedComponent(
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
      shared.getByRole('listitem').filter({
        hasText:
          'Shared services — under Northwind tenant root / Existing workloads',
      }),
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
      'Shared services — under Northwind tenant root / Existing workloads',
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
    .selectOption({
      label:
        'Shared services — under Northwind tenant root / Existing workloads',
    });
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
  await addReportedComponent(otherTab, 'Northwind revision check', rootLabel);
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

test('compares placements against the links saved with the reviewed capture', async ({
  page,
}) => {
  await openNorthwind(page);
  await addReportedComponent(
    page,
    'Training review workloads',
    rootLabel,
    'managementGroup',
  );
  await addReportedComponent(
    page,
    'Alternate orders subscription',
    'Training review workloads (Management group)',
  );

  const original = await reviewObservations(page);
  const orders = 'Shared orders and test';
  await original
    .getByRole('checkbox', {
      name: 'Accept observation for ' + orders,
      exact: true,
    })
    .check();
  await original
    .getByLabel('Current component for ' + orders, { exact: true })
    .selectOption({
      label: 'Shared orders and test — under Northwind tenant root',
    });
  await original
    .getByRole('checkbox', {
      name: 'Accept observation for Existing workloads',
      exact: true,
    })
    .check();
  await original
    .getByLabel('Current component for Existing workloads', { exact: true })
    .selectOption({
      label: 'Existing workloads — under Northwind tenant root',
    });
  await original
    .getByRole('button', { name: 'Save selected evidence' })
    .click();
  await expect(original).toBeHidden();

  const newer = { ...northwind, snapshotKey: 'northwind-review-later-capture' };
  const later = await reviewObservations(page, true, newer);
  await later
    .getByRole('checkbox', {
      name: 'Accept observation for Existing workloads',
      exact: true,
    })
    .check();
  await later
    .getByLabel('Current component for Existing workloads', { exact: true })
    .selectOption({
      label: 'Training review workloads — under Northwind tenant root',
    });
  await later
    .getByRole('checkbox', {
      name: 'Accept observation for ' + orders,
      exact: true,
    })
    .check();
  await later
    .getByLabel('Current component for ' + orders, { exact: true })
    .selectOption({
      label:
        'Alternate orders subscription — under Northwind tenant root / Training review workloads',
    });
  await expect(
    later
      .getByRole('group', { name: orders, exact: true })
      .getByText('Parent placements agree'),
  ).toBeVisible();
  await later.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(later).toBeHidden();
  const before = await browserProject(page);

  const repeated = await reviewObservations(page, true);
  const order = repeated.getByRole('group', { name: orders, exact: true });
  await expect(
    order.getByText(
      'Saved link · Shared orders and test — under Northwind tenant root',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    order.getByText('Alternate orders subscription', { exact: false }),
  ).toHaveCount(0);
  await expect(order.locator('dd')).toHaveText([
    'Existing workloads',
    'Northwind tenant root',
  ]);
  await expect(order.getByText('Parent placements differ')).toBeVisible();
  await order.getByRole('checkbox').check();
  await expect(order.getByText('Parent placements differ')).toBeVisible();
  await repeated
    .getByRole('button', { name: 'Save selected evidence' })
    .click();
  await expect(repeated).toBeHidden();
  expect(await browserProject(page)).toEqual(before);
});

test('gives same-name candidates distinct accessible choices', async ({
  page,
}) => {
  await openNorthwind(page);
  await addReportedComponent(
    page,
    'Shared services',
    'Existing workloads (Management group)',
  );
  await addReportedComponent(
    page,
    'Shared services',
    'Existing workloads (Management group)',
  );
  await addReportedComponent(page, 'Shared services', rootLabel);

  const dialog = await reviewObservations(page);
  const name = 'Shared services (shared-services-a)';
  const observation = dialog.getByRole('group', { name, exact: true });
  await expect(observation.getByText('Ambiguous match')).toBeVisible();
  await observation.getByRole('checkbox').check();
  const select = observation.getByRole('combobox', {
    name: 'Current component for ' + name,
  });
  await expect(
    select.getByRole('option', {
      name: 'Shared services — under Northwind tenant root',
      exact: true,
    }),
  ).toHaveCount(1);
  const duplicatePath =
    /^Shared services — under Northwind tenant root \/ Existing workloads · Ref [0-9a-f]{8}(?:-\d+)?$/i;
  const identicalParents = select.getByRole('option', { name: duplicatePath });
  await expect(identicalParents).toHaveCount(2);
  const labels = await identicalParents.allTextContents();
  expect(new Set(labels).size).toBe(2);
  await select.selectOption({ label: labels[1]! });
  const selected = await select.inputValue();
  await dialog.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(dialog).toBeHidden();

  const saved = await browserProject(page);
  expect(saved.project.inventoryEvidence[0]?.observations).toEqual([
    expect.objectContaining({ key: 'shared-services-a', currentId: selected }),
  ]);
});

test('keeps draft choices when revisiting the same scope and clears them for a different root', async ({
  page,
}) => {
  await openNorthwind(page);
  const before = await browserProject(page);
  const dialog = await reviewObservations(page);
  const orders = 'Shared orders and test';
  const checkbox = dialog.getByRole('checkbox', {
    name: 'Accept observation for ' + orders,
  });
  const link = dialog.getByLabel('Current component for ' + orders, {
    exact: true,
  });
  await checkbox.check();
  await link.selectOption({
    label: 'Shared orders and test — under Northwind tenant root',
  });
  const originalLink = await link.inputValue();
  const back = dialog.getByRole('button', { name: 'Back to scope' });
  const review = dialog.getByRole('button', { name: 'Review observations' });

  await back.click();
  await expect(
    dialog.getByRole('heading', { name: 'Confirm inventory scope' }),
  ).toBeFocused();
  await review.click();
  await expect(
    dialog.getByRole('heading', { name: 'Review inventory observations' }),
  ).toBeFocused();
  await expect(checkbox).toBeChecked();
  await expect(link).toHaveValue(originalLink);
  await expect(dialog.getByRole('status')).toHaveText('1 selected');

  await back.click();
  await dialog.getByLabel('Current-state root', { exact: true }).selectOption({
    label:
      'Existing workloads (Management group) — under Northwind tenant root',
  });
  await review.click();
  await expect(checkbox).not.toBeChecked();
  await expect(dialog.getByRole('status')).toHaveText('0 selected');
  await expect(
    dialog.getByRole('button', { name: 'Save selected evidence' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await browserProject(page)).toEqual(before);
});

test('keeps comparison loading inside one modal and discards a cancelled read', async ({
  page,
}) => {
  await openNorthwind(page);
  await page.evaluate(() => {
    const released = new Promise<void>((resolve) => {
      window.addEventListener('release-comparison-read', () => resolve(), {
        once: true,
      });
    });
    const get = IDBObjectStore.prototype.get;
    const success = Object.getOwnPropertyDescriptor(
      IDBRequest.prototype,
      'onsuccess',
    )?.set;
    if (!success) throw new Error('Missing IndexedDB success handler');
    IDBObjectStore.prototype.get = function (query) {
      const request = get.call(this, query);
      if (this.name !== 'projects') return request;
      IDBObjectStore.prototype.get = get;
      Object.defineProperty(request, 'onsuccess', {
        set(listener: (event: Event) => void) {
          success.call(request, (event: Event) => {
            void released.then(() => {
              listener.call(request, event);
              document.documentElement.dataset.comparisonReadCompleted = 'true';
            });
          });
        },
      });
      return request;
    };
  });

  const chooser = page.getByRole('button', { name: 'Choose captures' });
  await chooser.press('Enter');
  const picker = page.getByRole('dialog', {
    name: 'Compare inventory captures',
  });
  const cancel = picker.getByRole('button', { name: 'Cancel' });
  await expect(picker.getByRole('status')).toHaveText(
    'Loading saved captures…',
  );
  await expect(cancel).toBeFocused();
  await page
    .locator('button')
    .filter({ hasText: /^Import inventory$/ })
    .focus();
  await expect(cancel).toBeFocused();
  await expect(page.locator('dialog[open]')).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(chooser).toBeFocused();
  await page.evaluate(() =>
    window.dispatchEvent(new Event('release-comparison-read')),
  );
  await expect(page.locator('html')).toHaveAttribute(
    'data-comparison-read-completed',
    'true',
  );
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(chooser).toBeFocused();
});

test('compares Northwind captures and keeps the open results and printout pinned', async ({
  page,
  context,
}) => {
  await openNorthwind(page);
  const comparisonPanel = page.getByRole('region', {
    name: 'Inventory comparison',
    exact: true,
  });
  const chooser = comparisonPanel.getByRole('button', {
    name: 'Choose captures',
  });
  await chooser.click();
  const picker = page.getByRole('dialog', {
    name: 'Compare inventory captures',
  });
  await expect(
    picker.getByText(
      'Save at least two inventory captures for the same scope to open a comparison.',
    ),
  ).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(chooser).toBeFocused();

  const baselineImport = await reviewObservations(page);
  for (const checkbox of await baselineImport
    .getByRole('checkbox', { name: /^Accept observation for/ })
    .all())
    await checkbox.check();
  await baselineImport
    .getByRole('button', { name: 'Save selected evidence' })
    .click();
  await expect(baselineImport).toBeHidden();

  const followUpImport = await reviewObservations(
    page,
    true,
    northwindFollowUp,
  );
  for (const checkbox of await followUpImport
    .getByRole('checkbox', { name: /^Accept observation for/ })
    .all())
    await checkbox.check();
  await followUpImport
    .getByRole('checkbox', { name: 'Accept observation for Training sandbox' })
    .uncheck();
  await followUpImport
    .getByRole('button', { name: 'Save selected evidence' })
    .click();
  await expect(followUpImport).toBeHidden();

  const pinned = await browserProject(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await chooser.focus();
  await chooser.press('Enter');
  await expect(
    picker.getByRole('combobox', { name: 'Inventory scope' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  const baseline = picker.getByRole('combobox', { name: 'Baseline capture' });
  const followUp = picker.getByRole('combobox', { name: 'Follow-up capture' });
  await expect(baseline).toBeFocused();
  await baseline.selectOption(northwindFollowUp.snapshotKey);
  await followUp.selectOption(northwind.snapshotKey);
  const run = picker.getByRole('button', { name: 'Open comparison' });
  await run.press('Enter');
  const error = picker.getByRole('alert');
  await expect(error).toHaveText(
    'The baseline must have an earlier capture time.',
  );
  await expect(error).toBeFocused();
  await baseline.selectOption(northwind.snapshotKey);
  await followUp.selectOption(northwindFollowUp.snapshotKey);

  const pickerAudit = await new AxeBuilder({ page })
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(pickerAudit.violations).toEqual([]);
  await run.press('Enter');
  await expect(picker).toBeHidden();

  const result = page.getByRole('region', {
    name: 'Inventory comparison results',
  });
  const table = result.getByRole('table', {
    name: 'Accepted inventory observations',
  });
  const row = (key: string) =>
    table.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: key, exact: true }),
    });
  await expect(result.getByRole('heading')).toBeFocused();
  await expect(
    result.getByText('Saved revision ' + pinned.revision, { exact: true }),
  ).toBeVisible();
  await expect(
    result.getByText(northwind.snapshotKey, { exact: false }),
  ).toBeVisible();
  await expect(
    result.getByText(northwindFollowUp.snapshotKey, { exact: false }),
  ).toBeVisible();
  await expect(row('shared-orders-and-test').getByRole('cell')).toHaveText([
    /Shared orders and test/,
    /Shared orders and staging/,
    'Name changed',
  ]);
  await expect(row('shared-services-a').getByRole('cell')).toHaveText([
    /Parent · Existing workloads/,
    /Scope root · Northwind tenant root/,
    'Parent changed',
  ]);
  await expect(
    row('shared-services-b').getByRole('cell', {
      name: 'Unchanged',
      exact: true,
    }),
  ).toBeVisible();
  await expect(row('training-sandbox').getByRole('cell')).toHaveText([
    /Training sandbox/,
    'No accepted observation',
    'Baseline evidence only',
  ]);
  await expect(row('training-validation').getByRole('cell')).toHaveText([
    'No accepted observation',
    /Training validation/,
    'Follow-up evidence only',
  ]);
  expect(await browserProject(page)).toEqual(pinned);

  const printButton = result.getByRole('button', { name: 'Print comparison' });
  await page.keyboard.press('Tab');
  await expect(printButton).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    result.getByRole('button', { name: 'Close comparison' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    result.getByRole('region', { name: 'Inventory comparison table' }),
  ).toBeFocused();
  expect(
    await result.evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    ),
  ).toBe(true);
  const resultAudit = await new AxeBuilder({ page })
    .include('.inventory-comparison-result')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(resultAudit.violations).toEqual([]);

  const other = await context.newPage();
  await other.goto(page.url());
  await expect(inventoryRegion(other)).toBeVisible();
  const repeat = await reviewObservations(other, true, northwindFollowUp);
  await repeat
    .getByRole('checkbox', { name: 'Accept observation for Training sandbox' })
    .check();
  await repeat.getByRole('button', { name: 'Save selected evidence' }).click();
  await expect(repeat).toBeHidden();
  const latest = await browserProject(other);
  expect(latest.revision).toBe(pinned.revision + 1);
  await other.close();

  await expect(
    result.getByText('Saved revision ' + pinned.revision, { exact: true }),
  ).toBeVisible();
  await expect(
    row('training-sandbox').getByRole('cell', {
      name: 'No accepted observation',
    }),
  ).toBeVisible();
  // A4 content area with 12 mm margins, rounded to CSS pixels.
  await page.setViewportSize({ width: 703, height: 1032 });
  await page.emulateMedia({ media: 'print' });
  await expect(printButton).toBeHidden();
  await expect(page.locator('.architecture-print')).toBeHidden();
  await expect(result).toHaveCSS('padding-top', '0px');
  await expect(result).toHaveCSS('border-top-width', '0px');
  await expect(page.locator('html')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );
  await expect(table).toBeVisible();
  expect(
    await result.evaluate((element) => element.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(1032);
  await expect(
    row('training-sandbox').getByRole('cell', {
      name: 'No accepted observation',
    }),
  ).toBeVisible();
  await expect(
    result.getByText('Saved revision ' + pinned.revision, { exact: true }),
  ).toBeVisible();
  await page.emulateMedia({ media: null });
  await page.setViewportSize({ width: 390, height: 844 });

  await chooser.click();
  await expect(baseline).toHaveValue(northwind.snapshotKey);
  await expect(followUp).toHaveValue(northwindFollowUp.snapshotKey);
  await run.click();
  await expect(result.getByRole('heading')).toBeFocused();
  await expect(
    result.getByText('Saved revision ' + latest.revision, { exact: true }),
  ).toBeVisible();
  await expect(
    row('training-sandbox').getByRole('cell', {
      name: 'Unchanged',
      exact: true,
    }),
  ).toBeVisible();
  expect(await browserProject(page)).toEqual(latest);
  await result.getByRole('button', { name: 'Close comparison' }).click();
  await expect(result).toBeHidden();
  await expect(chooser).toBeFocused();
  await page.getByRole('button', { name: 'Target', exact: true }).click();
  await expect(comparisonPanel).toHaveCount(0);
});
