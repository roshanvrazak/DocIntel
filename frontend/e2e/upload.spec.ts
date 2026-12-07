import { expect, test, type Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

/**
 * Library E2E tests with a mocked API. They cover adding a PDF, live status
 * badges, the filename filter, and the rail footer — without needing the
 * ingest workers to be running.
 */

const TEMP_PDF_PATH = path.join('/tmp', 'docintel-e2e-test.pdf');

interface LibraryDoc {
  id: string;
  filename: string;
  status: string;
  created_at: string;
  error?: string;
}

const readyDoc: LibraryDoc = {
  id: 'doc-1', filename: 'alpha.pdf', status: 'ready', created_at: '2026-01-01T00:00:00Z',
};

async function mockApi(page: Page, initial: LibraryDoc[] = [], onUpload?: () => void) {
  const documents = [...initial];
  await page.route('**/api/documents*', (route) => route.fulfill({
    json: { documents, total: documents.length, page: 1, limit: 100, pages: 1 },
  }));
  await page.route('**/api/upload', (route) => {
    onUpload?.();
    const requested = route.request().postData() ?? '';
    const uploaded: LibraryDoc = {
      id: `doc-${documents.length + 2}`,
      filename: requested.includes('dropped.pdf') ? 'dropped.pdf' : 'docintel-e2e-test.pdf',
      status: 'ready',
      created_at: new Date().toISOString(),
    };
    documents.push(uploaded);
    return route.fulfill({ json: uploaded });
  });
  await page.route('**/health', (route) => route.fulfill({
    json: { status: 'ok', database: 'ok', redis: 'ok' },
  }));
}

test.beforeAll(() => {
  const minimalPdf = Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj\n' +
    'xref\n0 4\n0000000000 65535 f\n' +
    'trailer<</Size 4/Root 1 0 R>>\nstartxref\n9\n%%EOF',
  );
  fs.writeFileSync(TEMP_PDF_PATH, minimalPdf);
});

test.afterAll(() => fs.rmSync(TEMP_PDF_PATH, { force: true }));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
});

test('adding a PDF shows it in the library and selects it once ready', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  await expect(page.getByTestId('upload-dropzone')).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(TEMP_PDF_PATH);

  const row = page.getByTestId('document-row').filter({ hasText: 'docintel-e2e-test.pdf' });
  await expect(row).toBeVisible();
  await expect(row.getByTestId('file-status-badge')).toHaveText('Ready');
  await expect(row.getByRole('checkbox')).toBeChecked();
  await expect(page.getByTestId('selected-count')).toHaveText('1 selected');
});

test('dropping a PDF uploads it once, wherever it is dropped', async ({ page }) => {
  let uploads = 0;
  await mockApi(page, [], () => { uploads += 1; });
  await page.goto('/');

  const drop = (selector: string) => page.evaluate((target) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['%PDF-1.4'], 'dropped.pdf', { type: 'application/pdf' }));
    document.querySelector(target)?.dispatchEvent(new DragEvent('drop', {
      bubbles: true, cancelable: true, dataTransfer: transfer,
    }));
  }, selector);

  await drop('#root > div');
  await expect(page.getByTestId('document-row').filter({ hasText: 'dropped.pdf' })).toBeVisible();

  // The rail drop target must not also trigger the page-level handler.
  await drop('[data-testid="upload-dropzone"]');
  await expect.poll(() => uploads).toBe(2);
});

test('ready documents can be selected all at once and cleared', async ({ page }) => {
  await mockApi(page, [readyDoc, { ...readyDoc, id: 'doc-3', filename: 'beta.pdf' }]);
  await page.goto('/');

  await page.getByRole('button', { name: 'Select all' }).click();
  await expect(page.getByTestId('selected-count')).toHaveText('2 selected');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByTestId('selected-count')).toHaveText('0 selected');
});

test('the filename filter narrows the library', async ({ page }) => {
  await mockApi(page, [readyDoc, { ...readyDoc, id: 'doc-3', filename: 'beta.pdf' }]);
  await page.goto('/');

  await page.getByLabel('Filter documents').fill('beta');
  await expect(page.getByTestId('document-row')).toHaveCount(1);
  await expect(page.getByText('beta.pdf')).toBeVisible();
  await expect(page.getByText('alpha.pdf')).toHaveCount(0);
});

test('failures are labelled honestly instead of spinning', async ({ page }) => {
  await mockApi(page, [{
    ...readyDoc, id: 'doc-4', filename: 'broken.pdf', status: 'error: bad xref', error: 'bad xref',
  }]);
  await page.goto('/');

  const row = page.getByTestId('document-row').filter({ hasText: 'broken.pdf' });
  await expect(row.getByTestId('file-status-badge')).toHaveText('bad xref');
  await expect(row.getByRole('checkbox')).toBeDisabled();
});

test('the rail footer shows real health and links to Phoenix', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  await expect(page.getByText('System healthy')).toBeVisible();
  const phoenix = page.getByRole('link', { name: /Phoenix/ });
  await expect(phoenix).toHaveAttribute('href', 'http://localhost:6006');
  await expect(phoenix).toHaveAttribute('target', '_blank');
});
