import { expect, test, type Page } from '@playwright/test';

/**
 * Workspace E2E tests.
 *
 * The API is mocked here: these tests verify the UI workflow (selection,
 * modes, streaming, sources and errors) without depending on a live LLM.
 */

const READY_DOC = {
  id: 'doc-1',
  filename: 'alpha.pdf',
  status: 'ready',
  created_at: '2026-01-01T00:00:00Z',
};

type LibraryDoc = typeof READY_DOC;

async function mockLibrary(page: Page, documents: LibraryDoc[] = [READY_DOC]) {
  await page.route('**/api/documents*', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: { documents, total: documents.length, page: 1, limit: 100, pages: 1 },
      });
      return;
    }
    await route.continue();
  });
  await page.route('**/health', (route) => route.fulfill({
    json: { status: 'ok', database: 'ok', redis: 'ok' },
  }));
}

function mockChat(page: Page, body: string, status = 200) {
  return page.route('**/api/chat', (route) => route.fulfill({
    status,
    headers: { 'content-type': 'text/plain' },
    body,
  }));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
});

test('the workspace shows the library rail and the chat composer', async ({ page }) => {
  await mockLibrary(page);
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'DocIntel' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Agent workspace' })).toBeVisible();
  await expect(page.getByTestId('document-library')).toBeVisible();
  await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ask' })).toHaveAttribute('aria-pressed', 'true');
  for (const mode of ['Summarize', 'Compare', 'Extract', 'More']) {
    await expect(page.getByRole('button', { name: mode })).toBeVisible();
  }
});

test('sending is blocked until a document is selected and a question is typed', async ({ page }) => {
  await mockLibrary(page);
  await page.goto('/');

  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeDisabled();
  await expect(page.getByText('Ask needs 1 selected document.')).toBeVisible();

  await page.getByLabel('Select alpha.pdf').check();
  await expect(send).toBeDisabled();
  await expect(page.getByText('Type a question to ask.')).toBeVisible();

  await page.getByLabel('Message', { exact: true }).fill('What is the revenue?');
  await expect(send).toBeEnabled();
});

test('an empty library offers a clear starting point', async ({ page }) => {
  await mockLibrary(page, []);
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Add a PDF to get started' })).toBeVisible();
  await expect(page.getByTestId('upload-dropzone')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send message' })).toBeDisabled();
});

test('Summarize runs with an empty text box', async ({ page }) => {
  await mockLibrary(page);
  await mockChat(page, 'The document describes a revenue increase.');
  await page.goto('/');

  await page.getByLabel('Select alpha.pdf').check();
  await page.getByRole('button', { name: 'Summarize', exact: true }).click();
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByTestId('chat-response')).toContainText('revenue increase');
});

test('answers render inline sources with real page numbers', async ({ page }) => {
  await mockLibrary(page);
  await mockChat(page, [
    'The revenue was $4.2M.',
    '\n\n__CITATIONS_JSON__\n',
    JSON.stringify([{
      id: 'chunk-1', filename: 'alpha.pdf', text: 'Revenue reached $4.2M', page_number: 2,
    }]),
  ].join(''));
  await page.goto('/');

  await page.getByLabel('Select alpha.pdf').check();
  await page.getByLabel('Message', { exact: true }).fill('What was the revenue?');
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('chat-response')).toContainText('$4.2M');
  await page.getByText('[1] alpha.pdf · p.2').click();
  await expect(page.getByText('Revenue reached $4.2M')).toBeVisible();
});

test('backend failures appear as errors and can be retried', async ({ page }) => {
  await mockLibrary(page);
  let attempts = 0;
  await page.route('**/api/chat', (route) => {
    attempts += 1;
    return route.fulfill({
      status: attempts === 1 ? 422 : 200,
      headers: { 'content-type': attempts === 1 ? 'application/json' : 'text/plain' },
      body: attempts === 1
        ? JSON.stringify({ detail: 'Query cannot be empty.' })
        : 'Retried answer.',
    });
  });
  await page.goto('/');

  await page.getByLabel('Select alpha.pdf').check();
  await page.getByLabel('Message', { exact: true }).fill('Question');
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByTestId('chat-error')).toContainText('Query cannot be empty.');
  await page.getByRole('button', { name: /Retry/ }).click();
  await expect(page.getByTestId('chat-response')).toContainText('Retried answer.');
});

test('the conversation can be cleared', async ({ page }) => {
  await mockLibrary(page);
  await mockChat(page, 'An answer.');
  await page.goto('/');

  await page.getByLabel('Select alpha.pdf').check();
  await page.getByLabel('Message', { exact: true }).fill('Question');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByTestId('chat-response')).toBeVisible();

  await page.getByRole('button', { name: 'Clear conversation' }).click();
  await expect(page.getByTestId('chat-response')).toHaveCount(0);
});
